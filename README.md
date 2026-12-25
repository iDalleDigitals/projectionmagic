# ProjectionMagic

A configurator for a 3D-printed wall lamp that projects a picture onto the wall around it.

The lamp is a square box on the wall. A small light sits on a post in the middle. The four sides are flat panels with the picture cut out of them, so the light throws the picture onto the wall around the box. Optionally, an image can be cut out of the front plate (the lid) too.

Upload an image, adjust the lamp, see the result in 3D, and download STL files ready to print.

## Use it

Open `index.html` in a browser. Nothing needs to be installed, but the page loads the 3D library (three.js) from the internet.

1. **Image:** upload a picture. Bold, high-contrast images work best, because every spot is either lit or dark.
   - *Wrapped around the plate*: one copy per side, by default.
   - *Flat*: one image across the whole wall, with the middle hidden behind the lamp.
2. **Lid (optional):** cut an image out of the front plate. It can use its own upload or the wall image.
3. **Printer and lamp:** pick the nozzle and set the sizes. The sliders stop at sizes that can't be built or wouldn't fit the printer.
4. **View:** orbit around, change the room light, or pull the parts apart.
5. **Download** the STL files.

## Parts

| Part | Notes |
|---|---|
| Top, right, bottom and left side | Flat panels with the picture cut through. Their edges are angled so the corners close. |
| Front plate (lid) | Has grooves on the back for the sides. An image can be cut through it. |
| Wall mount | Grooves for the sides, a hollow cone with room for wiring, a hollow post for the light, a cable slot at the bottom edge, and four screw holes. |

Loose parts of the picture, like the middle of an "O", are tied in place automatically with thin bridges. The bridges are about as wide as two nozzle widths, and the light's blur mostly hides them on the wall.

## Printing (Bambu Lab P2S)

The sizes are limited to the P2S build volume (256 × 256 × 256 mm).

- Keep every part in the orientation it loads in, with supports off. The sides lie on their outer face.
- Choose the same nozzle in Bambu Studio as in the configurator. The included 0.4 mm nozzle works for most images. A 0.2 mm nozzle helps only with very thin details.
- Use matte black PETG for the sides. It blocks stray light and handles heat better than PLA.
- Print the wall mount and one side first to check the fit. Each side has 0.15 mm of play in its groove.

## Assembly

1. Lead the cable through the slot at the bottom of the wall mount, or straight out of the wall behind it.
2. Join the wires inside the cone and take them up the hollow post (9 mm bore).
3. Screw the mount to the wall.
4. Slide in the four sides, then push on the front plate. Only friction holds them.

## Light source

The light has to shine back towards the wall as well as forwards. Its size decides how sharp the picture is: the smaller, the sharper.

- **Two small LED chips back to back (about 2 mm):** sharp. This is what the preview assumes by default.
- **Small all-round LED bulb, such as a G4 (about 9 mm):** easy to wire, but clearly blurry.

Set *Light source diameter* to match yours to see the effect. The info text at the bottom of the panel says how far above the post the light must sit, so the post's shadow stays hidden behind the lid.

Use low voltage (12 V or less) with the driver outside the lamp. The lamp is not an enclosure for mains wiring.

## How it works

Each point on the wall is lit by rays from the light that pass through the sides. The configurator traces those rays back the other way. For every small cell of a side, it works out where on the wall the cell's light would land, and leaves the cell open if the image is light there.

The hole walls are slanted along the rays, so the thickness of the sides doesn't clip the picture. The 3D preview traces many points across the light source through the actual holes, so the blur matches the source size.

## Files

| File | Contents |
|---|---|
| `index.html` | The configurator: controls, 3D view, wall preview and STL export |
| `lamp.js` | Lamp geometry: panel stencils, bridging, side meshes and lid cutouts |
| `lamp.test.js` | Tests for `lamp.js` |

Run the tests with Node.js:

```
node lamp.test.js
```

They check that every side is watertight and in one piece, that holes land where the image is light, and that lid cutouts keep loose parts attached.

## Status

Nothing has been printed yet. The groove fit and the light holder still need testing on real hardware. There is no holder for a specific light on top of the post yet.
