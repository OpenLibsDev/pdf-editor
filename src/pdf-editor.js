/*!
 * pdf-editor — a standalone ES module for real PDF editing in the browser,
 * built on PDFium (the PDF engine of Chrome, Apache-2.0) compiled to
 * WebAssembly by @embedpdf/pdfium (MIT). Logic only: no page wiring, no
 * storage, no external URLs. Bare specifiers from the page's import map:
 *   "@embedpdf/pdfium"              the engine (ES module)
 *   "@embedpdf/pdfium/pdfium.wasm"  its WebAssembly binary
 *   "font-forge"                    fonts (families, bold / italic cuts, uploads)
 *   "image-forge"                   ImageMagick's named colors for the color fields
 *
 * Editing is real, object by object, the way a professional editor works:
 * the text objects of a page are grouped into lines and paragraphs; editing a
 * paragraph removes its objects from the page content and writes new text
 * objects (in the original font when it has every glyph, otherwise in a
 * substitute TrueType font that is embedded), and the content below moves up
 * or down to make room. Redaction removes text for good. Annotations (ink,
 * text highlight, rectangle), images and page operations are PDF objects too.
 *
 *   import PdfEditor from "@openlibsdev/pdf-editor";
 *   const doc = await PdfEditor.open(bytes);          // or await PdfEditor.create()
 *   const img = doc.render(0, 1.5);                   // { width, height, data: RGBA }
 *   const p = doc.paragraphAt(0, x, y);               // page space (points, y up)
 *   await doc.editParagraph(0, p, "New text", { family: "DejaVu Sans", bold: true });
 *   const out = doc.save();                           // Uint8Array
 *
 * Coordinates: "page space" is PDF user space in points (origin bottom left,
 * y up). toPage() / toView() convert to and from a rendered view (pixels,
 * y down) and handle the page rotation.
 *
 * Fonts: every font that font-forge resolves (and every uploaded font) is
 * handed to this module as bytes through font-forge's backend hook, so it can
 * be embedded. PDF needs TrueType / OpenType files: families served as WOFF2
 * (Google Fonts) cannot be embedded and are left out of pdfFamilies().
 *
 * License: MIT (this file). PDFium: Apache-2.0.
 *
 * Live demo:     https://openlibs.dev/en/app/pdf-editor/
 * Documentation: https://openlibs.dev/en/lib/pdf-editor/
 * Source:        https://github.com/OpenLibsDev/pdf-editor
 */
import { addBackend, textFontData } from "@openlibsdev/font-forge";
import { listNamedColors, namedColorTexts, findNamedColor } from "@openlibsdev/image-forge";

const APP = { name: "PDF-Editor", version: "1.1.0", created: "2026-11-13" };
/* where a watermark picture goes on a page ("fill": over the whole page) */
const WATERMARK_POSITIONS = ["center", "topLeft", "topRight", "bottomLeft", "bottomRight", "fill"];
const A4 = [595.28, 841.89];
const SUBSTITUTE = { sans: "DejaVu Sans", serif: "DejaVu Serif", mono: "DejaVu Sans Mono" };
const ANNOT = { SQUARE: 5, HIGHLIGHT: 9, INK: 15 };
const OBJ = { TEXT: 1, PATH: 2, IMAGE: 3, SHADING: 4, FORM: 5 };

/* ----- fonts: bytes of every resolved font, by its registered name ----- */
const fontBytes = {};
addBackend("pdf-editor", function (name, bytes) { fontBytes[name] = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes); });
function addFontBytes(name, bytes) { fontBytes[name] = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes); return name; }
function isTrueTypeOrOpenType(b) {
    if (!b || b.length < 4) return false;
    const t = String.fromCharCode(b[0], b[1], b[2], b[3]);
    return t === "\u0000\u0001\u0000\u0000" || t === "OTTO" || t === "true" || t === "ttcf";
}
/* The families of font-forge that can be embedded in a PDF (TrueType / OpenType files). */
function pdfFamilies() {
    return textFontData.listFamilies().filter(function (f) { return f.kind === "embedded"; });
}
/* The text + font block data for PDF: font-forge's, limited to embeddable families. */
const pdfTextFontData = Object.freeze(Object.assign({}, textFontData, { listFamilies: pdfFamilies }));
async function fontFor(family, bold, italic) {
    const name = await textFontData.useFamily(family, { bold: !!bold, italic: !!italic });
    const bytes = fontBytes[name];
    if (!bytes) throw new Error("pdf-editor: no font file for \"" + name + "\"");
    if (!isTrueTypeOrOpenType(bytes)) throw new Error("pdf-editor: \"" + name + "\" is not a TrueType / OpenType file and cannot be embedded in a PDF");
    return { name: name, bytes: bytes };
}

