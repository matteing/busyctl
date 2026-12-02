package muni

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"math"
	"net"
	"net/http"
	"net/url"
	"strconv"
	"time"

	"github.com/coder/websocket"
	"github.com/coder/websocket/wsjson"
)

type boardLeg struct {
	Route, Stop, Direction, Status string
	LastSuccess                    time.Time `json:"last_success_at"`
	Arrivals                       []struct {
		At time.Time `json:"predicted_at"`
	} `json:"arrivals"`
}
type commuteBoard struct {
	ID       string
	Revision int64
	Legs     []boardLeg
}

func strawberryEndpoint(c Config) (*url.URL, error) {
	u, err := url.Parse(c.StrawberryURL)
	if err != nil || u.Hostname() == "" || u.User != nil || u.RawQuery != "" || u.Fragment != "" {
		return nil, errors.New("invalid Strawberry URL")
	}
	ip := net.ParseIP(u.Hostname())
	local := u.Hostname() == "localhost" || (ip != nil && ip.IsLoopback())
	if u.Scheme != "https" && !(u.Scheme == "http" && local) {
		return nil, errors.New("Strawberry requires HTTPS or local loopback HTTP")
	}
	if c.StrawberryKey == "" {
		return nil, errors.New("set STRAWBERRY_MUNI_KEY to a commute reader key")
	}
	return u, nil
}

var feedHTTP = &http.Client{CheckRedirect: func(_ *http.Request, _ []*http.Request) error { return http.ErrUseLastResponse }}
var errAmbiguous = errors.New("multiple commutes match this name; select one by ID")
var errDenied = errors.New("Strawberry denied access to this commute")

func resolveCommute(ctx context.Context, u *url.URL, c Config) (string, error) {
	ctx, cancel := context.WithTimeout(ctx, 10*time.Second)
	defer cancel()
	req, err := http.NewRequestWithContext(ctx, "GET", u.JoinPath("v1/muni/commutes").String(), nil)
	if err != nil {
		return "", err
	}
	req.Header.Set("Authorization", "Bearer "+c.StrawberryKey)
	res, err := feedHTTP.Do(req)
	if err != nil {
		return "", err
	}
	defer res.Body.Close()
	if res.StatusCode == 401 || res.StatusCode == 403 {
		return "", errDenied
	}
	if res.StatusCode != 200 {
		return "", fmt.Errorf("commute directory returned %d", res.StatusCode)
	}
	var list struct{ Commutes []struct{ ID, Label string } }
	if err := json.NewDecoder(io.LimitReader(res.Body, 1<<20)).Decode(&list); err != nil {
		return "", err
	}
	id := ""
	for _, item := range list.Commutes {
		if item.ID == c.Commute {
			return item.ID, nil
		}
		if item.Label == c.Commute {
			if id != "" {
				return "", errAmbiguous
			}
			id = item.ID
		}
	}
	if id == "" {
		return "", errDenied
	}
	return id, nil
}

func streamBoard(ctx context.Context, u *url.URL, key, id string, out chan<- commuteBoard) error {
	endpoint := u.JoinPath("socket/websocket")
	if endpoint.Scheme == "https" {
		endpoint.Scheme = "wss"
	} else {
		endpoint.Scheme = "ws"
	}
	endpoint.RawQuery = "vsn=2.0.0"
	connect, cancel := context.WithTimeout(ctx, 10*time.Second)
	conn, _, err := websocket.Dial(connect, endpoint.String(), &websocket.DialOptions{HTTPClient: feedHTTP, Subprotocols: []string{"phoenix", "base64url.bearer.phx." + base64.RawStdEncoding.EncodeToString([]byte(key))}})
	cancel()
	if err != nil {
		return err
	}
	defer conn.CloseNow()
	ctx, stop := context.WithCancel(ctx)
	defer stop()
	topic := "muni:commute:" + id
	write := func(msg []any) error {
		deadline, done := context.WithTimeout(ctx, 5*time.Second)
		defer done()
		return wsjson.Write(deadline, conn, msg)
	}
	if err = write([]any{"1", "1", topic, "phx_join", map[string]any{}}); err != nil {
		return err
	}
	go func() {
		ticks := time.NewTicker(25 * time.Second)
		defer ticks.Stop()
		for {
			select {
			case <-ctx.Done():
				return
			case <-ticks.C:
				if write([]any{nil, "hb", "phoenix", "heartbeat", map[string]any{}}) != nil {
					stop()
					return
				}
			}
		}
	}()
	revision := int64(-1)
	for {
		var msg []json.RawMessage
		timeout := 40 * time.Second
		if revision < 0 {
			timeout = 10 * time.Second
		}
		read, done := context.WithTimeout(ctx, timeout)
		err := wsjson.Read(read, conn, &msg)
		done()
		if err != nil {
			return err
		}
		if len(msg) != 5 {
			return errors.New("invalid Strawberry socket frame")
		}
		var channel, event string
		if json.Unmarshal(msg[2], &channel) != nil || json.Unmarshal(msg[3], &event) != nil || channel != topic {
			continue
		}
		var board commuteBoard
		switch event {
		case "phx_reply":
			var reply struct {
				Status   string
				Response commuteBoard
			}
			if err := json.Unmarshal(msg[4], &reply); err != nil {
				return err
			}
			if reply.Status != "ok" {
				return errDenied
			}
			board = reply.Response
		case "arrivals":
			if err := json.Unmarshal(msg[4], &board); err != nil {
				return err
			}
		case "phx_close", "phx_error":
			return errors.New("commute subscription closed")
		default:
			continue
		}
		if board.ID != id || board.Revision <= revision {
			continue
		}
		revision = board.Revision
		select {
		case out <- board:
		case <-ctx.Done():
			return ctx.Err()
		}
	}
}

