package muni

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strings"
	"testing"
	"time"

	"github.com/coder/websocket"
	"github.com/coder/websocket/wsjson"
)

func TestStrawberryDirectoryAndChannel(t *testing.T) {
	const token = "fictional-device-key"
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	mux := http.NewServeMux()
	mux.HandleFunc("/v1/muni/commutes", func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("Authorization") != "Bearer "+token {
			http.Error(w, "missing token", 401)
			return
		}
		_, _ = w.Write([]byte(`{"commutes":[{"id":"example","label":"Morning"}]}`))
	})
	mux.HandleFunc("/socket/websocket", func(w http.ResponseWriter, r *http.Request) {
		if !strings.Contains(r.Header.Get("Sec-WebSocket-Protocol"), "base64url.bearer.phx."+base64.RawStdEncoding.EncodeToString([]byte(token))) || r.URL.Query().Get("vsn") != "2.0.0" {
			http.Error(w, "invalid credentials", 403)
			return
		}
		ws, err := websocket.Accept(w, r, &websocket.AcceptOptions{Subprotocols: []string{"phoenix"}})
		if err != nil {
			return
		}
		defer ws.CloseNow()
		var frame []json.RawMessage
		if wsjson.Read(ctx, ws, &frame) != nil || len(frame) != 5 || string(frame[3]) != `"phx_join"` {
			return
		}
		topic := "muni:commute:example"
		for _, rev := range []int{8, 7, 9} {
			board := map[string]any{"id": "example", "revision": rev, "legs": []any{}}
			var payload any = board
			event := "arrivals"
			if rev == 8 {
				payload = map[string]any{"status": "ok", "response": board}
				event = "phx_reply"
			}
			if wsjson.Write(ctx, ws, []any{"1", "1", topic, event, payload}) != nil {
				return
			}
		}
	})
	server := httptest.NewServer(mux)
	defer server.Close()
	cfg := Config{Commute: "Morning", StrawberryURL: server.URL, StrawberryKey: token}
	u, err := strawberryEndpoint(cfg)
	if err != nil {
		t.Fatal(err)
	}
	id, err := resolveCommute(ctx, u, cfg)
	if err != nil || id != "example" {
		t.Fatal(id, err)
	}
	for range 2 {
		boards := make(chan commuteBoard, 3)
		_ = streamBoard(ctx, u, token, id, boards)
		if len(boards) != 2 {
			t.Fatalf("got %d boards", len(boards))
		}
		if (<-boards).Revision != 8 || (<-boards).Revision != 9 {
			t.Fatal("unexpected revision order")
		}
	}
}

func TestStrawberryCredentialsAndCountdown(t *testing.T) {
	for _, raw := range []string{"http://remote.example", "https://name@example.com", "ftp://localhost"} {
		if _, err := strawberryEndpoint(Config{StrawberryURL: raw, StrawberryKey: "fixture"}); err == nil {
			t.Fatal("accepted", raw)
		}
	}
	received := false
	other := httptest.NewServer(http.HandlerFunc(func(http.ResponseWriter, *http.Request) { received = true }))
	defer other.Close()
	first := httptest.NewServer(http.RedirectHandler(other.URL, http.StatusFound))
	defer first.Close()
	u, _ := url.Parse(first.URL)
	_, err := resolveCommute(context.Background(), u, Config{Commute: "example", StrawberryKey: "fixture"})
	if err == nil || received {
		t.Fatal("followed credential redirect")
	}
	now := time.Now().UTC()
	leg := boardLeg{Route: "N", Status: "live", LastSuccess: now}
	leg.Arrivals = append(leg.Arrivals, struct {
		At time.Time `json:"predicted_at"`
	}{now.Add(2 * time.Minute)})
	board := commuteBoard{Legs: []boardLeg{leg, leg}}
	app := application{}
	app.setBoard(board, now)
	if len(app.latest) != 2 || app.latest["1"][0].Minutes != 2 {
		t.Fatal(app.latest)
	}
	app.setBoard(board, now.Add(46*time.Second))
	if app.selected[0].status != "stale" || len(app.latest) != 0 {
		t.Fatal("expired board retained")
	}
}
