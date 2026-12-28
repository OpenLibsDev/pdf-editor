<script>
  import PdfEditor from "@openlibsdev/pdf-editor";

  let { text = "Hello, PDF" } = $props();
  let canvas;
  let bytes = $state(null);

  // make an A4 page with the text (PDFium in WebAssembly), draw it and keep the file
  $effect(() => {
    const t = text, c = canvas;
    let live = true;
    (async () => {
      const doc = await PdfEditor.create();
      await doc.addText(0, 72, 770, t, { family: "DejaVu Sans", size: 28 });
      const img = doc.render(0, 0.8);   // { width, height, data: RGBA }
      const pdf = doc.save();           // Uint8Array
      doc.close();
      if (!live) return;
      c.width = img.width;
      c.height = img.height;
      c.getContext("2d").putImageData(new ImageData(new Uint8ClampedArray(img.data), img.width, img.height), 0, 0);
      bytes = pdf;
    })();
    return () => { live = false; };
  });

  function download() {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([bytes], { type: "application/pdf" }));
    a.download = "hello.pdf";
    a.click();
    URL.revokeObjectURL(a.href);
  }
</script>

<canvas bind:this={canvas} style="max-width: 100%; border: 1px solid #ccc"></canvas>
<button onclick={download} disabled={!bytes}>Download PDF</button>
