# Instrumental

Instrumental is a local creative studio for seeing how a graphic holds up when its medium changes. Edit the lettering on a folded poster, try it on cloth, then adjust the words while looking at the finished weave. The web and Mac editions use the same renderer.

## Mac download

[Download Instrumental for Mac](https://github.com/e5uard/instrumental/raw/refs/heads/codex/instrumental-studio/public/Instrumental-Mac.zip) or click the round hand in the web studio. Unzip and drag **Instrumental.app** to Applications. The universal build targets Intel and Apple silicon on macOS 13.3 or later.

This personal build is ad hoc signed and has no Apple notarization. If macOS blocks launch, the same ZIP includes **Instrumental Offline.html**. Open it in a current browser. No installation, internet connection or account is required for the offline editor. The web, native and standalone HTML editions use separate local storage.

## Try the reference workflow

1. Edit **GREAT** in Box 2 or click the upper face to edit **TYPE**. Pull a circle to warp a corner. Drag the diamond to move the shared edge. Use **Detach text boxes** to move faces independently. **+ Box** adds a face and the **+** beside **Folds** saves the shape.
2. Select **Magic** once from the opening palette to try cobalt and pale ink. On a phone, use the swatches button near the hand logo to open presets.
3. Choose **Stitch Lab** from the top left or **Send to**. Drag across the weave diagram for picks and vertically for sheen. Try **120 picks**, then scroll or pinch to zoom into the threads.
4. Choose **Taffeta** and scroll the inspector to **Embroidery**. Set Layer 1 to **Embroidered**. Adjust stitch spacing and fill angle. Pull the cloth directly to form a crease. Each drag is one undo step. Shift-drag or use the hand in the bottom bar to pan. **Lay flat** clears all pulls and crumpling.
5. The **+** beside **Styles** or **Colour** opens the preset maker. Try “navy and ivory, chunky checked basket” or sample a reference image. Generation uses local rules for named colours, hex codes, weaves, density, sheen and patterns. A reference supplies its dominant colours, texture contrast and direction. Review the settings before saving.
6. Use **Compare** to inspect the input to the selected instrument. **Export** saves the visible treatments as a PNG with 1800 pixels on the long edge. Guides, preview zoom, pan, comparison and mask views stay out of the file. The fabric scene includes its backdrop.

## One artwork and its history

Both instrument menus work on the same document. Adding an instrument applies it after the visible treatments. Selecting an existing one reopens its controls. Typefold edits the source underneath. Use the eye beside an applied instrument to temporarily hide or show it. The × removes that treatment. The other instruments keep their settings. Each instrument can occur once.

Open **Version history** beside the undo and redo arrows to save a named snapshot or revisit a recent state. Restoring a version is itself undoable. The current project, 40 recent undo steps, redo states, saved versions and custom presets are stored locally in IndexedDB when available. Clearing site data removes them. Imported images are fitted to 2400 pixels on the long edge. In Typefold, an import becomes the background. Opening an image in a lab replaces the underlying artwork and keeps the effects.

| Shortcut | Action |
| --- | --- |
| G | Toggle Typefold guides |
| Ctrl/⌘ Z | Undo |
| Ctrl/⌘ Shift Z | Redo |
| Ctrl/⌘ S | Export artwork |
| Shift + drag | Pan in Stitch Lab and Print Lab |
| Escape | Close menus or comparison |

## Build

Use Node.js 22.12+ or 24 and npm.

```sh
npm ci
npm run dev
```

Build and serve the static site with `npm run build` and `npm run preview`. Deploy the contents of `dist/` at the site root. The studio bundles the typefaces used in the starter design.

For browser tests, run `npx playwright install chromium` once, then `npm test`. Set `CHROMIUM_PATH` to an installed Chromium executable to use that instead. The tests build and serve the production bundle on port 4175.

To rebuild the ZIP on a Mac, install the Xcode command line tools, Python 3 and Inkscape. Make sure `inkscape` is on PATH. Run `npm run mac`. The output is `dist/Instrumental-Mac.zip`. Copy it to `public/` to update the web download for subsequent builds. On Linux the cross-build uses Zig 0.13 and rcodesign 0.29 in place of Xcode. The verification script checks the two architectures, file permissions, ad hoc code hashes, sealed resources and ZIP integrity. Native launch and the AppKit file dialogs require testing on macOS.

## Rendering and limits

- Typefold measures the ink bounds and maps text through an inverse homography. Each drag is limited before a face can turn inside out. Linked corners preserve a shared crease.
- Stitch Lab samples artwork colours and models warp crossings, weft floats, yarn curvature and sheen. Thin strokes use satin stitches. Wider areas use staggered fill stitches. Pulls displace both the weave and the embroidered surface. The last 24 pulls contribute to the cloth. The local height gradient determines the lighting.
- A draft worker follows edits. A separate detail pass starts when movement stops. With Stitch Lab last in the stack, zooming to 180% or higher renders a 2880-pixel inspection view. This costs more memory on phones.
- Print Lab uses per-colour finish masks. Drag the artwork to move the light. Engrave converts luminance to line or star coverage. Extrusion Lab, DotGrid, Spray and Heat share the same compositing pipeline.
- The outputs are visual simulations. They do not generate embroidery machine files or calibrated print separations.

## Next experiments

Compare a printed and stitched sample at several label heights to tune the satin threshold and identify strokes thinner than one yarn. Test whether a warning helps people fix unreadable type before export. A portable project file would also make it possible to move editable work and its history between the web and Mac editions.
