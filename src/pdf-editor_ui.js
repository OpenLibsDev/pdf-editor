/*!
 * pdf-editor_ui — the PDF-Editor PAGE: binds the markup of pdf-editor.html to
 * pdf-editor.js (open / new / download, page view and zoom, editing a
 * paragraph right on the page, new text, drawing, text highlight, redaction,
 * images, page thumbnails and page operations, undo/redo, journal, interface
 * language).
 *
 *   init({ lang, mount }) -> Promise<App-Kit app>      mount: where the app goes when the page does not hold it yet: texts, intro, help, journal, autosave (the PDF itself) and shortcuts come
 *   from App-Kit; the undo / redo of the PDF is this page's own (features.undo: "own").
 *
 * Fonts and styles of text come from the site's text + font block
 * (src/shared/text-font.js) fed with the embeddable font-forge families;
 * colors are the site's color picker (ImageMagick names via image-forge.js).
 *
 * License: MIT.
 */
import { createApp } from "@openlibsdev/app-kit";
import { block as tplBlock } from "@openlibsdev/app-kit/shared/tpl.js";   // the template's blocks
import { autoEnhance } from "@openlibsdev/app-kit/shared/color-picker.js";
import { mountTextFont } from "@openlibsdev/app-kit/shared/text-font.js";
import PdfEditor, { APP } from "./pdf-editor.js";
import { openImageFile, saveFile } from "@openlibsdev/image-forge";

const $ = (id) => document.getElementById(id);
const ZOOMS = [0.5, 0.75, 1, 1.25, 1.5, 2, 2.5, 3];
const BASE_SCALE = 1.5;          // zoom 100% = 1.5 px per point (108 dpi)
const MAX_HISTORY = 30;

let doc = null, pageIndex = 0, zoomIdx = 2, tool = "select", fileName = "";
let history = [], historyIndex = -1, rev = 0, busy = false;
let app = null, block = null;   // App-Kit: texts, intro, help, journal, autosave, shortcuts (the undo is this page's own)
let view = null;                 // { width, height } of the rendered page (canvas pixels)
let editing = null;              // { para, x, yTop, isNew, original }
let drag = null, pendingImage = null;
let reader = null;               // "Read aloud" of the pages (App-Kit: shared/read-aloud.js)

function injectOwnCss() {
    if (document.querySelector('link[href$="pdf-editor.css"]')) return;
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = new URL("./pdf-editor.css", import.meta.url).href;
    document.head.appendChild(link);
}
function t(key, params) { return app ? app.t(key, params) : key; }
function errText(e) { return e && e.message ? e.message.replace(/^pdf-editor: /, "") : String(e); }

/* ----- journal and status ----- */
/* the journal window is shared by every module: src/app-kit/app-kit.js (createJournal) (filter, copy, clear, 29 languages) */
function log(type, msg) { if (app) app.log(type, msg); }
function status(msg, isError) { const s = $("peStatus"); s.textContent = msg || ""; s.classList.toggle("text-danger", !!isError); s.classList.toggle("text-secondary", !isError); }
function fail(what, e) { console.error(what, e); log("error", t("logError", { what: what, msg: errText(e) })); }

