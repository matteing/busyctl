package media

import (
	"bytes"
	"fmt"
	"image"
	"image/color"
	"image/png"
	"testing"
)

func TestMusicSceneMatchesHostFrames(t *testing.T) {
	// A fixed, colorful cover exercises the same renderer used by Jam.
	fixture := image.NewNRGBA(image.Rect(0, 0, 16, 16))
	for y := range 16 {
		for x := range 16 {
			fixture.SetNRGBA(x, y, color.NRGBA{R: uint8(x * 16), G: uint8(y * 16), B: uint8((x ^ y) * 16), A: 255})
		}
	}
	var encoded bytes.Buffer
	if err := png.Encode(&encoded, fixture); err != nil {
		t.Fatal(err)
	}
	art, err := PrepareArtworkFromReader(&encoded, 14)
	if err != nil {
		t.Fatal(err)
	}
	scene, err := OnboardMusicScene(art)
	if err != nil {
		t.Fatal(err)
	}
	frames, err := GenerateVisualizerPNGs(55, 14, art.Palette)
	if err != nil {
		t.Fatal(err)
	}
	for i, payload := range frames {
		img, err := png.Decode(bytes.NewReader(payload))
		if err != nil {
			t.Fatal(err)
		}
		for x := range 55 {
			edge := min(x, 54-x, 3)
			top := 14 - int(scene.Heights[i*55+x]-'A')
			for y := range 14 {
				got := "000000"
				if y == top {
					got = scene.Cap[edge][y*6 : y*6+6]
				} else if y > top {
					got = scene.Body[edge][y*6 : y*6+6]
				}
				c := color.NRGBAModel.Convert(img.At(x, y)).(color.NRGBA)
				if got != fmt.Sprintf("%02x%02x%02x", c.R, c.G, c.B) {
					t.Fatalf("frame %d pixel %d,%d mismatch", i, x, y)
				}
			}
		}
	}
}
