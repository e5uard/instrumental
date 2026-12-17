# Instrumental

Instrumental is a browser-based studio for trying a graphic on different materials. Start with a two-word poster, set the fold by hand, then see how much detail survives at a particular weave density. No account or image upload service is required.

## Try the reference workflow

1. Edit **GREAT** in Box 2, or click the upper face to edit **TYPE**. Pull a circle to warp a corner. Drag the diamond to move the shared edge. Use **Detach text boxes** to move the faces independently.
2. Select **Magic** once from the opening palette to try cobalt and pale ink. On a phone, open the swatches at the top right.
3. Choose **Send to → Stitch Lab**. Drag across the weave diagram to change picks and up or down for sheen. Try about 120 picks and zoom in to see individual floats.
4. Choose **Taffeta** and scroll the inspector to **Embroidery**. Set Layer 1 to **Embroidered**. Adjust stitch spacing and fill angle, then use **Crumple** and **Compare** to inspect the result.
5. Export a PNG, or use the upper-left tool menu to return to the editable lettering.

**Send to** makes a fresh, flattened copy in the chosen tool. It replaces that destination's current work. **Switching tools** reopens the existing work when available. Opening an unused tool starts it from the visible composition. In Typefold, incoming images are placed behind the editable text.

Scroll over a material to zoom, drag to pan, and use Fit to recenter. In Print Lab, drag to move the studio light and Shift-drag to pan. The print finish applies to the selected colour. The other tools offer extrusion, dot screens, engraving, spray and heat treatments.

| Shortcut | Action |
| --- | --- |
| G | Toggle Typefold guides |
| Ctrl/⌘ Z | Undo |
| Ctrl/⌘ Shift Z | Redo |
| Ctrl/⌘ S | Export artwork |

## Run locally

Use Node.js 22.12+ or 24 and npm.

```sh
npm ci
npm run dev
```

Build and serve the static site with `npm run build` and `npm run preview`. Deploy the contents of `dist/` at the site root. The app bundles the typefaces used in the starter design.

For browser tests, run `npx playwright install chromium` once, then `npm test`. Set `CHROMIUM_PATH` to an installed Chromium executable to use that instead. The tests build and serve the production bundle on port 4175.

## How it works

- Typefold measures the ink bounds of each text block and projects an alpha mask through an inverse homography. Shared corners keep neighbouring faces connected. The guide overlay is separate from the artwork.
- Stitch Lab extracts a frequency-weighted palette from the image. Each material sample follows the weave repeat, yarn crown, sheen and surface displacement. Thin strokes use satin stitches. Wider areas use staggered fill stitches. A worker renders a quick preview while editing and a higher-resolution pass when the controls settle.
- The other labs share the same image pipeline and run their effects in the worker. Print Lab uses per-colour finish masks. Engrave converts luminance to line or star coverage.
- Export and handoff render the current settings at 1800 pixels on the long edge, independent of display zoom and comparison overlays. The fabric scene includes its backdrop. These are visual mockups. They do not generate embroidery machine files or calibrated print separations.
- The latest session, including imported images, lives in IndexedDB when available. Clearing site data removes it. Undo history is in memory. Imports are rasterized to at most 2400 pixels on the long edge. Large originals and many overlapping layers can take longer on phones.

## Decisions and next experiments

The primary question is whether lettering still reads when the medium changes. That motivated an editable starting composition, a direct handoff, and a comparison slider at the same zoom. The detailed stitch settings appear only when a yarn uses embroidery.

- **Preserve material edits on revision.** The current exchange uses a flat snapshot. If designers often adjust a word after choosing a weave, add an explicit update from source that retains compatible yarn mappings. Test it with artwork that changes colour count.
- **Simplify the phone inspector.** Observe how often users scroll past the diagram to reach embroidery. If that is the dominant path, remember the last open section and collapse the diagram on return.
- **Measure fine detail.** Before adding more presets, compare previews with real stitched samples at several label heights. Use those differences to tune the satin threshold and flag strokes thinner than one yarn.