/* ----- view ----- */
function scale() { return BASE_SCALE * ZOOMS[zoomIdx]; }
function updateControls() {
    const has = !!doc, n = has ? doc.pageCount : 0;
    $("stage").classList.toggle("d-none", !has);
    $("emptyHint").classList.toggle("d-none", has);
    $("fileName").textContent = has ? (fileName || "document.pdf") : t("noFile");
    $("pageInfo").textContent = has ? t("pageOf", { n: pageIndex + 1, total: n }) : "–";
    $("prevBtn").disabled = !has || pageIndex <= 0;
    $("nextBtn").disabled = !has || pageIndex >= n - 1;
    $("zoomOutBtn").disabled = !has || zoomIdx <= 0;
    $("zoomInBtn").disabled = !has || zoomIdx >= ZOOMS.length - 1;
    $("zoomVal").textContent = Math.round(ZOOMS[zoomIdx] * 100) + "%";
    ["pgRotate", "pgBlank", "pgDuplicate", "pgMerge", "downloadPdfBtn", "downloadPngBtn"].forEach(function (id) { $(id).disabled = !has; });
    $("pgLeft").disabled = !has || pageIndex <= 0;
    $("pgRight").disabled = !has || pageIndex >= n - 1;
    $("pgDelete").disabled = !has || n <= 1;
    $("readBtn").disabled = !has;
    $("wmApply").disabled = !has || !wmImage;
    $("undoBtn").disabled = historyIndex <= 0;
    $("redoBtn").disabled = historyIndex >= history.length - 1;
}
function renderPage() {
    updateControls();
    if (!doc) return;
    const img = doc.render(pageIndex, scale()), c = $("pageCanvas"), o = $("overlayCanvas");
    c.width = img.width; c.height = img.height;
    c.getContext("2d").putImageData(new ImageData(img.data, img.width, img.height), 0, 0);
    o.width = img.width; o.height = img.height;
    view = { width: img.width, height: img.height };
    drawGuides();
    markThumb();
}
/* Thin outlines of the paragraphs, so it is clear what can be edited. */
function drawGuides() {
    const o = $("overlayCanvas"), ctx = o.getContext("2d");
    ctx.clearRect(0, 0, o.width, o.height);
    if (!doc || (tool !== "select" && tool !== "text")) return;
    ctx.save(); ctx.strokeStyle = "rgba(13,110,253,.45)"; ctx.setLineDash([4, 3]); ctx.lineWidth = 1;
    doc.paragraphs(pageIndex).forEach(function (p) {
        const r = doc.rectToView(pageIndex, view, p.bounds);
        ctx.strokeRect(r.left - 2.5, r.top - 2.5, r.width + 5, r.height + 5);
    });
    ctx.restore();
}
function renderRail() {
    const rail = $("rail"); rail.innerHTML = "";
    if (!doc) return;
    const thumb = tplBlock(document.querySelector("[data-ol-app]"), "thumb").firstElementChild;   // the template's "thumb" block
    for (let i = 0; i < doc.pageCount; i++) {
        const node = thumb.cloneNode(true);
        try {
            const img = doc.render(i, 0.18), c = document.createElement("canvas");
            c.width = img.width; c.height = img.height;
            c.getContext("2d").putImageData(new ImageData(img.data, img.width, img.height), 0, 0);
            node.querySelector("img").src = c.toDataURL("image/png");
        } catch (e) { fail("thumbnail " + (i + 1), e); }
        node.querySelector("span").textContent = i + 1;
        node.dataset.page = i;
        node.addEventListener("click", function () { goTo(+this.dataset.page); });
        rail.appendChild(node);
    }
    markThumb();
}
function markThumb() { $("rail").querySelectorAll(".pe-thumb").forEach(function (b) { b.classList.toggle("active", +b.dataset.page === pageIndex); }); }
function goTo(i) {
    closeEditor(false); pageIndex = Math.max(0, Math.min(i, doc.pageCount - 1)); renderPage();
    // while it reads: on from this page (no text from here to the end: the reading stops)
    if (reader && reader.reading() && !reader.seek(function (b) { return b.page >= pageIndex; })) reader.stop();
}

/* ----- read aloud: the text of the pages from the open one to the end, in the language it is written in; the
   paragraph being read is marked on the page (one mark, moved over it) and the page turns when the next one begins ----- */
function stopReading() { if (reader && reader.reading()) reader.stop(); }
function readBlocks() {
    const out = [];
    if (!doc) return out;
    for (let p = 0; p < doc.pageCount; p++) {
        let paras = [];
        try { paras = doc.paragraphs(p); } catch (e) { fail("text " + (p + 1), e); }
        paras.forEach(function (para, k) { if (para.text && para.text.trim()) out.push({ text: para.text, page: p, index: k, el: $("readMark") }); });
    }
    if (!out.length) status(t("readNoText"), true);    // scanned pages: pictures of text
    return out;
}
function markRead(b) {
    const m = $("readMark");
    if (b.page !== pageIndex) { pageIndex = b.page; renderPage(); }
    const para = doc && view ? doc.paragraphs(pageIndex)[b.index] : null;
    if (!para) { m.classList.add("d-none"); return; }
    const r = doc.rectToView(pageIndex, view, para.bounds), pad = 3;
    const pc = function (v, of) { return (100 * v / of).toFixed(3) + "%"; };
    m.style.left = pc(r.left - pad, view.width); m.style.top = pc(r.top - pad, view.height);
    m.style.width = pc(r.width + 2 * pad, view.width); m.style.height = pc(r.height + 2 * pad, view.height);
    m.classList.remove("d-none");
}