func (a *application) runStrawberry(ctx context.Context, c Config) error {
	ctx, cancel := context.WithCancel(ctx)
	defer cancel()
	u, err := strawberryEndpoint(c)
	if err != nil {
		return err
	}
	updates := make(chan commuteBoard)
	fail := make(chan error, 1)
	go func() {
		delay := time.Second
		for {
			id, err := resolveCommute(ctx, u, c)
			if err == nil {
				c.Commute = id
				err = streamBoard(ctx, u, c.StrawberryKey, id, updates)
			}
			if ctx.Err() != nil {
				return
			}
			select {
			case updates <- commuteBoard{}:
			case <-ctx.Done():
				return
			}
			if errors.Is(err, errDenied) || errors.Is(err, errAmbiguous) {
				fail <- err
				return
			}
			select {
			case <-time.After(delay):
			case <-ctx.Done():
				return
			}
			delay = min(delay*2, 30*time.Second)
		}
	}()
	var board commuteBoard
	uploaded := map[string]bool{}
	ticks := time.NewTicker(animationPeriod)
	defer ticks.Stop()
	lastSecond := int64(-1)
	for {
		select {
		case <-ctx.Done():
			return nil
		case err := <-fail:
			return err
		case update := <-updates:
			board = update
			if board.ID == "" {
				if err := a.bar.Clear(ctx, ApplicationID); err != nil {
					return err
				}
				continue
			}
			for _, leg := range board.Legs {
				if _, ok := metroLines[leg.Route]; ok && !uploaded[leg.Route] {
					if err := uploadBadges(ctx, a.bar, []place{{line: leg.Route, badgeColor: metroLines[leg.Route]}}); err != nil {
						return err
					}
					uploaded[leg.Route] = true
				}
			}
			lastSecond = -1
		case now := <-ticks.C:
			if board.ID == "" {
				continue
			}
			if now.Unix() != lastSecond {
				a.setBoard(board, now)
				lastSecond = now.Unix()
				a.render(ctx, 100)
			} else if a.shouldPulse() {
				a.render(ctx, pulseOpacity(now.Sub(a.pulseFrom)))
			}
		}
	}
}

func (a *application) setBoard(b commuteBoard, now time.Time) {
	a.selected = nil
	a.latest = make(map[string][]arrival)
	for i, leg := range b.Legs {
		if _, ok := metroLines[leg.Route]; !ok {
			continue
		}
		status := leg.Status
		if status == "live" && now.Sub(leg.LastSuccess) >= 45*time.Second {
			status = "stale"
		}
		p := place{line: leg.Route, station: leg.Stop, textColor: "#8FE3C7FF", feedKey: strconv.Itoa(i), status: status}
		a.selected = append(a.selected, p)
		if status != "live" {
			continue
		}
		for _, v := range leg.Arrivals {
			if v.At.After(now) {
				a.latest[p.key()] = append(a.latest[p.key()], arrival{Minutes: int(math.Floor(v.At.Sub(now).Minutes())), Timestamp: v.At.UnixMilli(), Destination: leg.Direction})
			}
		}
	}
}
