import { useEffect, useRef, useState } from "react";
import { getDocument, GlobalWorkerOptions, TextLayer, type PDFDocumentProxy, type RenderTask } from "pdfjs-dist";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";

GlobalWorkerOptions.workerSrc=workerUrl;

export default function PdfSheet({url,page,zoom}:{url:string;page:number;zoom:number}) {
  const [doc,setDoc]=useState<PDFDocumentProxy>();
  const [error,setError]=useState("");
  const host=useRef<HTMLDivElement>(null);
  const [width,setWidth]=useState(0);
  useEffect(()=>{
    const assets=new URL("pdfjs-assets/",document.baseURI).href;
    const task=getDocument({url,cMapUrl:assets+"cmaps/",cMapPacked:true,
      standardFontDataUrl:assets+"standard_fonts/",wasmUrl:assets+"wasm/",iccUrl:assets+"iccs/"});
    let active=true;
    task.promise.then(pdf=>{if(active)setDoc(pdf);}).catch(e=>{if(active)setError(String(e));});
    return ()=>{active=false;void task.destroy();};
  },[url]);
  useEffect(()=>{
    const el=host.current;
    if(!el)return;
    const observer=new ResizeObserver(([entry])=>setWidth(Math.floor(entry.contentRect.width)));
    observer.observe(el);return ()=>observer.disconnect();
  },[]);
  useEffect(()=>{
    const el=host.current;
    if(!doc || !el || !width)return;
    let active=true, paint:RenderTask|undefined, text:TextLayer|undefined;
    const sheet=document.createElement("div");sheet.className="pdf-sheet";
    el.replaceChildren(sheet);setError("");
    async function draw(){
      const pdfPage=await doc!.getPage(page);
      if(!active)return;
      const scale=width*zoom/pdfPage.getViewport({scale:1}).width;
      const view=pdfPage.getViewport({scale});
      sheet.style.width=view.width+"px";sheet.style.height=view.height+"px";
      sheet.style.setProperty("--total-scale-factor",String(scale*pdfPage.userUnit));
      const canvas=document.createElement("canvas"),layer=document.createElement("div");
      canvas.setAttribute("aria-label","原版 PDF 第 "+page+" 页");layer.className="pdf-text-layer";
      sheet.append(canvas,layer);
      const ratio=Math.min(window.devicePixelRatio||1,2);
      canvas.width=Math.ceil(view.width*ratio);canvas.height=Math.ceil(view.height*ratio);
      paint=pdfPage.render({canvas,viewport:view,transform:[ratio,0,0,ratio,0,0]});
      text=new TextLayer({container:layer,viewport:view,textContentSource:pdfPage.streamTextContent()});
      await Promise.all([paint.promise,text.render()]);
    }
    draw().catch(e=>{if(active)setError(String(e));});
    return ()=>{active=false;paint?.cancel();text?.cancel();sheet.remove();};
  },[doc,page,width,zoom]);
  return <><div className="pdf-host" ref={host}/>{error&&<p role="alert">页面渲染失败。<a href={url+"#page="+page} target="_blank" rel="noreferrer">在浏览器中打开原版</a></p>}</>;
}