/* ----- history (each step is the saved document) ----- */
function changed() { rev++; stopReading(); if (app) app.touch(); }
function snapshot() {
    const bytes = doc.save();
    history = history.slice(0, historyIndex + 1); history.push(bytes);
    if (history.length > MAX_HISTORY) history.shift();
    historyIndex = history.length - 1;
}
async function loadBytes(bytes, name, record) {
    stopReading();                                   // another document, or another step of this one
    if (doc) { doc.close(); doc = null; }
    doc = await PdfEditor.open(bytes);
    if (name != null) fileName = name;
    if (pageIndex >= doc.pageCount) pageIndex = doc.pageCount - 1;
    if (record) { history = []; historyIndex = -1; snapshot(); }
    renderPage(); renderRail();
}
async function stepHistory(d) {
    if (busy) return;
    const target = historyIndex + d;
    if (target < 0 || target >= history.length) { log("hint", t(d < 0 ? "logNothingUndo" : "logNothingRedo")); return; }
    closeEditor(false);
    busy = true;
    try { historyIndex = target; await loadBytes(history[target], null, false); log("action", t(d < 0 ? "logUndo" : "logRedo")); changed(); }
    catch (e) { fail("history", e); }
    finally { busy = false; updateControls(); }
}
/* One change of the document: runs fn, records the new state, redraws. */
async function apply(what, fn, okMsg) {
    if (!doc) return;
    if (busy) { log("hint", t("logBusy")); return; }
    busy = true;
    try {
        const r = await fn();
        snapshot(); renderPage(); renderRail();
        const msg = typeof okMsg === "function" ? okMsg(r) : okMsg;
        if (msg) log("action", msg);
        changed();
    } catch (e) { fail(what, e); try { renderPage(); } catch (_) {} }
    finally { busy = false; updateControls(); }
}

/* ----- coordinates ----- */
function canvasPoint(e) {
    const c = $("pageCanvas"), r = c.getBoundingClientRect();
    return { px: (e.clientX - r.left) * c.width / r.width, py: (e.clientY - r.top) * c.height / r.height, cssScale: r.width / c.width };
}
function pagePoint(e) { const cp = canvasPoint(e); const p = doc.toPage(pageIndex, view, cp.px, cp.py); return { x: p.x, y: p.y, px: cp.px, py: cp.py }; }
function rectFromDrag(a, b) { return { x0: Math.min(a.x, b.x), y0: Math.min(a.y, b.y), x1: Math.max(a.x, b.x), y1: Math.max(a.y, b.y) }; }

/* ----- text style from the block ----- */
function blockStyle() {
    const st = block ? block.getState() : {};
    return { family: st.family, bold: !!st.bold, italic: !!st.italic, underline: !!st.underline, size: +st.size || 12, color: $("textColor").value };
}

