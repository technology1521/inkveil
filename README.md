# Inkveil

[**Open the demo**](https://technology1521.github.io/inkveil/#en) · [Download one offline HTML file](https://github.com/technology1521/inkveil/releases/latest/download/inkveil.html) · [Source ZIP](https://github.com/technology1521/inkveil/archive/refs/heads/main.zip) · [简体中文](README.zh-CN.md) · [MIT](LICENSE)

Prepare a screenshot for a bug report. Cover private details with solid rectangles, point to the failure and number the steps. Inkveil opens the exported PNG again and checks every masked pixel before you share it.

[![Inkveil editing a failed build. Two black rectangles cover an email and a preview URL. Two arrows show where to retry and where the failure appears.](docs/preview.png)](https://technology1521.github.io/inkveil/#en)

**Try it in the sample**

1. Open the sample screenshot of a fictional Harbor console. Step 1 points to **Run again**, and step 2 marks **413 Content Too Large**. The archive is 29.8 MB and the limit is 25 MB.
2. Drag the first mask away from the email, then undo. The editor still has the source while you work.
3. Select **Review PNG**. The 1,440 × 912 export contains 24,938 verified mask pixels. Choose **Inspect masks** and step through the rectangles with the chevrons or pick one from the list.

**Can you spot the exposed letter?**

Select **Mask 1** in the editor. Change X from 73 to 97 and press Enter. Choose **Review PNG → Inspect masks → Left → 4×**. The count still reads 24,938, but part of the fictional email is visible just outside the box.

![At 4× a fragment of the first letter appears to the left of the moved mask. The verified count is still 24,938.](docs/edges.png)

Choose **Edit this mask** to jump straight to the rectangle. Undo the move, then review again. Jump to the left, top, right and bottom edges at 2× or 4×. Scroll or swipe along long edges. With a keyboard, Tab to the image and use the arrow keys. Select **Whole image** to check the rest before copying or saving the PNG.

[See how the pixel check handles a misplaced mask](https://technology1521.github.io/notes/mask-check/).

| [Fictional source](examples/harbor.png) | [Finished issue attachment](examples/issue.png) |
| --- | --- |
| ![Harbor preview build failure before annotation](examples/harbor.png) | ![Same build with account fields masked and two numbered arrows](examples/issue.png) |

**Edit your own screenshot**

Open the offline HTML or extract the source ZIP and double-click `index.html`. No server, account or runtime dependencies are needed. Open, drop or paste a static PNG, JPEG or WebP. The original file stays unchanged.

If you have edits to undo or redo, Inkveil asks before switching images or loading **Sample**. Choose **Keep editing** or press Esc to keep your marks and history. **Discard edits** clears both, even if you saved a PNG. The PNG contains only the flattened image. An unreadable file leaves the current edit intact.

| Tool | Shortcut | Gesture |
| --- | --- | --- |
| Move | V | Drag a mark. Drag a corner, endpoint or circle handle to resize it. Use the list to reach a mark hidden under another. |
| Mask | M | Drag a solid, opaque rectangle. Leave a margin around all sensitive text. |
| Step | S | Tap to add the next number. Deleting a step renumbers later steps. |
| Arrow | A | Drag from the tail to the target. |
| Pan | H | Zoom in and drag to inspect. Select the percentage to return to 100%, or Fit for the whole image. |

Select a mark to edit its pixel coordinates. Arrow keys nudge by one pixel, or ten with Shift. Delete removes the selected mark. Use Ctrl or ⌘ Z to undo and add Shift to redo. Escape cancels a drag.

**What the pixel check covers**

- The editor keeps the original and undo history in memory. Sharing a screen recording of the editor can reveal covered text. Attach the reviewed PNG to the issue.
- Export uses the full, orientation-corrected dimensions, regardless of zoom. It composites transparency onto white, then draws arrows, numbers and finally opaque masks. Mask boundaries round outward to whole pixels.
- A fresh PNG contains only `IHDR`, `IDAT` and `IEND` chunks. It carries no source file, EXIF, embedded thumbnail or editable annotations. The download name is `inkveil.png`. Copy uses the reviewed PNG when the browser supports image clipboard writes.
- Inkveil decodes the generated file into a separate preview. Every selected pixel must match `#14151b` at full opacity. Overlapping masks count once. A mismatch stops export. **The check cannot find details you missed.** Inspect names, tabs, URLs, avatars and the edges of the masks.

Inputs are limited to 32 MiB, 8,192 pixels on each side and 16,777,216 pixels total. The editor holds up to 100 marks and 100 undo steps. Available browser memory can limit large images. The app processes images locally, makes no upload requests and does not save a project between visits.

**Verify locally**

Run the geometry, history and pixel checks with Node.js 22+.

```sh
node --test tests/ink.test.cjs tests/pixels.test.cjs
```

The optional offline browser checks use Playwright, Chromium and Sharp. Set `INKVEIL_BROWSER=chrome` for installed Chrome. Run `node tests/browser.cjs`, optionally followed by the path to a standalone HTML file. The tests use a mock clipboard, decode actual PNG downloads, check exposed text against the preview, verify unchanged downloads after zooming or cancelling an image replacement, and exercise touch controls.

[Report a problem](https://github.com/technology1521/inkveil/issues/new) using the Harbor example. Include the browser, mask coordinates and the edge that was hard to inspect. Keep private screenshots on your device.
