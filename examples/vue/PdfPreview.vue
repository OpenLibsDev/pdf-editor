<script setup>
import { onMounted, ref, watch } from "vue";
import PdfEditor from "@openlibsdev/pdf-editor";

const props = defineProps({ text: { type: String, default: "Hello, PDF" } });
const canvas = ref(null);
const bytes = ref(null);

// make an A4 page with the text (PDFium in WebAssembly), draw it and keep the file
async function make(text, onCleanup) {
  let live = true;
  onCleanup(() => { live = false; });
  const doc = await PdfEditor.create();
  await doc.addText(0, 72, 770, text, { family: "DejaVu Sans", size: 28 });
  const img = doc.render(0, 0.8);   // { width, height, data: RGBA }
  const pdf = doc.save();           // Uint8Array
  doc.close();
  if (!live) return;
  const c = canvas.value;
  c.width = img.width;
  c.height = img.height;
  c.getContext("2d").putImageData(new ImageData(new Uint8ClampedArray(img.data), img.width, img.height), 0, 0);
  bytes.value = pdf;
}
onMounted(() => watch(() => props.text, (t, _, onCleanup) => make(t, onCleanup), { immediate: true }));

function download() {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([bytes.value], { type: "application/pdf" }));
  a.download = "hello.pdf";
  a.click();
  URL.revokeObjectURL(a.href);
}
</script>

<template>
  <canvas ref="canvas" style="max-width: 100%; border: 1px solid #ccc" />
  <button :disabled="!bytes" @click="download">Download PDF</button>
</template>