/* ----- editing a paragraph right on the page ----- */
function openEditor(para, x, yTop) {
    stopReading();
    const box = $("editBox"), c = $("pageCanvas"), cssScale = c.getBoundingClientRect().width / c.width;
    let r;
    // the block shows the paragraph's own look while it is edited; the settings for new text come back afterwards
    const saved = { state: block ? block.getState() : null, color: $("textColor").value };
    if (para) {
        r = doc.rectToView(pageIndex, view, para.bounds);
        const info = para.fontInfo || {};
        if (block) block.setState({ size: Math.round(para.size * 2) / 2, bold: !!info.bold, italic: !!info.italic });
        $("textColor").value = para.color;
        editing = { para: para, isNew: false, saved: saved, original: { size: Math.round(para.size * 2) / 2, color: para.color } };
    } else {
        const st = blockStyle(), p = doc.toView(pageIndex, view, x, yTop);
        r = { left: p.x, top: p.y, width: Math.max(120, view.width * 0.4), height: st.size * scale() * 1.3 };
        editing = { para: null, isNew: true, x: x, yTop: yTop };
    }
    const fontPx = Math.max(10, (para ? para.size : blockStyle().size) * scale() * cssScale);
    box.style.left = (r.left * cssScale - 3) + "px";
    box.style.top = (r.top * cssScale - 3) + "px";
    box.style.width = Math.min(c.getBoundingClientRect().width - r.left * cssScale + 3, Math.max(60, r.width * cssScale + 12)) + "px";
    box.style.fontSize = fontPx + "px";
    box.classList.toggle("pe-new", !para);
    box.value = para ? para.text : "";
    box.classList.remove("d-none");
    autosize();
    // focus right away, inside the tap: a phone opens its keyboard only for a focus made by the user's own gesture
    box.focus({ preventScroll: true });
    box.setSelectionRange(box.value.length, box.value.length);
}
function autosize() { const b = $("editBox"); b.style.height = "auto"; b.style.height = (b.scrollHeight + 4) + "px"; }
async function closeEditor(commit) {
    const box = $("editBox");
    if (!editing) return;
    const ed = editing; editing = null;
    box.classList.add("d-none");
    const text = box.value;
    const st = blockStyle();
    if (ed.saved && block) { block.setState({ size: ed.saved.state.size, bold: ed.saved.state.bold, italic: ed.saved.state.italic, underline: ed.saved.state.underline }); $("textColor").value = ed.saved.color; }
    if (!commit) return;
    if (ed.isNew) {
        if (!text.trim()) return;
        await apply(t("tool.text"), function () { return doc.addText(pageIndex, ed.x, ed.yTop, text, blockStyle()); }, t("logAdded"));
        return;
    }
    const changedStyle = st.size !== ed.original.size || st.color.toLowerCase() !== ed.original.color.toLowerCase() || st.underline;
    if (text === ed.para.text && !changedStyle) return;
    const style = $("keepLook").checked
        ? { size: st.size !== ed.original.size ? st.size : undefined, color: st.color.toLowerCase() !== ed.original.color.toLowerCase() ? st.color : undefined, underline: st.underline }
        : st;
    await apply(t("tool.select"), function () { return doc.editParagraph(pageIndex, ed.para, text, style); }, function (r) {
        return t("logEdited", { lines: r.lines }) + " — " + t(r.keptFont ? "logKept" : "logSubst") + (r.moved ? "; " + t("logMoved", { n: r.moved }) : "");
    });
}

