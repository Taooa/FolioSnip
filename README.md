# FolioSnip · Screenshots and Markdown

**[Download FolioSnip 1.0 (ZIP)](https://github.com/Taooa/FolioSnip/releases/download/v1.0/FolioSnip.zip)** · [简体中文](readme.cn.md) · [Install](#install-and-try-it) · [1.0 release notes](docs/releases/1.0.md) · [Privacy](PRIVACY.md#english) · [MIT license](LICENSE)

Keep the page as it looks, or take its text with you. Annotate a screenshot to show someone exactly where to look, or save an article, table, or code example as editable Markdown. No account or cloud library is required.

| What you want | Choose | What you get |
| --- | --- | --- |
| The visible area or one detail | Capture visible area / Capture a region | An image to copy, a PNG, or a paginated PDF |
| The layout from top to bottom | Capture full page | A vertical screenshot you can annotate |
| An article or a passage | Extract Markdown / Extract selection | Markdown to preview, copy, or download, with a source link |
| An article and its pictures offline | Download offline ZIP in the Markdown preview | A Markdown file and the images the extension could retrieve |

## Install and try it

1. Use the download link above and extract `FolioSnip.zip` to a folder you can leave in place. No npm install or build is needed.
2. Open `chrome://extensions` in Chrome or `edge://extensions` in Edge. Enable **Developer mode** and choose **Load unpacked**. Select the folder that directly contains `manifest.json`.
3. Open an article and launch the extension from the toolbar. To extract only part of it, **select the passage before opening the extension**. The **Extract selection** option will appear.

![The arrow points to the FolioSnip toolbar icon; its menu offers capture and Markdown actions](docs/toolbar-menu.png)

## Annotate and export

Choose **Annotate** in the screenshot preview. The editor starts in selection mode and selects each new mark when you finish drawing, typing, or placing a kaomoji sticker. Drag it to move it or drag a shape’s corners to resize it. Rectangles, ellipses, and triangles can be outlined or filled. To pixelate an area, paint with the circular brush or switch to the rectangular tool.

![The annotation editor with outlined and filled shapes, an arrow, text and kaomoji](docs/annotation-editor.png)

Select an existing outline to change its color or line width in the toolbar. For filled shapes, the color control changes the fill. Each change applies only to the selected mark. Press **Ctrl / ⌘ + Z** to undo one step. The green check applies edits to the preview; the red cross discards the current round of edits. You can reopen the editor after applying changes. Copy or download the result to keep it.

![The screenshot preview with Annotate, Download PNG, Export PDF and Copy image](docs/capture-preview.png)

## Data and permissions

- Screenshots and documents are processed in the browser. There is no developer server receiving page content, capture history, analytics, or background sync. **Refreshing or closing a preview clears it.** Files you already downloaded are unaffected.
- The extension declares `activeTab` and `scripting` to act on the tab where you invoke it: capture its visible area, scroll the document, select a region, or read the article. It does not request permanent access to every site.
- Offline ZIP export requests images from their source URLs without login credentials. The limit is 16 MiB per image and 64 MiB in total. If a request fails, the document keeps the original link and the preview explains why. Such images may not display offline.

## Limits

Full-page capture scrolls the main document vertically at its visible width. Keep the source tab active; reopen the extension to cancel. The limit is 60 screens or 30,000 CSS pixels, subject to the canvas pixel limit. Nested scrolling panels and off-screen horizontal content are not expanded. Protected browser pages can restrict capture or extraction.

PDFs contain screenshot images without a searchable text layer. Use Markdown when you need editable or searchable text. Article detection depends on the page structure; use a selection if it picks up too much or too little.

## Feedback and source

Choose **Issues → New issue** in the GitHub repository for a bug report or feature request. Include the extension and browser versions, steps to reproduce, and the expected and actual result. A public example URL helps; remove personal details from any screenshots.

See [manifest.json](manifest.json) for entry points and permissions. [collect.js](src/collect.js) coordinates capture, [annotation-editor.js](src/annotation-editor.js) handles editing, [markdown.js](src/markdown.js) extracts articles, and [offline.js](src/offline.js) packages their images using the bundled [JSZip library and its license](vendor/JSZip-LICENSE.md).

FolioSnip uses the [MIT license](LICENSE). Maintainers can run `python scripts/package.py` from the repository root to create the release ZIP. Python is not needed to run the extension.

To develop on another computer, clone the repository and load its **root folder** as an unpacked extension. `manifest.json` is the entry point; `src/` contains the implementation, and `_locales/`, `icons/` and `vendor/` are runtime assets. `docs/` and `.github/` support documentation and feedback and stay outside the ZIP. After editing, reload the extension and open a new preview.