/* ----- the engine ----- */
let enginePromise = null, P = null;
/* Optional: hand over a ready engine or the wasm bytes (tests, offline use). */
function setup(o) {
    o = o || {};
    if (o.pdfium) { P = o.pdfium; enginePromise = Promise.resolve(P); }
    else if (o.wasmBinary) enginePromise = startEngine(o.wasmBinary, o.init);
    return BarePdfEditor;
}
async function startEngine(wasmBinary, initFn) {
    const init = initFn || (await import("@embedpdf/pdfium")).init;
    if (!wasmBinary) {
        const r = await fetch(import.meta.resolve("@embedpdf/pdfium/pdfium.wasm"));
        if (!r.ok) throw new Error("pdf-editor: could not load the PDF engine (HTTP " + r.status + ")");
        wasmBinary = new Uint8Array(await r.arrayBuffer());
    }
    const pdfium = await init({ wasmBinary: wasmBinary });
    pdfium.FPDF_InitLibrary();
    P = pdfium;
    return pdfium;
}
function ready() { if (!enginePromise) enginePromise = startEngine(); return enginePromise; }

/* ----- small memory helpers ----- */
function M() { return P.pdfium; }
function malloc(n) { return M().wasmExports.malloc(n); }
function free(p) { if (p) M().wasmExports.free(p); }
function f32(ptr, n) { return Array.from(new Float32Array(M().HEAPU8.buffer, ptr, n)); }
function withMem(n, fn) { const p = malloc(n); try { return fn(p); } finally { free(p); } }
function putF32(ptr, arr) { new Float32Array(M().HEAPU8.buffer, ptr, arr.length).set(arr); }
function utf16(str) { const n = (str.length + 1) * 2, p = malloc(n); M().stringToUTF16(str, p, n); return p; }
function copyIn(bytes) { const p = malloc(bytes.length); M().HEAPU8.set(bytes, p); return p; }
function hexToRgb(hex) {
    const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex || "#000000");
    return m ? [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)] : [0, 0, 0];
}
function rgbToHex(c) { return "#" + c.slice(0, 3).map(function (v) { return ("0" + Math.round(v).toString(16)).slice(-2); }).join(""); }

/* ----- documents ----- */
async function open(bytes) {
    await ready();
    const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    const ptr = copyIn(b);                       // PDFium reads from this memory for the document's lifetime
    const doc = P.FPDF_LoadMemDocument(ptr, b.length, "");
    if (!doc) { free(ptr); throw new Error("pdf-editor: this file could not be opened as a PDF (error " + P.FPDF_GetLastError() + ")"); }
    return new PdfDocument(doc, [ptr]);
}
/* A new document with one empty A4 page. */
async function create(width, height) {
    await ready();
    const doc = P.FPDF_CreateNewDocument();
    const d = new PdfDocument(doc, []);
    d.insertBlankPage(0, width || A4[0], height || A4[1]);
    return d;
}

class PdfDocument {
    constructor(doc, buffers) { this._doc = doc; this._buffers = buffers; this._fonts = {}; this._pages = {}; }

    /* ----- pages ----- */
    get pageCount() { return P.FPDF_GetPageCount(this._doc); }
    _page(i) {
        if (this._pages[i]) return this._pages[i];
        const h = P.FPDF_LoadPage(this._doc, i);
        if (!h) throw new Error("pdf-editor: page " + (i + 1) + " could not be loaded");
        return (this._pages[i] = h);
    }
    _closePages() { for (const k in this._pages) P.FPDF_ClosePage(this._pages[k]); this._pages = {}; }
    /* The page size as shown (points, rotation applied). */
    pageSize(i) { const p = this._page(i); return { width: P.FPDF_GetPageWidthF(p), height: P.FPDF_GetPageHeightF(p), rotation: P.FPDFPage_GetRotation(p) * 90 }; }
    /* RGBA pixels of a page; scale 1 = 72 dpi. Annotations included. */
    render(i, scale) {
        const p = this._page(i), s = this.pageSize(i);
        const W = Math.max(1, Math.round(s.width * (scale || 1))), H = Math.max(1, Math.round(s.height * (scale || 1)));
        const bmp = P.FPDFBitmap_Create(W, H, 1);
        P.FPDFBitmap_FillRect(bmp, 0, 0, W, H, 0xFFFFFFFF);
        P.FPDF_RenderPageBitmap(bmp, p, 0, 0, W, H, 0, 0x01 | 0x10);   // annotations, RGBA byte order
        const ptr = P.FPDFBitmap_GetBuffer(bmp), stride = P.FPDFBitmap_GetStride(bmp);
        const data = new Uint8ClampedArray(W * H * 4);
        for (let y = 0; y < H; y++) data.set(M().HEAPU8.subarray(ptr + y * stride, ptr + y * stride + W * 4), y * W * 4);
        P.FPDFBitmap_Destroy(bmp);
        return { width: W, height: H, data: data };
    }
    /* view = { width, height } of a rendered page -> page space and back. */
    toPage(i, view, x, y) {
        const p = this._page(i);
        return withMem(16, function (m) {
            P.FPDF_DeviceToPage(p, 0, 0, view.width, view.height, 0, Math.round(x), Math.round(y), m, m + 8);
            const d = new Float64Array(M().HEAPU8.buffer, m, 2); return { x: d[0], y: d[1] };
        });
    }
    toView(i, view, x, y) {
        const p = this._page(i);
        return withMem(8, function (m) {
            P.FPDF_PageToDevice(p, 0, 0, view.width, view.height, 0, x, y, m, m + 4);
            const d = new Int32Array(M().HEAPU8.buffer, m, 2); return { x: d[0], y: d[1] };
        });
    }
    /* A page-space rectangle {x0,y0,x1,y1} as a view rectangle {left,top,width,height}. */
    rectToView(i, view, r) {
        const a = this.toView(i, view, r.x0, r.y0), b = this.toView(i, view, r.x1, r.y1);
        return { left: Math.min(a.x, b.x), top: Math.min(a.y, b.y), width: Math.abs(b.x - a.x), height: Math.abs(b.y - a.y) };
    }

