# PDF editor

[![npm](https://img.shields.io/npm/v/@openlibsdev/pdf-editor?label=npm&color=0d6efd)](https://www.npmjs.com/package/@openlibsdev/pdf-editor) [![CI](https://github.com/OpenLibsDev/pdf-editor/actions/workflows/ci.yml/badge.svg)](https://github.com/OpenLibsDev/pdf-editor/actions/workflows/ci.yml) [![License: MIT](https://img.shields.io/badge/license-MIT-198754)](https://github.com/OpenLibsDev/pdf-editor/blob/main/LICENSE) [![Texts in 29 languages](https://img.shields.io/badge/texts-29_languages-6f42c1)](https://openlibs.dev/en/lib/pdf-editor/)

**PDF editing on PDFium (WebAssembly): change text in place keeping the layout, add text, pictures, highlights and drawings, hide fragments, rotate, delete, reorder and merge pages.**

[Live app](https://openlibs.dev/en/app/pdf-editor/) · [Documentation](https://openlibs.dev/en/lib/pdf-editor/) · [Demo page](demo/index.html) · [npm](https://www.npmjs.com/package/@openlibsdev/pdf-editor) · [All OpenLibs libraries](https://openlibs.dev/en/lib/)

<a href="https://openlibs.dev/en/app/pdf-editor/">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/OpenLibsDev/pdf-editor/main/.github/screenshots/dark.png">
    <img src="https://raw.githubusercontent.com/OpenLibsDev/pdf-editor/main/.github/screenshots/light.png" alt="PDF editor: the app" width="880">
  </picture>
</a>

`@openlibsdev/pdf-editor` is the code of the free [PDF editor](https://openlibs.dev/en/app/pdf-editor/) app on OpenLibs, in two parts:

- **the library** — `import PdfEditor from "@openlibsdev/pdf-editor"`: an ES module with no interface and no texts, for your own UI;
- **the app** — `import { init } from "@openlibsdev/pdf-editor/ui"`: the same app as on openlibs.dev, with its HTML template, styles, texts in 29 languages and a light and a dark theme, built on [App-Kit](https://github.com/OpenLibsDev/app-kit).

It runs in the browser: files are processed on the device and are not uploaded anywhere. Free, no sign-up.

**Documentation in 29 languages:** [العربية](https://openlibs.dev/ar/lib/pdf-editor/) · [བོད་ཡིག](https://openlibs.dev/bo/lib/pdf-editor/) · [Català](https://openlibs.dev/ca/lib/pdf-editor/) · [Čeština](https://openlibs.dev/cs/lib/pdf-editor/) · [Deutsch](https://openlibs.dev/de/lib/pdf-editor/) · [English](https://openlibs.dev/en/lib/pdf-editor/) · [Español](https://openlibs.dev/es/lib/pdf-editor/) · [Euskara](https://openlibs.dev/eu/lib/pdf-editor/) · [فارسی](https://openlibs.dev/fa/lib/pdf-editor/) · [Français](https://openlibs.dev/fr/lib/pdf-editor/) · [עברית](https://openlibs.dev/he/lib/pdf-editor/) · [हिन्दी](https://openlibs.dev/hi/lib/pdf-editor/) · [Hrvatski](https://openlibs.dev/hr/lib/pdf-editor/) · [Magyar](https://openlibs.dev/hu/lib/pdf-editor/) · [Bahasa Indonesia](https://openlibs.dev/id/lib/pdf-editor/) · [Íslenska](https://openlibs.dev/is/lib/pdf-editor/) · [Italiano](https://openlibs.dev/it/lib/pdf-editor/) · [日本語](https://openlibs.dev/ja/lib/pdf-editor/) · [한국어](https://openlibs.dev/ko/lib/pdf-editor/) · [Polski](https://openlibs.dev/pl/lib/pdf-editor/) · [Português](https://openlibs.dev/pt/lib/pdf-editor/) · [Português (Brasil)](https://openlibs.dev/pt-BR/lib/pdf-editor/) · [Română](https://openlibs.dev/ro/lib/pdf-editor/) · [Русский](https://openlibs.dev/ru/lib/pdf-editor/) · [Shqip](https://openlibs.dev/sq/lib/pdf-editor/) · [Türkçe](https://openlibs.dev/tr/lib/pdf-editor/) · [Українська](https://openlibs.dev/uk/lib/pdf-editor/) · [简体中文](https://openlibs.dev/zh-Hans/lib/pdf-editor/) · [繁體中文](https://openlibs.dev/zh-Hant/lib/pdf-editor/)

## Install

```sh
npm install @openlibsdev/pdf-editor
```

The app also needs `@openlibsdev/app-kit` and `bootstrap`:

```sh
npm install @openlibsdev/app-kit bootstrap
```

Or install nothing: the import maps below load everything from jsDelivr.

## The library

```js
import PdfEditor from "@openlibsdev/pdf-editor";

const doc = await PdfEditor.create();               // or await PdfEditor.open(bytes)
await doc.addText(0, 72, 770, "Hello, PDF", { family: "DejaVu Sans", size: 18 });
const page = doc.render(0, 1.5);                    // { width, height, data: RGBA }
const bytes = doc.save();                           // Uint8Array
doc.close();
```

Without a build step:

```html
<script type="module">
  import PdfEditor from "https://cdn.jsdelivr.net/npm/@openlibsdev/pdf-editor@1.1.0/+esm";
</script>
```

### Files loaded at run time

Some files are loaded only when they are needed (`@embedpdf/pdfium/pdfium.wasm`, `@imagemagick/magick-wasm`, `@imagemagick/magick-wasm/magick.wasm`, `dejavu-fonts/`, `google-fonts/`, `imagetracerjs`, `jspdf`). The library finds them through the page's import map, so add these entries (or point them at your own copies):

```html
<script type="importmap">
{
  "imports": {
    "@embedpdf/pdfium/pdfium.wasm": "https://cdn.jsdelivr.net/npm/@embedpdf/pdfium@2.15.1/dist/pdfium.wasm",
    "@imagemagick/magick-wasm": "https://cdn.jsdelivr.net/npm/@imagemagick/magick-wasm@0.0.35/dist/index.js",
    "@imagemagick/magick-wasm/magick.wasm": "https://cdn.jsdelivr.net/npm/@imagemagick/magick-wasm@0.0.35/dist/magick.wasm",
    "dejavu-fonts/": "https://cdn.jsdelivr.net/npm/dejavu-fonts-ttf@2.37.3/ttf/",
    "google-fonts/": "https://fonts.googleapis.com/",
    "imagetracerjs": "https://cdn.jsdelivr.net/npm/imagetracerjs@1.2.6/+esm",
    "jspdf": "https://cdn.jsdelivr.net/npm/jspdf@4.2.1/+esm"
  }
}
</script>
```

### API

- `PdfEditor.A4` — A4 page size in points.
- `PdfEditor.APP` — Name, version and release date of the library: {name, version, created}.
- `PdfEditor.PdfDocument` — The class of an open document (what open and create return).
- `PdfEditor.SUBSTITUTE` — Fonts used instead of the document's own when they cannot be edited: sans, serif, mono → DejaVu.
- `PdfEditor.WATERMARK_POSITIONS` — Positions of a watermark picture: center, topLeft, topRight, bottomLeft, bottomRight, fill (the whole page).
- `PdfEditor.addFontBytes(name, bytes)` — Adds a font from bytes for new text.
- `PdfEditor.create(width, height)` — Creates an empty document (A4 by default).
- `PdfEditor.findNamedColor(text, lang)` — Finds a named color by its name in the given language ("dark blue" → #00008b).
- `PdfEditor.fontFor(family, bold, italic)` — Font for new text in a family and style, loaded and ready to embed in the PDF.
- `PdfEditor.listNamedColors(lang)` — Lists the named colors with their names in the given language.
- `PdfEditor.namedColorTexts(lang)` — Labels of the color field in the given language (the texts of the color picker), English for a missing language.
- `PdfEditor.open(bytes)` — Opens a PDF from bytes and returns a document.
- `PdfEditor.pdfFamilies()` — Font families available for text.
- `PdfEditor.pdfTextFontData` — Data for the text and font block of the PDF editor (font-forge's, limited to fonts that can be embedded in a PDF).
- `PdfEditor.ready()` — Loads PDFium in advance.
- `PdfEditor.setup(o)` — Sets the addresses of the engine and fonts.
- `PdfEditor.textFontData` — Data for a text and font block: the font list, loading a font style, adding a font file, the block's labels in a language and the default values.

`await PdfEditor.open(bytes)` returns an object (`doc`):

- `doc.addInk(i, strokes, color, width)` — Adds a freehand drawing.
- `doc.addText(i, x, yTop, text, style)` — Adds text at a point.
- `doc.annotationCount(i)` — Number of annotations (highlights, drawings) on a page.
- `doc.close()` — Frees the memory.
- `doc.deletePage(i)` — Deletes a page.
- `doc.duplicatePage(i)` — Inserts a copy of a page right after it.
- `doc.editParagraph(i, para, newText, style)` — Replaces the text of a paragraph, keeping its place and line breaks.
- `doc.highlight(i, r, color)` — Highlights a rectangle.
- `doc.importPages(src, at, indexes)` — Copies pages of another open document (all, or the given indexes) to a position.
- `doc.insertBlankPage(at, width, height)` — Inserts an empty page.
- `doc.insertImage(i, img, r)` — Inserts a picture into a rectangle.
- `doc.merge(bytes, at)` — Adds the pages of another PDF.
- `doc.movePage(from, to)` — Moves a page.
- `doc.pageCount` — Number of pages.
- `doc.pageSize(i)` — Page width and height in points.
- `doc.paragraphAt(i, x, y)` — Paragraph under a point of the page.
- `doc.paragraphs(i)` — Paragraphs of text on a page with their position and font.
- `doc.rectToView(i, view, r)` — Page-space rectangle {x0, y0, x1, y1} → rectangle on the rendered page {left, top, width, height}.
- `doc.redact(i, r, fill)` — Paints over a rectangle and removes what was under it.
- `doc.render(i, scale)` — Draws a page at a scale: {width, height, data}.
- `doc.rotatePage(i, quarterTurns)` — Rotates a page by quarter turns.
- `doc.save()` — Returns the document as bytes.
- `doc.textObjects(i)` — Every text object of a page with its text, position, size and font.
- `doc.toPage(i, view, x, y)` — Point on the rendered page → point in page space (points, y up).
- `doc.toView(i, view, x, y)` — Point in page space → point on the rendered page.
- `doc.watermark(img, o)` — Puts a picture ({width, height, data}) on pages as a watermark or a background: {pages, position, size (% of the page width), opacity, behind}; returns the number of pages.
- `doc.wrap(font, size, text, maxWidth)` — Splits text into lines that fit a width, using the real glyph widths of the font.

The full reference, in 29 languages: https://openlibs.dev/en/lib/pdf-editor/ · TypeScript types: `index.d.ts`.

## React, Vue and Svelte

Ready components, one file each: they draw when they mount, follow new props and clean up when they unmount.

- React 18 and 19: [`examples/react/PdfPreview.jsx`](https://github.com/OpenLibsDev/pdf-editor/blob/main/examples/react/PdfPreview.jsx)
- Vue 3 (`<script setup>`): [`examples/vue/PdfPreview.vue`](https://github.com/OpenLibsDev/pdf-editor/blob/main/examples/vue/PdfPreview.vue)
- Svelte 5 (runes): [`examples/svelte/PdfPreview.svelte`](https://github.com/OpenLibsDev/pdf-editor/blob/main/examples/svelte/PdfPreview.svelte)

Install the library with npm, and give the page the import map of the files it loads at run time (above). With server rendering (Next.js, Nuxt, SvelteKit), show the component only in the browser. On the [documentation page](https://openlibs.dev/en/lib/pdf-editor/#usage) each one opens as a ready Vite project on StackBlitz.

## The app

The whole app in a page of yours: Bootstrap 5.3 for the look, an import map for the modules, an element where the app goes.

```html
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>PDF editor</title>
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.9/dist/css/bootstrap.min.css">
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/bootstrap-icons@1.11.3/font/bootstrap-icons.min.css">
  <script type="importmap">
  {
    "imports": {
      "@openlibsdev/pdf-editor": "https://cdn.jsdelivr.net/npm/@openlibsdev/pdf-editor@1.1.0/src/pdf-editor.js",
      "@openlibsdev/pdf-editor/ui": "https://cdn.jsdelivr.net/npm/@openlibsdev/pdf-editor@1.1.0/src/pdf-editor_ui.js",
      "@openlibsdev/pdf-editor/": "https://cdn.jsdelivr.net/npm/@openlibsdev/pdf-editor@1.1.0/",
      "@openlibsdev/font-forge": "https://cdn.jsdelivr.net/npm/@openlibsdev/font-forge@1.1.0/src/font-forge.js",
      "@openlibsdev/font-forge/ui": "https://cdn.jsdelivr.net/npm/@openlibsdev/font-forge@1.1.0/src/font-forge_ui.js",
      "@openlibsdev/font-forge/": "https://cdn.jsdelivr.net/npm/@openlibsdev/font-forge@1.1.0/",
      "@openlibsdev/image-forge": "https://cdn.jsdelivr.net/npm/@openlibsdev/image-forge@1.1.0/src/image-forge.js",
      "@openlibsdev/image-forge/ui": "https://cdn.jsdelivr.net/npm/@openlibsdev/image-forge@1.1.0/src/image-forge_ui.js",
      "@openlibsdev/image-forge/": "https://cdn.jsdelivr.net/npm/@openlibsdev/image-forge@1.1.0/",
      "@openlibsdev/app-kit": "https://cdn.jsdelivr.net/npm/@openlibsdev/app-kit@1.0.0/src/app-kit/app-kit.js",
      "@openlibsdev/app-kit/shared/": "https://cdn.jsdelivr.net/npm/@openlibsdev/app-kit@1.0.0/src/shared/",
      "@openlibsdev/text-to-speech": "https://cdn.jsdelivr.net/npm/@openlibsdev/text-to-speech@1.0.0/src/text-to-speech.js",
      "@openlibsdev/text-to-speech/ui": "https://cdn.jsdelivr.net/npm/@openlibsdev/text-to-speech@1.0.0/src/text-to-speech_ui.js",
      "@openlibsdev/text-to-speech/": "https://cdn.jsdelivr.net/npm/@openlibsdev/text-to-speech@1.0.0/",
      "@embedpdf/pdfium": "https://cdn.jsdelivr.net/npm/@embedpdf/pdfium@2.15.1/dist/index.browser.js",
      "@embedpdf/pdfium/pdfium.wasm": "https://cdn.jsdelivr.net/npm/@embedpdf/pdfium@2.15.1/dist/pdfium.wasm",
      "@imagemagick/magick-wasm": "https://cdn.jsdelivr.net/npm/@imagemagick/magick-wasm@0.0.35/dist/index.js",
      "@imagemagick/magick-wasm/magick.wasm": "https://cdn.jsdelivr.net/npm/@imagemagick/magick-wasm@0.0.35/dist/magick.wasm",
      "@popperjs/core": "https://cdn.jsdelivr.net/npm/@popperjs/core@2.11.8/+esm",
      "@simonwep/pickr": "https://cdn.jsdelivr.net/npm/@simonwep/pickr@1.10.2/dist/pickr.min.mjs",
      "@simonwep/pickr/dist/themes/classic.min.css": "https://cdn.jsdelivr.net/npm/@simonwep/pickr@1.10.2/dist/themes/classic.min.css",
      "bootstrap": "https://cdn.jsdelivr.net/npm/bootstrap@5.3.9/dist/js/bootstrap.esm.min.js",
      "dejavu-fonts/": "https://cdn.jsdelivr.net/npm/dejavu-fonts-ttf@2.37.3/ttf/",
      "google-fonts/": "https://fonts.googleapis.com/",
      "harfbuzzjs": "https://cdn.jsdelivr.net/npm/harfbuzzjs@1.6.4/dist/index.mjs",
      "imagetracerjs": "https://cdn.jsdelivr.net/npm/imagetracerjs@1.2.6/+esm",
      "jspdf": "https://cdn.jsdelivr.net/npm/jspdf@4.2.1/+esm"
    }
  }
  </script>
</head>
<body>
  <main class="container py-3">
    <div data-ol-mount></div>
  </main>
  <script type="module">
    import { init } from "@openlibsdev/pdf-editor/ui";
    const app = await init({ lang: "en" });
  </script>
</body>
</html>
```

`init(options)` builds the app and resolves with it (`App` in `ui.d.ts`):

- `lang` — the language of its texts, one of the 29 below; `"en"` by default;
- `mount` — where it goes: an element or a CSS selector; by default the element with `data-ol-mount`, else the end of `<body>`;
- `template` — the address of your own template (see below).

The running app: `app.setLang("de")`, `app.log("ok", "Done")`, `app.project()` (the project as an object), `app.exportProject()`, `app.openProject(data)`, `app.t(key)` …

### Language and theme

The texts come in 29 languages: `ar`, `bo`, `ca`, `cs`, `de`, `en`, `es`, `eu`, `fa`, `fr`, `he`, `hi`, `hr`, `hu`, `id`, `is`, `it`, `ja`, `ko`, `pl`, `pt`, `pt-BR`, `ro`, `ru`, `sq`, `tr`, `uk`, `zh-Hans`, `zh-Hant`. Switch without a reload with `app.setLang(code)` or with the event the OpenLibs apps listen to:

```js
document.dispatchEvent(new CustomEvent("app:lang", { detail: { code: "de" } }));
```

The app sets `<html lang dir>`: Arabic, Hebrew and Persian go right to left.

The light or dark look is Bootstrap's `data-bs-theme` on `<html>`. After you switch it, tell the app, so that what it draws itself (canvases, previews) follows:

```js
document.documentElement.setAttribute("data-bs-theme", "dark");
document.dispatchEvent(new CustomEvent("app:theme", { detail: { mode: "dark", dark: true } }));
```

### The template

The app's markup is `src/pdf-editor_tpl.html`: blocks (`<template data-block="name">`) that go into App-Kit's frame — the title bar, the toolbar, the "Settings" and "Result" cards, the windows. Its texts are keys (`data-i18n="key"`), filled from `src/locales/<lang>.json`.

- **One block of your own**: put `<template data-block="name">…</template>` into your page; the app takes it instead of its own.
- **A template of your own**: copy `src/pdf-editor_tpl.html`, change it, and pass its address: `init({ template: "/my/pdf-editor_tpl.html" })`.
- **Only some blocks**: a template that builds on this one gives only the blocks it changes: `<template data-extends="@openlibsdev/pdf-editor/src/pdf-editor_tpl.html"></template>` and then its blocks (the address is found through the import map).

Keep the `id` and `data-*` attributes the code uses; the classes and the layout are yours. The common styles are `src/shared/layout.css` of App-Kit (linked by the app when the page does not), its own are in `src/pdf-editor.css`.

### Working offline

The toolbar gets an **Offline** button: it keeps the app and everything it needs on the device, so the app opens and works without the network. It needs one file on your site, App-Kit's service worker: copy `src/app-kit/offline-worker.js` of `@openlibsdev/app-kit` next to your page as `sw.js` and register it there:

```html
<script>
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("./sw.js");
</script>
```

Without it there is no button, so a page never shows one that cannot work. The worker serves only the files the button kept (your site's files from the network first, so an update is never mixed with old code; the kept copy only without the network); every other request of your site goes to the network as before. The button's texts come in the 29 languages.

### Demo

`demo/index.html` is a page with the app, a light / dark switch and a language menu. Serve the package folder and open it:

```sh
npx serve .
# then http://localhost:3000/demo/
```

It loads the package's own files from `../src/` and the rest from jsDelivr. Its `sw.js` is App-Kit's worker: the Offline button works there too.

## Dependencies

| Package | Version | License |
|---|---|---|
| [@embedpdf/pdfium](https://v2.embedpdf.com/docs/pdfium/introduction) | 2.15.1 | MIT |
| [@imagemagick/magick-wasm](https://github.com/dlemstra/magick-wasm) | 0.0.35 | Apache-2.0 |
| [@popperjs/core](https://github.com/floating-ui/floating-ui) | 2.11.8 | MIT |
| [@simonwep/pickr](https://github.com/simonwep/pickr#readme) | 1.10.2 | MIT |
| [bootstrap](https://getbootstrap.com/) | 5.3.9 | MIT |
| [bootstrap-icons](https://icons.getbootstrap.com/) | 1.11.3 | MIT |
| [dejavu-fonts-ttf](https://dejavu-fonts.github.io/) | 2.37.3 | Bitstream-Vera |
| [Google Fonts](https://fonts.google.com/) |  | OFL-1.1 (each font its own) |
| [harfbuzzjs](https://harfbuzz.github.io/harfbuzzjs) | 1.6.4 | MIT |
| [imagetracerjs](https://github.com/jankovicsandras/imagetracerjs#readme) | 1.2.6 | Unlicense |
| [jspdf](https://github.com/parallax/jsPDF) | 4.2.1 | MIT |

Each is loaded from its own address (jsDelivr, esm.sh, unpkg or the import map you give); this package holds none of their files.

## Contributing

Bug reports, ideas and better translations are welcome: see [CONTRIBUTING.md](https://github.com/OpenLibsDev/pdf-editor/blob/main/CONTRIBUTING.md). A security problem: please report it privately, as [SECURITY.md](https://github.com/OpenLibsDev/pdf-editor/blob/main/SECURITY.md) says.

## License

MIT © 2026 OpenLibs team · [openlibs.dev](https://openlibs.dev)
