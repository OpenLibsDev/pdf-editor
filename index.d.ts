// Type definitions for @openlibsdev/pdf-editor 1.1.0: the library (src/pdf-editor.js).
// Made from the library's own exports. Documentation: https://openlibs.dev/en/lib/pdf-editor/

/** What create() returns (await PdfEditor.open(bytes)). */
export interface PdfEditorInstance {
  /** Adds a freehand drawing. */
  addInk: (i?: any, strokes?: any, color?: any, width?: any) => any;
  /** Adds text at a point. */
  addText: (i?: any, x?: any, yTop?: any, text?: any, style?: any) => Promise<any>;
  /** Number of annotations (highlights, drawings) on a page. */
  annotationCount: (i?: any) => any;
  /** Frees the memory. */
  close: () => any;
  /** Deletes a page. */
  deletePage: (i?: any) => any;
  /** Inserts a copy of a page right after it. */
  duplicatePage: (i?: any) => Promise<any>;
  /** Replaces the text of a paragraph, keeping its place and line breaks. */
  editParagraph: (i?: any, para?: any, newText?: any, style?: any) => Promise<any>;
  /** Highlights a rectangle. */
  highlight: (i?: any, r?: any, color?: any) => any;
  /** Copies pages of another open document (all, or the given indexes) to a position. */
  importPages: (src?: any, at?: any, indexes?: any) => any;
  /** Inserts an empty page. */
  insertBlankPage: (at?: any, width?: any, height?: any) => any;
  /** Inserts a picture into a rectangle. */
  insertImage: (i?: any, img?: any, r?: any) => any;
  /** Adds the pages of another PDF. */
  merge: (bytes?: any, at?: any) => Promise<any>;
  /** Moves a page. */
  movePage: (from?: any, to?: any) => any;
  /** Number of pages. */
  pageCount: number;
  /** Page width and height in points. */
  pageSize: (i?: any) => any;
  /** Paragraph under a point of the page. */
  paragraphAt: (i?: any, x?: any, y?: any) => any;
  /** Paragraphs of text on a page with their position and font. */
  paragraphs: (i?: any) => any;
  /** Page-space rectangle {x0, y0, x1, y1} → rectangle on the rendered page {left, top, width, height}. */
  rectToView: (i?: any, view?: any, r?: any) => any;
  /** Paints over a rectangle and removes what was under it. */
  redact: (i?: any, r?: any, fill?: any) => any;
  /** Draws a page at a scale: {width, height, data}. */
  render: (i?: any, scale?: any) => any;
  /** Rotates a page by quarter turns. */
  rotatePage: (i?: any, quarterTurns?: any) => any;
  /** Returns the document as bytes. */
  save: () => any;
  /** Every text object of a page with its text, position, size and font. */
  textObjects: (i?: any) => any;
  /** Point on the rendered page → point in page space (points, y up). */
  toPage: (i?: any, view?: any, x?: any, y?: any) => any;
  /** Point in page space → point on the rendered page. */
  toView: (i?: any, view?: any, x?: any, y?: any) => any;
  /** Puts a picture ({width, height, data}) on pages as a watermark or a background: {pages, position, size (% of the page width), opacity, behind}; returns the number of pages. */
  watermark: (img?: any, o?: any) => any;
  /** Splits text into lines that fit a width, using the real glyph widths of the font. */
  wrap: (font?: any, size?: any, text?: any, maxWidth?: any) => any;
  [member: string]: any;
}

/** PDF editing on PDFium (WebAssembly): change text in place keeping the layout, add text, pictures, highlights and drawings, hide fragments, rotate, delete, reorder and merge pages. */
declare const PdfEditor: {
  /** A4 page size in points. */
  readonly A4: readonly any[];
  /** Name, version and release date of the library: {name, version, created}. */
  readonly APP: { readonly name: string; readonly version: string; readonly created?: string; readonly [key: string]: any };
  /** The class of an open document (what open and create return). */
  readonly PdfDocument: new (...args: any[]) => any;
  /** Fonts used instead of the document's own when they cannot be edited: sans, serif, mono → DejaVu. */
  readonly SUBSTITUTE: Record<string, any>;
  /** Positions of a watermark picture: center, topLeft, topRight, bottomLeft, bottomRight, fill (the whole page). */
  readonly WATERMARK_POSITIONS: readonly any[];
  /** Adds a font from bytes for new text. */
  readonly addFontBytes: (name?: any, bytes?: any) => any;
  /** Creates an empty document (A4 by default). */
  readonly create: (width?: any, height?: any) => Promise<any>;
  /** Finds a named color by its name in the given language ("dark blue" → #00008b). */
  readonly findNamedColor: (text?: any, lang?: any) => Promise<any>;
  /** Font for new text in a family and style, loaded and ready to embed in the PDF. */
  readonly fontFor: (family?: any, bold?: any, italic?: any) => Promise<any>;
  /** Lists the named colors with their names in the given language. */
  readonly listNamedColors: (lang?: any) => Promise<any>;
  /** Labels of the color field in the given language (the texts of the color picker), English for a missing language. */
  readonly namedColorTexts: (lang?: any) => Promise<any>;
  /** Opens a PDF from bytes and returns a document. */
  readonly open: (bytes?: any) => Promise<any>;
  /** Font families available for text. */
  readonly pdfFamilies: () => any;
  /** Data for the text and font block of the PDF editor (font-forge's, limited to fonts that can be embedded in a PDF). */
  readonly pdfTextFontData: Record<string, any>;
  /** Loads PDFium in advance. */
  readonly ready: () => any;
  /** Sets the addresses of the engine and fonts. */
  readonly setup: (o?: any) => any;
  /** Data for a text and font block: the font list, loading a font style, adding a font file, the block's labels in a language and the default values. */
  readonly textFontData: Record<string, any>;
};
export default PdfEditor;

export declare const A4: typeof PdfEditor["A4"];
export declare const APP: typeof PdfEditor["APP"];
export declare const PdfDocument: typeof PdfEditor["PdfDocument"];
export declare const SUBSTITUTE: typeof PdfEditor["SUBSTITUTE"];
export declare const WATERMARK_POSITIONS: typeof PdfEditor["WATERMARK_POSITIONS"];
export declare const addFontBytes: typeof PdfEditor["addFontBytes"];
export declare const create: typeof PdfEditor["create"];
export declare const findNamedColor: typeof PdfEditor["findNamedColor"];
export declare const fontFor: typeof PdfEditor["fontFor"];
export declare const listNamedColors: typeof PdfEditor["listNamedColors"];
export declare const namedColorTexts: typeof PdfEditor["namedColorTexts"];
export declare const open: typeof PdfEditor["open"];
export declare const pdfFamilies: typeof PdfEditor["pdfFamilies"];
export declare const pdfTextFontData: typeof PdfEditor["pdfTextFontData"];
export declare const ready: typeof PdfEditor["ready"];
export declare const setup: typeof PdfEditor["setup"];
export declare const textFontData: typeof PdfEditor["textFontData"];
