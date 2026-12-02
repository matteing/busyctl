package media

import (
	"bytes"
	"fmt"
	"image/color"
	"image/png"
	"strings"
)

// MusicScene encodes the exact host artwork and spectrum in a small JSON response.
// Columns at least three pixels from an edge share the same vignette.
type MusicScene struct {
	Version   int       `json:"version"`
	Cover     string    `json:"cover"`
	GrayCover string    `json:"gray_cover"`
	Body      [4]string `json:"body"`
	Cap       [4]string `json:"cap"`
	Heights   string    `json:"heights"`
}

func OnboardMusicScene(art Artwork) (MusicScene, error) {
	const width, height = 55, 14
	scene := MusicScene{Version: 1}
	for _, item := range []struct {
		raw    []byte
		target *string
	}{{art.ColorPNG, &scene.Cover}, {art.GrayscalePNG, &scene.GrayCover}} {
		img, err := png.Decode(bytes.NewReader(item.raw))
		if err != nil {
			return scene, err
		}
		if img.Bounds().Dx() != 14 || img.Bounds().Dy() != 14 {
			return scene, fmt.Errorf("expected 14 pixel square artwork")
		}
		var pixels strings.Builder
		for y := range height {
			for x := range height {
				c := color.RGBAModel.Convert(img.At(x, y)).(color.RGBA)
				fmt.Fprintf(&pixels, "%02x%02x%02x", c.R, c.G, c.B)
			}
		}
		*item.target = pixels.String()
	}
	theme := makeVisualizerTheme(width, height, art.Palette)
	for edge := range scene.Body {
		for y := range height {
			body := fadeVisualizerEdge(theme.body[edge][y], edge, y, width, height)
			cap := fadeVisualizerEdge(theme.cap[edge], edge, y, width, height)
			scene.Body[edge] += fmt.Sprintf("%02x%02x%02x", body.R, body.G, body.B)
			scene.Cap[edge] += fmt.Sprintf("%02x%02x%02x", cap.R, cap.G, cap.B)
		}
	}
	var heights strings.Builder
	for _, frame := range generateSpectrumHeights(width, height, art.Palette) {
		for _, h := range frame {
			heights.WriteByte(byte('A' + h))
		}
	}
	scene.Heights = heights.String()
	return scene, nil
}