    /* ----- objects ----- */
    _bounds(obj) {
        return withMem(16, function (m) { P.FPDFPageObj_GetBounds(obj, m, m + 4, m + 8, m + 12); const b = f32(m, 4); return { x0: b[0], y0: b[1], x1: b[2], y1: b[3] }; });
    }
    _matrix(obj) { return withMem(24, function (m) { P.FPDFPageObj_GetMatrix(obj, m); return f32(m, 6); }); }
    _fill(obj) {
        return withMem(16, function (m) { P.FPDFPageObj_GetFillColor(obj, m, m + 4, m + 8, m + 12); const c = new Uint32Array(M().HEAPU8.buffer, m, 4); return [c[0], c[1], c[2], c[3]]; });
    }
    _fontInfo(font) {
        const name = withMem(256, function (m) { const n = P.FPDFFont_GetBaseFontName(font, m, 256); return n ? M().UTF8ToString(m) : ""; });
        const angle = withMem(4, function (m) { return P.FPDFFont_GetItalicAngle(font, m) ? new Int32Array(M().HEAPU8.buffer, m, 1)[0] : 0; });
        const weight = P.FPDFFont_GetWeight(font);
        const clean = name.replace(/^[A-Z]{6}\+/, "");
        return {
            name: clean,
            bold: weight >= 600 || /bold|black|heavy|semibold|demi/i.test(clean),
            italic: angle !== 0 || /italic|oblique/i.test(clean),
            kind: /mono|courier|consol|menlo/i.test(clean) ? "mono" : (/serif|times|georgia|garamond|roman|cambria|book|minion|baskerville/i.test(clean) && !/sans/i.test(clean) ? "serif" : "sans")
        };
    }
    /* Every text object of a page, in page space. */
    textObjects(i) {
        const p = this._page(i), tp = P.FPDFText_LoadPage(p), out = [];
        try {
            const n = P.FPDFPage_CountObjects(p);
            for (let k = 0; k < n; k++) {
                const o = P.FPDFPage_GetObject(p, k);
                if (P.FPDFPageObj_GetType(o) !== OBJ.TEXT) continue;
                const len = P.FPDFTextObj_GetText(o, tp, 0, 0);
                let text = "";
                if (len > 2) text = withMem(len, function (m) { P.FPDFTextObj_GetText(o, tp, m, len); return M().UTF16ToString(m); });
                if (!text) continue;
                const mtx = this._matrix(o), b = this._bounds(o);
                const fs = withMem(4, function (m) { P.FPDFTextObj_GetFontSize(o, m); return new Float32Array(M().HEAPU8.buffer, m, 1)[0]; });
                const scaleY = Math.hypot(mtx[2], mtx[3]) || 1;
                const font = P.FPDFTextObj_GetFont(o);
                out.push({
                    obj: o, text: text, bounds: b, matrix: mtx, baseline: mtx[5], x: mtx[4],
                    size: fs * scaleY, rotated: Math.abs(mtx[1]) > 1e-3 || Math.abs(mtx[2]) > 1e-3,
                    color: rgbToHex(this._fill(o)), font: font, fontInfo: this._fontInfo(font),
                    invisible: P.FPDFTextObj_GetTextRenderMode(o) === 3
                });
            }
        } finally { P.FPDFText_ClosePage(tp); }
        return out;
    }
    /* Text objects grouped into lines (same baseline, side by side) and lines into
       paragraphs (same column, similar size, regular line spacing). */
    paragraphs(i) {
        const objs = this.textObjects(i).filter(function (o) { return !o.invisible; });
        const lines = [];
        objs.slice().sort(function (a, b) { return b.baseline - a.baseline || a.bounds.x0 - b.bounds.x0; }).forEach(function (o) {
            const line = !o.rotated && lines.find(function (l) {
                return !l.rotated && Math.abs(l.baseline - o.baseline) < Math.max(1, 0.3 * Math.min(l.size, o.size)) &&
                    o.bounds.x0 - l.x1 < 1.5 * o.size && l.x0 - o.bounds.x1 < 1.5 * o.size;
            });
            if (line) { line.objs.push(o); line.x0 = Math.min(line.x0, o.bounds.x0); line.x1 = Math.max(line.x1, o.bounds.x1); line.y0 = Math.min(line.y0, o.bounds.y0); line.y1 = Math.max(line.y1, o.bounds.y1); line.size = Math.max(line.size, o.size); }
            else lines.push({ objs: [o], baseline: o.baseline, x0: o.bounds.x0, x1: o.bounds.x1, y0: o.bounds.y0, y1: o.bounds.y1, size: o.size, rotated: o.rotated });
        });
        lines.forEach(function (l) {
            l.objs.sort(function (a, b) { return a.bounds.x0 - b.bounds.x0; });
            let text = "";
            l.objs.forEach(function (o, k) {
                if (k) { const gap = o.bounds.x0 - l.objs[k - 1].bounds.x1; if (gap > 0.15 * o.size && !/\s$/.test(text) && !/^\s/.test(o.text)) text += " "; }
                text += o.text;
            });
            l.text = text.replace(/\s+$/, "");
        });
        lines.sort(function (a, b) { return b.baseline - a.baseline; });
        const paras = [];
        lines.forEach(function (l) {
            const p = !l.rotated && paras.find(function (q) {
                const last = q.lines[q.lines.length - 1];
                const step = last.baseline - l.baseline;
                return !q.rotated && Math.abs(q.size - l.size) <= 0.15 * q.size && step > 0 && step <= 1.75 * q.size &&
                    (q.lineStep ? Math.abs(step - q.lineStep) <= 0.25 * q.lineStep : true) &&
                    Math.abs(l.x0 - q.x0) <= 2 * q.size && l.x0 < q.x1 && l.x1 > q.x0 - q.size;
            });
            if (p) {
                p.lineStep = p.lineStep || (p.lines[p.lines.length - 1].baseline - l.baseline);
                p.lines.push(l); p.x0 = Math.min(p.x0, l.x0); p.x1 = Math.max(p.x1, l.x1); p.y0 = Math.min(p.y0, l.y0);
            } else paras.push({ lines: [l], x0: l.x0, x1: l.x1, y0: l.y0, y1: l.y1, size: l.size, rotated: l.rotated, lineStep: 0 });
        });
        paras.forEach(function (p, k) {
            const first = p.lines[0].objs[0];
            p.index = k;
            p.text = p.lines.map(function (l) { return l.text.trim(); }).join(" ");
            p.objs = [].concat.apply([], p.lines.map(function (l) { return l.objs; }));
            p.baseline = p.lines[0].baseline;
            p.lineStep = p.lineStep || p.size * 1.2;
            p.color = first.color; p.font = first.font; p.fontInfo = first.fontInfo;
            p.bounds = { x0: p.x0, y0: p.y0, x1: p.x1, y1: p.y1 };
        });
        return paras;
    }
    /* The paragraph at a page-space point (with some slack around small text). */
    paragraphAt(i, x, y) {
        let best = null, dist = Infinity;
        this.paragraphs(i).forEach(function (p) {
            const pad = Math.max(3, p.size * 0.35);
            if (x >= p.x0 - pad && x <= p.x1 + pad && y >= p.y0 - pad && y <= p.y1 + pad) {
                const d = Math.abs(y - (p.y0 + p.y1) / 2); if (d < dist) { dist = d; best = p; }
            }
        });
        return best;
    }