/* ----- pointer tools ----- */
function onClick(e) {
    if (!doc || busy || (tool !== "select" && tool !== "text")) return;
    if (editing) { closeEditor(true); return; }
    const p = pagePoint(e), para = doc.paragraphAt(pageIndex, p.x, p.y);
    if (para) openEditor(para);
    else if (tool === "text") openEditor(null, p.x, p.y);
    else status(t("logNoText"));
}
function onDown(e) {
    if (!doc || busy || ["draw", "highlight", "redact", "image"].indexOf(tool) < 0) return;
    if (tool === "image" && !pendingImage) { $("imageFile").click(); return; }
    e.preventDefault();
    $("overlayCanvas").setPointerCapture(e.pointerId);
    drag = { start: pagePoint(e), points: [], last: null };
    drag.points.push([drag.start.x, drag.start.y]);
}
function onMove(e) {
    if (!drag) return;
    const p = pagePoint(e), o = $("overlayCanvas"), ctx = o.getContext("2d");
    drag.last = p;
    ctx.clearRect(0, 0, o.width, o.height);
    if (tool === "draw") {
        drag.points.push([p.x, p.y]);
        ctx.strokeStyle = $("annotColor").value; ctx.lineWidth = +$("inkWidth").value * scale(); ctx.lineCap = ctx.lineJoin = "round";
        ctx.beginPath();
        drag.points.forEach(function (q, k) { const v = doc.toView(pageIndex, view, q[0], q[1]); if (k) ctx.lineTo(v.x, v.y); else ctx.moveTo(v.x, v.y); });
        ctx.stroke();
    } else {
        const x = Math.min(drag.start.px, p.px), y = Math.min(drag.start.py, p.py), w = Math.abs(p.px - drag.start.px), h = Math.abs(p.py - drag.start.py);
        ctx.fillStyle = tool === "redact" ? "rgba(0,0,0,.35)" : (tool === "image" ? "rgba(13,110,253,.2)" : $("annotColor").value);
        ctx.globalAlpha = tool === "highlight" ? 0.35 : 1;
        ctx.fillRect(x, y, w, h); ctx.globalAlpha = 1;
        ctx.strokeStyle = "rgba(0,0,0,.5)"; ctx.setLineDash([4, 3]); ctx.strokeRect(x, y, w, h);
    }
}
async function onUp() {
    if (!drag) return;
    const d = drag; drag = null;
    const end = d.last || d.start;
    const r = rectFromDrag(d.start, end);
    if (tool === "draw") {
        if (d.points.length < 2) { drawGuides(); return; }
        await apply(t("tool.draw"), function () { doc.addInk(pageIndex, [d.points], $("annotColor").value, +$("inkWidth").value); }, t("logInk"));
    } else if (r.x1 - r.x0 < 2 || r.y1 - r.y0 < 2) { drawGuides(); return; }
    else if (tool === "highlight") {
        await apply(t("tool.highlight"), function () { return doc.highlight(pageIndex, r, $("annotColor").value); }, function (n) { return n ? t("logHighlight", { n: n }) : t("logBox"); });
    } else if (tool === "redact") {
        await apply(t("tool.redact"), function () { return doc.redact(pageIndex, r, $("redactBox").checked); }, t("logRedacted"));
    } else if (tool === "image" && pendingImage) {
        const img = pendingImage; pendingImage = null;
        // keep the picture's proportions inside the dragged rectangle
        const k = Math.min((r.x1 - r.x0) / img.width, (r.y1 - r.y0) / img.height), w = img.width * k, h = img.height * k;
        await apply(t("tool.image"), function () { doc.insertImage(pageIndex, img, { x0: r.x0, y0: r.y1 - h, x1: r.x0 + w, y1: r.y1 }); }, t("logImage"));
    }
}
async function loadImageFile(file) {
    const url = await openImageFile(file);   // any image format, through ImageMagick (ImageForge.openImageFile)
    return new Promise(function (res, rej) {
        const im = new Image();
        im.onload = function () {
            const max = 2000, k = Math.min(1, max / Math.max(im.naturalWidth, im.naturalHeight));
            const c = document.createElement("canvas"); c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k);
            const ctx = c.getContext("2d"); ctx.drawImage(im, 0, 0, c.width, c.height);
            res({ width: c.width, height: c.height, data: ctx.getImageData(0, 0, c.width, c.height).data });
        };
        im.onerror = function () { rej(new Error("the picture could not be read")); };
        im.src = url;
    });
}
/* ----- watermark: a picture on every page (or this one), over or under the content ----- */
let wmImage = null;     // { width, height, data } of the chosen picture
let wmPosIn = false;   // the list filled once: before that, the select holds the template's pattern
function fillWatermarkPositions() {   // the template's list {positions}
    if (!app) return;   // App-Kit's first texts come before the app object: the list waits for the next call
    const sel = $("wmPos"), v = (wmPosIn && sel.value) || "center";
    wmPosIn = true;
    app.refill(sel, { positions: PdfEditor.WATERMARK_POSITIONS.map(function (p) { return { value: p, text: t("wmpos." + p) }; }) });
    sel.value = v;
}
function syncWatermark() {
    $("wmSizeOut").textContent = $("wmSize").value + "%";
    $("wmOpacityOut").textContent = Math.round($("wmOpacity").value * 100) + "%";
    $("wmSizeWrap").classList.toggle("d-none", $("wmPos").value === "fill");
    $("wmApply").disabled = !doc || !wmImage;
}
async function pickWatermark(file) {
    try {
        wmImage = await loadImageFile(file);
        const c = document.createElement("canvas"); c.width = wmImage.width; c.height = wmImage.height;
        c.getContext("2d").putImageData(new ImageData(new Uint8ClampedArray(wmImage.data), wmImage.width, wmImage.height), 0, 0);
        $("wmThumb").src = c.toDataURL("image/png"); $("wmThumb").classList.remove("d-none");
        log("action", t("logWmPicked", { name: file.name }));
    } catch (e) { wmImage = null; fail(t("cardWatermark"), e); }
    syncWatermark();
}
function applyWatermark() {
    if (!wmImage) return;
    const all = $("wmAll").checked, opts = { position: $("wmPos").value, size: +$("wmSize").value, opacity: +$("wmOpacity").value, behind: $("wmBehind").checked, pages: all ? null : [pageIndex] };
    apply(t("cardWatermark"), function () { return doc.watermark(wmImage, opts); }, function (n) { return t("logWatermark", { n: n }); });
}

