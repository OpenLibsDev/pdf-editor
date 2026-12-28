import { useEffect, useRef, useState } from "react";
import PdfEditor from "@openlibsdev/pdf-editor";

export default function PdfPreview({ text = "Hello, PDF" }) {
  const canvas = useRef(null);
  const [bytes, setBytes] = useState(null);

  // make an A4 page with the text (PDFium in WebAssembly), draw it and keep the file
  useEffect(() => {
    let live = true;
    (async () => {
      const doc = await PdfEditor.create();
      await doc.addText(0, 72, 770, text, { family: "DejaVu Sans", size: 28 });
      const img = doc.render(0, 0.8);   // { width, height, data: RGBA }
      const pdf = doc.save();           // Uint8Array
      doc.close();
      if (!live) return;
      const c = canvas.current;
      c.width = img.width;
      c.height = img.height;
      c.getContext("2d").putImageData(new ImageData(new Uint8ClampedArray(img.data), img.width, img.height), 0, 0);
      setBytes(pdf);
    })();
    return () => { live = false; };
  }, [text]);

  function download() {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([bytes], { type: "application/pdf" }));
    a.download = "hello.pdf";
    a.click();
    URL.revokeObjectURL(a.href);
  }

  return (
    <>
      <canvas ref={canvas} style={{ maxWidth: "100%", border: "1px solid #ccc" }} />
      <button onClick={download} disabled={!bytes}>Download PDF</button>
    </>
  );
}
