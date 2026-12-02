// jam-render converts Apple artwork into a compact onboard display scene.
// With no argument it reads encoded image bytes from stdin (fixtures).
package main

import (
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"strings"
	"time"

	"github.com/matteing/busyctl/busyctl/internal/media"
)

func appleCover(template string) (io.ReadCloser, error) {
	raw := strings.NewReplacer("{w}", "96", "{h}", "96", "{f}", "jpg", "{c}", "bb").Replace(template)
	u, err := url.Parse(raw)
	if err != nil || u.Scheme != "https" || u.User != nil || u.Port() != "" || !strings.HasSuffix(strings.ToLower(u.Hostname()), ".mzstatic.com") {
		return nil, errors.New("unsupported artwork origin")
	}
	client := http.Client{Timeout: 8 * time.Second, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
	res, err := client.Get(u.String())
	if err != nil {
		return nil, errors.New("artwork request failed")
	}
	if res.StatusCode != http.StatusOK {
		res.Body.Close()
		return nil, fmt.Errorf("artwork HTTP %d", res.StatusCode)
	}
	return res.Body, nil
}
func render() error {
	var source io.Reader = os.Stdin
	if len(os.Args) > 1 {
		body, err := appleCover(os.Args[1])
		if err != nil {
			return err
		}
		defer body.Close()
		source = body
	}
	art, err := media.PrepareArtworkFromReader(source, 14)
	if err != nil {
		return err
	}
	scene, err := media.OnboardMusicScene(art)
	if err != nil {
		return err
	}
	return json.NewEncoder(os.Stdout).Encode(scene)
}
func main() {
	if err := render(); err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
}