function setTool(v) {
    closeEditor(true);
    tool = v; pendingImage = tool === "image" ? pendingImage : null;
    $("toolHint").textContent = t("hint." + tool);
    $("overlayCanvas").style.cursor = tool === "select" ? "text" : (tool === "text" ? "copy" : "crosshair");
    drawGuides();
}

/* ----- files ----- */
async function openFile(file) {
    if (!file) return;
    closeEditor(false); log("hint", t("logEngine"));
    try {
        await loadBytes(new Uint8Array(await file.arrayBuffer()), file.name, true);
        pageIndex = 0; renderPage();
        $("exportName").value = file.name.replace(/\.pdf$/i, "") + "-edited.pdf";
        log("action", t("logOpened", { name: file.name, n: doc.pageCount })); changed();
    } catch (e) { fail(t("importTitle"), e); }
}
async function newDocument() {
    closeEditor(false);
    try {
        if (doc) doc.close();
        doc = await PdfEditor.create(); fileName = "new.pdf"; pageIndex = 0;
        history = []; historyIndex = -1; snapshot(); renderPage(); renderRail();
        $("exportName").value = "new.pdf";
        log("action", t("logNew")); changed();
    } catch (e) { fail(t("btnNew"), e); }
}
function getWork() {
    if (!doc || historyIndex < 0) return null;
    return { name: fileName, page: pageIndex, rev: rev, pdf: new Blob([history[historyIndex]], { type: "application/pdf" }) };
}
async function restoreWork(saved) {
    if (!saved || !saved.pdf) return;
    try {
        const bytes = new Uint8Array(await saved.pdf.arrayBuffer());
        pageIndex = saved.page || 0;
        await loadBytes(bytes, saved.name || "document.pdf", true);
        log("action", t("logOpened", { name: fileName, n: doc.pageCount })); changed();
    } catch (e) { fail(t("restoreWork"), e); }
}

/* ----- texts the page sets itself ----- */
function ownTexts() {
    document.querySelectorAll("[data-i18n-title]").forEach(function (el) { if (el.textContent.trim()) el.removeAttribute("aria-label"); else el.setAttribute("aria-label", el.title); });   // a name only for an icon button: visible text names the rest
    $("toolHint").textContent = t("hint." + tool);
    fillWatermarkPositions(); syncWatermark();
    updateControls();
}