    /* ----- fonts in this document ----- */
    _loadFont(name, bytes) {
        if (this._fonts[name]) return this._fonts[name];
        const ptr = copyIn(bytes);
        this._buffers.push(ptr);
        const otf = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]) === "OTTO";
        let h = P.FPDFText_LoadFont(this._doc, ptr, bytes.length, otf ? 1 : 2, true);
        if (!h && otf) h = P.FPDFText_LoadFont(this._doc, ptr, bytes.length, 2, true);
        if (!h) throw new Error("pdf-editor: the font \"" + name + "\" could not be embedded");
        return (this._fonts[name] = h);
    }
    async _styleFont(style, original) {
        // keep the paragraph's own font when nothing about the font was asked for and it has every glyph
        if (original && !style.family && original.canKeep) return { handle: original.font, kept: true };
        const info = original ? original.fontInfo : { kind: "sans", bold: false, italic: false };
        const family = style.family || SUBSTITUTE[info.kind];
        const bold = style.bold != null ? style.bold : info.bold, italic = style.italic != null ? style.italic : info.italic;
        const f = await fontFor(family, bold, italic);
        return { handle: this._loadFont(f.name, f.bytes), kept: false, name: f.name };
    }
    _textObject(font, size, text, color) {
        const o = P.FPDFPageObj_CreateTextObj(this._doc, font, size);
        const t = utf16(text); P.FPDFText_SetText(o, t); free(t);
        const c = hexToRgb(color); P.FPDFPageObj_SetFillColor(o, c[0], c[1], c[2], 255);
        return o;
    }
    _width(font, size, text) {
        if (!text) return 0;
        const o = this._textObject(font, size, text, "#000000");
        const b = this._bounds(o); P.FPDFPageObj_Destroy(o);
        return Math.max(0, b.x1 - b.x0);
    }
    /* Greedy word wrap with the real glyph widths of the font. */
    wrap(font, size, text, maxWidth) {
        const self = this, out = [];
        String(text).split(/\n/).forEach(function (para) {
            const words = para.split(/(\s+)/).filter(function (w) { return w.length; });
            let cur = "";
            words.forEach(function (w) {
                const test = cur + w;
                if (cur.trim() && self._width(font, size, test.replace(/\s+$/, "")) > maxWidth) { out.push(cur.replace(/\s+$/, "")); cur = w.replace(/^\s+/, ""); }
                else cur = test;
            });
            out.push(cur.replace(/\s+$/, ""));
        });
        return out;
    }
    _write(page, lines, font, size, color, x, baseline, step, underline) {
        const made = [];
        lines.forEach(function (line, k) {
            if (!line) return;
            const o = this._textObject(font, size, line, color);
            P.FPDFPageObj_Transform(o, 1, 0, 0, 1, x, baseline - k * step);
            P.FPDFPage_InsertObject(page, o); made.push(o);
            if (underline) {
                const w = this._width(font, size, line), y = baseline - k * step - size * 0.12, c = hexToRgb(color);
                const path = P.FPDFPageObj_CreateNewRect(x, y - size * 0.03, w, Math.max(0.5, size * 0.06));
                P.FPDFPageObj_SetFillColor(path, c[0], c[1], c[2], 255); P.FPDFPath_SetDrawMode(path, 1, false);
                P.FPDFPage_InsertObject(page, path); made.push(path);
            }
        }, this);
        return made;
    }
    /* Moves every page object that lies below `belowY` (page space) and overlaps
       the column [x0, x1] by dy points (negative = down). */
    _shift(page, belowY, x0, x1, dy, skip) {
        if (Math.abs(dy) < 0.01) return 0;
        const n = P.FPDFPage_CountObjects(page); let moved = 0;
        for (let k = 0; k < n; k++) {
            const o = P.FPDFPage_GetObject(page, k);
            if (skip.indexOf(o) >= 0) continue;
            const b = this._bounds(o);
            if (b.y1 <= belowY + 0.5 && b.x1 > x0 && b.x0 < x1) { P.FPDFPageObj_Transform(o, 1, 0, 0, 1, 0, dy); moved++; }
        }
        return moved;
    }

    /* ----- editing ----- */
    /* Replaces a paragraph with new text. style: { family, bold, italic, size, color,
       underline } — anything left out keeps the paragraph's own look. The text is
       wrapped to the paragraph's column, and the content below moves to make room
       (or closes the gap). Returns { lines, keptFont, moved }. */
    async editParagraph(i, para, newText, style) {
        style = style || {};
        const page = this._page(i), text = String(newText);
        const charsOk = Array.from(text.replace(/\s/g, "")).every(function (ch) { return para.text.indexOf(ch) >= 0; });
        const size = style.size || para.size, color = style.color || para.color;
        const sameStyle = style.size == null || Math.abs(style.size - para.size) < 0.01;
        const f = await this._styleFont(style, { font: para.font, fontInfo: para.fontInfo, canKeep: charsOk && sameStyle && style.bold == null && style.italic == null });
        // the column: the widest line among the page's lines that start at this paragraph's left edge
        const pageW = this.pageSize(i).width;
        let right = para.x1;
        this.paragraphs(i).forEach(function (q) { if (Math.abs(q.x0 - para.x0) < 2 * para.size && q.x1 > right) right = q.x1; });
        // a one-line paragraph is a heading or a label: it may grow to the page margin (as wide as its left one)
        if (para.lines.length === 1) right = Math.max(right, pageW - Math.max(18, para.x0));
        right = Math.min(Math.max(right, para.x1), pageW - 18);
        const step = para.lineStep * (size / para.size);
        const lines = text.trim() ? this.wrap(f.handle, size, text, Math.max(size * 2, right - para.x0)) : [];
        const oldBottom = para.y0, x = para.lines[0].objs[0].x, baseline = para.baseline;
        const removed = para.objs.map(function (o) { return o.obj; });
        removed.forEach(function (o) { P.FPDFPage_RemoveObject(page, o); P.FPDFPageObj_Destroy(o); });
        const made = this._write(page, lines, f.handle, size, color, x, baseline, step, style.underline);
        const dy = (para.lines.length - lines.length) * step;           // more lines -> negative -> move down
        const moved = this._shift(page, oldBottom, para.x0, right, dy, made);
        P.FPDFPage_GenerateContent(page);
        return { lines: lines.length, keptFont: f.kept, moved: moved };
    }
    /* New text at a page-space point (the top left of the first line). */
    async addText(i, x, yTop, text, style) {
        style = style || {};
        const page = this._page(i), size = style.size || 12;
        const f = await this._styleFont(style, null);
        const pageW = this.pageSize(i).width;
        const lines = this.wrap(f.handle, size, String(text), Math.max(size * 2, (style.width || (pageW - x - 18))));
        const step = size * (style.lineHeight || 1.2);
        this._write(page, lines, f.handle, size, style.color || "#000000", x, yTop - size * 0.8, step, style.underline);
        P.FPDFPage_GenerateContent(page);
        return { lines: lines.length };
    }
    /* Removes for good everything that lies in a page-space rectangle: the text
       under it, and images / drawings that sit entirely inside it. With fill,
       a black box marks the place. */
    redact(i, r, fill) {
        const page = this._page(i);
        withMem(16, function (m) { putF32(m, [r.x0, r.y1, r.x1, r.y0]); P.EPDFText_RedactInRect(page, m, true, false); });
        const n = P.FPDFPage_CountObjects(page), gone = [];
        for (let k = 0; k < n; k++) {
            const o = P.FPDFPage_GetObject(page, k), t = P.FPDFPageObj_GetType(o), b = this._bounds(o);
            if (t !== OBJ.TEXT && b.x0 >= r.x0 - 0.5 && b.x1 <= r.x1 + 0.5 && b.y0 >= r.y0 - 0.5 && b.y1 <= r.y1 + 0.5) gone.push(o);
            else if (t === OBJ.TEXT && b.x0 >= r.x0 - 0.5 && b.x1 <= r.x1 + 0.5 && b.y0 >= r.y0 - 0.5 && b.y1 <= r.y1 + 0.5) gone.push(o);
        }
        gone.forEach(function (o) { P.FPDFPage_RemoveObject(page, o); P.FPDFPageObj_Destroy(o); });
        if (fill) {
            const box = P.FPDFPageObj_CreateNewRect(r.x0, r.y0, r.x1 - r.x0, r.y1 - r.y0);
            P.FPDFPageObj_SetFillColor(box, 0, 0, 0, 255); P.FPDFPath_SetDrawMode(box, 1, false);
            P.FPDFPage_InsertObject(page, box);
        }
        P.FPDFPage_GenerateContent(page);
        return gone.length;
    }
    /* An image (RGBA pixels) placed in a page-space rectangle. */
    insertImage(i, img, r) {
        const page = this._page(i), w = img.width, h = img.height;
        const bmp = P.FPDFBitmap_Create(w, h, 1), ptr = P.FPDFBitmap_GetBuffer(bmp), stride = P.FPDFBitmap_GetStride(bmp), heap = M().HEAPU8;
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
            const s = (y * w + x) * 4, d = ptr + y * stride + x * 4;
            heap[d] = img.data[s + 2]; heap[d + 1] = img.data[s + 1]; heap[d + 2] = img.data[s]; heap[d + 3] = img.data[s + 3];
        }
        const o = P.FPDFPageObj_NewImageObj(this._doc);
        const ok = P.FPDFImageObj_SetBitmap(0, 0, o, bmp);
        P.FPDFBitmap_Destroy(bmp);
        if (!ok) { P.FPDFPageObj_Destroy(o); throw new Error("pdf-editor: the image could not be added"); }
        withMem(24, function (m) { putF32(m, [r.x1 - r.x0, 0, 0, r.y1 - r.y0, r.x0, r.y0]); P.FPDFPageObj_SetMatrix(o, m); });
        P.FPDFPage_InsertObject(page, o);
        P.FPDFPage_GenerateContent(page);
    }

    /* A picture on pages, as a watermark or a background: img = RGBA pixels { width, height, data }.
       o: { pages (indexes; default every page), position (WATERMARK_POSITIONS, default "center"), size (% of the
       page width, default 50), opacity (0..1, default 0.3), behind (under the page content, default false) }.
       The picture stays upright on turned pages. -> the number of pages it was put on. */
    watermark(img, o) {
        o = o || {};
        const pos = WATERMARK_POSITIONS.indexOf(o.position) >= 0 ? o.position : "center";
        const size = Math.max(1, Math.min(100, +o.size || 50)), op = o.opacity == null ? 0.3 : Math.max(0, Math.min(1, +o.opacity));
        const pages = (Array.isArray(o.pages) ? o.pages : Array.from({ length: this.pageCount }, function (_, k) { return k; }))
            .filter(function (k) { return k >= 0 && k < this.pageCount; }, this);
        const w = img.width, h = img.height, bmp = P.FPDFBitmap_Create(w, h, 1), ptr = P.FPDFBitmap_GetBuffer(bmp), stride = P.FPDFBitmap_GetStride(bmp), heap = M().HEAPU8;
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
            const si = (y * w + x) * 4, d = ptr + y * stride + x * 4;
            heap[d] = img.data[si + 2]; heap[d + 1] = img.data[si + 1]; heap[d + 2] = img.data[si]; heap[d + 3] = Math.round(img.data[si + 3] * op);
        }
        const K = 100;   // the view is measured in 1/100 pt, so the corners are exact
        try {
            pages.forEach(function (i) {
                const page = this._page(i), ps = this.pageSize(i), view = { width: ps.width * K, height: ps.height * K };
                let r;      // the picture's place as shown (points, y down)
                if (pos === "fill") r = { left: 0, top: 0, width: ps.width, height: ps.height };
                else {
                    const ww = ps.width * size / 100, hh = ww * h / w, m = Math.min(ps.width, ps.height) * 0.04;
                    r = { width: ww, height: hh,
                        left: /Left$/.test(pos) ? m : /Right$/.test(pos) ? ps.width - ww - m : (ps.width - ww) / 2,
                        top: /^top/.test(pos) ? m : /^bottom/.test(pos) ? ps.height - hh - m : (ps.height - hh) / 2 };
                }
                const at = function (x, y) { return this.toPage(i, view, x * K, y * K); }.bind(this);
                const bl = at(r.left, r.top + r.height), br = at(r.left + r.width, r.top + r.height), tl = at(r.left, r.top);
                const obj = P.FPDFPageObj_NewImageObj(this._doc);
                if (!P.FPDFImageObj_SetBitmap(0, 0, obj, bmp)) { P.FPDFPageObj_Destroy(obj); throw new Error("pdf-editor: the image could not be added"); }
                withMem(24, function (m) { putF32(m, [br.x - bl.x, br.y - bl.y, tl.x - bl.x, tl.y - bl.y, bl.x, bl.y]); P.FPDFPageObj_SetMatrix(obj, m); });
                if (o.behind && P.FPDFPage_InsertObjectAtIndex) P.FPDFPage_InsertObjectAtIndex(page, obj, 0); else P.FPDFPage_InsertObject(page, obj);
                P.FPDFPage_GenerateContent(page);
            }, this);
        } finally { P.FPDFBitmap_Destroy(bmp); }
        return pages.length;
    }

    /* ----- annotations ----- */
    _annot(page, type, rect, color, opacity) {
        const a = P.FPDFPage_CreateAnnot(page, type);
        if (!a) throw new Error("pdf-editor: the annotation could not be created");
        const c = hexToRgb(color);
        // opacity 0..1 -> the engine's 0..255; the alpha of a color sets the annotation's opacity too
        const alpha = opacity == null ? 255 : Math.round(Math.max(0, Math.min(1, opacity)) * 255);
        withMem(16, function (m) { putF32(m, [rect.x0, rect.y1, rect.x1, rect.y0]); P.FPDFAnnot_SetRect(a, m); });
        P.FPDFAnnot_SetColor(a, 0, c[0], c[1], c[2], alpha);
        P.FPDFAnnot_SetFlags(a, 4);                                   // print
        if (opacity != null) P.EPDFAnnot_SetOpacity(a, alpha);
        return a;
    }
    /* A freehand drawing: strokes = [[[x, y], ...], ...] in page space. */
    addInk(i, strokes, color, width) {
        const page = this._page(i), pts = [].concat.apply([], strokes);
        if (!pts.length) return;
        const w = width || 2, xs = pts.map(function (p) { return p[0]; }), ys = pts.map(function (p) { return p[1]; });
        const rect = { x0: Math.min.apply(null, xs) - w, y0: Math.min.apply(null, ys) - w, x1: Math.max.apply(null, xs) + w, y1: Math.max.apply(null, ys) + w };
        const a = this._annot(page, ANNOT.INK, rect, color);
        strokes.forEach(function (s) {
            withMem(s.length * 8, function (m) { putF32(m, [].concat.apply([], s)); P.FPDFAnnot_AddInkStroke(a, m, s.length); });
        });
        P.FPDFAnnot_SetBorder(a, 0, 0, w);
        P.EPDFAnnot_GenerateAppearance(a);
        P.FPDFPage_CloseAnnot(a);
    }
    /* A highlight over the text lines in a page-space rectangle (a real text
       highlight with one quad per line); a plain rectangle when there is no text. */
    highlight(i, r, color) {
        const page = this._page(i);
        const lines = [];
        this.paragraphs(i).forEach(function (p) { p.lines.forEach(function (l) { if (l.x1 > r.x0 && l.x0 < r.x1 && l.y1 > r.y0 && l.y0 < r.y1) lines.push(l); }); });
        if (!lines.length) {
            const s = this._annot(page, ANNOT.SQUARE, r, color, 0.35);
            const c = hexToRgb(color); P.FPDFAnnot_SetColor(s, 1, c[0], c[1], c[2], 89);   // interior, 35 %
            P.FPDFAnnot_SetBorder(s, 0, 0, 0);
            P.EPDFAnnot_GenerateAppearance(s); P.FPDFPage_CloseAnnot(s);
            return 0;
        }
        const quads = lines.map(function (l) { return { x0: Math.max(l.x0, r.x0), x1: Math.min(l.x1, r.x1), y0: l.y0, y1: l.y1 }; });
        const rect = { x0: Math.min.apply(null, quads.map(function (q) { return q.x0; })), y0: Math.min.apply(null, quads.map(function (q) { return q.y0; })), x1: Math.max.apply(null, quads.map(function (q) { return q.x1; })), y1: Math.max.apply(null, quads.map(function (q) { return q.y1; })) };
        const a = this._annot(page, ANNOT.HIGHLIGHT, rect, color);
        quads.forEach(function (q) { withMem(32, function (m) { putF32(m, [q.x0, q.y1, q.x1, q.y1, q.x0, q.y0, q.x1, q.y0]); P.FPDFAnnot_AppendAttachmentPoints(a, m); }); });
        P.EPDFAnnot_GenerateAppearance(a); P.FPDFPage_CloseAnnot(a);
        return quads.length;
    }
    annotationCount(i) { return P.FPDFPage_GetAnnotCount(this._page(i)); }

    /* ----- pages ----- */
    rotatePage(i, quarterTurns) { const p = this._page(i); P.FPDFPage_SetRotation(p, ((P.FPDFPage_GetRotation(p) + (quarterTurns || 1)) % 4 + 4) % 4); }
    deletePage(i) { if (this.pageCount <= 1) throw new Error("pdf-editor: the last page cannot be deleted"); this._closePages(); P.FPDFPage_Delete(this._doc, i); }
    insertBlankPage(at, width, height) { this._closePages(); const p = P.FPDFPage_New(this._doc, at, width || A4[0], height || A4[1]); P.FPDF_ClosePage(p); }
    movePage(from, to) {
        this._closePages();
        withMem(4, function (m) { new Int32Array(M().HEAPU8.buffer, m, 1)[0] = from; if (!P.FPDF_MovePages(this._doc, m, 1, to)) throw new Error("pdf-editor: the page could not be moved"); }.bind(this));
    }
    /* Copies pages of another PdfDocument (all, or the given indexes) to position `at`. */
    importPages(src, at, indexes) {
        this._closePages();
        const list = indexes || Array.from({ length: src.pageCount }, function (_, k) { return k; });
        withMem(list.length * 4, function (m) {
            new Int32Array(M().HEAPU8.buffer, m, list.length).set(list);
            if (!P.FPDF_ImportPagesByIndex(this._doc, src._doc, m, list.length, at)) throw new Error("pdf-editor: the pages could not be imported");
        }.bind(this));
    }
    async duplicatePage(i) { const copy = await open(this.save()); try { this.importPages(copy, i + 1, [i]); } finally { copy.close(); } }
    async merge(bytes, at) { const other = await open(bytes); try { this.importPages(other, at == null ? this.pageCount : at); } finally { other.close(); } }

    /* ----- saving ----- */
    save() {
        this._closePages();
        const chunks = [];
        const fn = M().addFunction(function (pThis, pData, size) { chunks.push(M().HEAPU8.slice(pData, pData + size)); return 1; }, "iiii");
        const fw = malloc(8);
        try {
            M().setValue(fw, 1, "i32"); M().setValue(fw + 4, fn, "i32");
            if (!P.FPDF_SaveAsCopy(this._doc, fw, 0)) throw new Error("pdf-editor: the document could not be saved");
        } finally { M().removeFunction(fn); free(fw); }
        let n = 0; chunks.forEach(function (c) { n += c.length; });
        const out = new Uint8Array(n); let off = 0;
        chunks.forEach(function (c) { out.set(c, off); off += c.length; });
        return out;
    }
    close() {
        this._closePages();
        if (this._doc) P.FPDF_CloseDocument(this._doc);
        this._buffers.forEach(free); this._buffers = []; this._doc = 0;
    }
}

const BarePdfEditor = {
    APP, A4, SUBSTITUTE, WATERMARK_POSITIONS, setup, ready, open, create, addFontBytes, pdfFamilies, pdfTextFontData, fontFor, textFontData, PdfDocument,
    listNamedColors, namedColorTexts, findNamedColor
};
export default BarePdfEditor;
export { APP, A4, SUBSTITUTE, WATERMARK_POSITIONS, setup, ready, open, create, addFontBytes, pdfFamilies, pdfTextFontData, fontFor, textFontData, PdfDocument, listNamedColors, namedColorTexts, findNamedColor };
