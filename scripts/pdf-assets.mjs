// Ship the exact PDF.js decoding assets used by the installed renderer.
import { cpSync, mkdirSync } from "node:fs";
const target = new URL("../public/pdfjs-assets/", import.meta.url);
mkdirSync(target, {recursive:true});
for (const folder of ["cmaps","standard_fonts","wasm","iccs"]) {
  cpSync(new URL("../node_modules/pdfjs-dist/"+folder, import.meta.url), new URL(folder,target), {recursive:true});
}