/* ----- wiring ----- */
function wire() {
    const ov = $("overlayCanvas");
    ov.addEventListener("click", onClick);
    ov.addEventListener("pointerdown", onDown);
    ov.addEventListener("pointermove", onMove);
    ov.addEventListener("pointerup", onUp);
    ov.addEventListener("pointercancel", function () { drag = null; drawGuides(); });
    const box = $("editBox");
    box.addEventListener("input", autosize);
    box.addEventListener("keydown", function (e) {
        if (e.key === "Escape") { e.preventDefault(); closeEditor(false); }
        else if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); closeEditor(true); }
    });
    box.addEventListener("blur", function () {
        // a click into the text + font block or a color field must not end the editing
        setTimeout(function () {
            const a = document.activeElement;
            if (editing && !(a && (a.closest("#pdfTextFont") || a.closest("#textExtra") || a.closest(".pcr-app")))) closeEditor(true);
        }, 150);
    });
    document.querySelectorAll('input[name="tool"]').forEach(function (r) { r.addEventListener("change", function () { if (this.checked) setTool(this.value); }); });
    $("imageFile").addEventListener("change", async function () {
        const f = this.files && this.files[0]; this.value = "";
        if (!f) return;
        try { pendingImage = await loadImageFile(f); $("tool-image").checked = true; setTool("image"); log("hint", t("logImageReady")); }
        catch (e) { fail(t("tool.image"), e); }
    });
    $("tool-image").addEventListener("click", function () { if (!pendingImage) $("imageFile").click(); });
    $("inkWidth").addEventListener("input", function () { $("inkWidthOut").textContent = this.value; });
    $("prevBtn").addEventListener("click", function () { goTo(pageIndex - 1); });
    $("nextBtn").addEventListener("click", function () { goTo(pageIndex + 1); });
    $("zoomInBtn").addEventListener("click", function () { closeEditor(true); zoomIdx = Math.min(ZOOMS.length - 1, zoomIdx + 1); renderPage(); });
    $("zoomOutBtn").addEventListener("click", function () { closeEditor(true); zoomIdx = Math.max(0, zoomIdx - 1); renderPage(); });
    $("pgRotate").addEventListener("click", function () { const n = pageIndex + 1; apply(t("pg.rotate"), function () { doc.rotatePage(pageIndex, 1); }, t("logRotated", { n: n })); });
    $("pgLeft").addEventListener("click", function () { const f = pageIndex; apply(t("pg.left"), function () { doc.movePage(f, f - 1); pageIndex = f - 1; }, t("logPageMoved", { from: f + 1, to: f })); });
    $("pgRight").addEventListener("click", function () { const f = pageIndex; apply(t("pg.right"), function () { doc.movePage(f, f + 1); pageIndex = f + 1; }, t("logPageMoved", { from: f + 1, to: f + 2 })); });
    $("pgBlank").addEventListener("click", function () { const n = pageIndex + 1, s = doc.pageSize(pageIndex); apply(t("pg.blank"), function () { doc.insertBlankPage(n, s.rotation % 180 ? s.height : s.width, s.rotation % 180 ? s.width : s.height); pageIndex = n; }, t("logBlank", { n: n })); });
    $("pgDuplicate").addEventListener("click", function () { const n = pageIndex + 1; apply(t("pg.duplicate"), async function () { await doc.duplicatePage(pageIndex); pageIndex = n; }, t("logDuplicated", { n: n })); });
    $("pgMerge").addEventListener("click", function () { $("mergeFile").click(); });
    $("wmPick").addEventListener("click", function () { $("wmFile").click(); });
    $("wmFile").addEventListener("change", function () { const f = this.files[0]; this.value = ""; if (f) pickWatermark(f); });
    ["wmPos", "wmSize", "wmOpacity"].forEach(function (id) { $(id).addEventListener("input", syncWatermark); });
    $("wmApply").addEventListener("click", applyWatermark);
    $("mergeFile").addEventListener("change", function () {
        const f = this.files && this.files[0]; this.value = ""; if (!f) return;
        const before = doc.pageCount;
        apply(t("pg.merge"), async function () { await doc.merge(new Uint8Array(await f.arrayBuffer())); }, function () { return t("logMerged", { name: f.name, n: doc.pageCount - before }); });
    });
    $("pgDelete").addEventListener("click", function () {
        if (doc.pageCount <= 1) { log("hint", t("logLastPage")); return; }
        const n = pageIndex + 1;
        apply(t("pg.delete"), function () { doc.deletePage(pageIndex); pageIndex = Math.min(pageIndex, doc.pageCount - 1); }, t("logDeleted", { n: n }));
    });
    $("undoBtn").addEventListener("click", function () { stepHistory(-1); });
    $("redoBtn").addEventListener("click", function () { stepHistory(1); });
    $("importSaveBtn").addEventListener("click", function () { openFile($("importPdf").files[0]); });
    $("newBtn").addEventListener("click", newDocument);
    $("downloadPdfBtn").addEventListener("click", function () {
        if (!doc) return;
        let name = ($("exportName").value || "edited.pdf").trim(); if (!/\.pdf$/i.test(name)) name += ".pdf";
        try { saveFile(history[historyIndex] || doc.save(), name, "application/pdf"); log("action", t("logSaved", { name: name })); } catch (e) { fail(t("btnDownloadPdf"), e); }
    });
    $("downloadPngBtn").addEventListener("click", function () {
        if (!doc) return;
        const name = ($("exportName").value || "page").replace(/\.pdf$/i, "") + "-p" + (pageIndex + 1) + ".png";
        // the page drawn for the file at 144 dpi at least (2 px per point), more when zoomed in: not the zoom on screen
        try {
            const img = doc.render(pageIndex, Math.max(scale(), 2)), c = document.createElement("canvas");
            c.width = img.width; c.height = img.height;
            c.getContext("2d").putImageData(new ImageData(img.data, img.width, img.height), 0, 0);
            c.toBlob(function (b) {
                if (!b) { fail(t("btnDownloadPng"), new Error("the page could not be drawn")); return; }
                saveFile(b, name, "image/png"); log("action", t("logSaved", { name: name }));
            }, "image/png");
        } catch (e) { fail(t("btnDownloadPng"), e); }
    });
    // this page's own keys: undo / redo of the PDF itself, pages (Ctrl+S, Ctrl+J… come from App-Kit)
    document.addEventListener("keydown", function (e) {
        const tag = (e.target && e.target.tagName) || "";
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || (e.target && e.target.isContentEditable)) return;
        if (document.querySelector(".modal.show")) return;
        const ctrl = e.ctrlKey || e.metaKey;
        if (ctrl && e.code === "KeyZ" && !e.shiftKey) { e.preventDefault(); stepHistory(-1); }
        else if (ctrl && (e.code === "KeyY" || (e.code === "KeyZ" && e.shiftKey))) { e.preventDefault(); stepHistory(1); }
        else if (doc && e.key === "PageDown") goTo(pageIndex + 1);
        else if (doc && e.key === "PageUp") goTo(pageIndex - 1);
    });
    // a phone keyboard opening changes only the window height: the editing goes on; a new width (turning the phone) ends it
    // "Read aloud" (a browser that cannot speak keeps the button hidden)
    if (app.canRead && app.canRead()) {
        $("readBtn").classList.remove("d-none");
        reader = app.readAloud($("readBtn"), {
            lang: function () { return "auto"; },
            blocks: readBlocks,
            from: function () { return function (b) { return b.page >= pageIndex; }; },
            onBlock: markRead,
            onEnd: function () { $("readMark").classList.add("d-none"); },
            message: function (s) { if (s) status(s, true); }
        });
    }
    let lastWidth = window.innerWidth;
    window.addEventListener("resize", function () {
        if (window.innerWidth === lastWidth) return;
        lastWidth = window.innerWidth;
        if (editing) closeEditor(true);
    });
}
async function mountBlock() {
    block = await mountTextFont($("pdfTextFont"), {
        data: PdfEditor.pdfTextFontData,
        value: { family: PdfEditor.pdfTextFontData.defaults.family, size: 12 },
        size: { min: 4, max: 144, step: 0.5, unit: "pt" },
        hide: ["text", "letterSpacing", "lineHeight"],
        extra: $("textExtra"),
        onUpload: function (file, name) { log("action", t("logFontUploaded", { name: name })); }
    });
}

let started = null;
function init(options) {
    if (started) return started;
    const o = options || {};
    started = (async function () {
        injectOwnCss();
        app = await createApp({
            slug: "pdf-editor", name: APP.name, version: APP.version, base: new URL("./", import.meta.url), lang: o.lang || "en",
            template: o.template || new URL("./pdf-editor_tpl.html", import.meta.url), mount: o.mount,
            features: { undo: "own", project: false },        // the undo steps are whole PDF files; Import opens a PDF
            work: { get: getWork, restore: restoreWork },     // the autosave keeps the PDF itself
            onText: ownTexts
        });
        wire();
        autoEnhance({ colors: PdfEditor.listNamedColors, texts: PdfEditor.namedColorTexts });
        await mountBlock();
        setTool("select");
        PdfEditor.ready().catch(function (e) { fail(t("logEngine"), e); });   // start loading the engine in the background
        return app;
    })();
    return started;
}

const PdfEditorUI = Object.assign({ init: init }, PdfEditor);
export default PdfEditorUI;
export { init };
export * from "./pdf-editor.js";
