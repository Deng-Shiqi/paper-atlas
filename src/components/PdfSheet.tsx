import { useEffect, useRef, useState } from "react";
import { getDocument, GlobalWorkerOptions, TextLayer, type PDFDocumentProxy, type RenderTask } from "pdfjs-dist";
import { pdfGestures } from "./pdfGestures";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";

GlobalWorkerOptions.workerSrc=workerUrl;

export default function PdfSheet({url,page,label="原版 PDF"}:{url:string;page:number;label?:string}) {
  const [doc,setDoc]=useState<PDFDocumentProxy>();
  const [error,setError]=useState("");
  const host=useRef<HTMLDivElement>(null);
  const [width,setWidth]=useState(0),[scale,setScale]=useState(1),[quality,setQuality]=useState(1);
  const controls=useRef<ReturnType<typeof pdfGestures>|null>(null);
  useEffect(()=>{
    if(!host.current)return;
    controls.current=pdfGestures(host.current,setScale);
    return ()=>controls.current?.destroy();
  },[]);
  useEffect(()=>{
    const timer=setTimeout(()=>setQuality(scale),180);
    return ()=>clearTimeout(timer);
  },[scale]);
  useEffect(()=>{host.current?.scrollTo(0,0);},[page]);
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
    setError("");
    async function draw(){
      const pdfPage=await doc!.getPage(page);
      if(!active)return;
      const scale=width/pdfPage.getViewport({scale:1}).width;
      const view=pdfPage.getViewport({scale});
      sheet.style.width=view.width+"px";sheet.style.height=view.height+"px";
      sheet.style.setProperty("--total-scale-factor",String(scale*pdfPage.userUnit));
      const canvas=document.createElement("canvas"),layer=document.createElement("div");
      canvas.setAttribute("aria-label",label+" 第 "+page+" 页");layer.className="pdf-text-layer";
      sheet.append(canvas,layer);
      el!.replaceChildren(sheet);
      const ratio=Math.min((window.devicePixelRatio||1)*quality,3,4000/Math.max(view.height,view.width));
      canvas.width=Math.ceil(view.width*ratio);canvas.height=Math.ceil(view.height*ratio);
      paint=pdfPage.render({canvas,viewport:view,transform:[ratio,0,0,ratio,0,0]});
      text=new TextLayer({container:layer,viewport:view,textContentSource:pdfPage.streamTextContent()});
      await Promise.all([paint.promise,text.render()]);
    }
    draw().catch(e=>{if(active)setError(String(e));});
    return ()=>{active=false;paint?.cancel();text?.cancel();};
  },[doc,page,width,quality,label]);
  return <><div className="gesture-tools"><small>双指缩放与移动 · {Math.round(scale*100)}%</small><button onClick={()=>controls.current?.reset()}>复位</button></div><div className="pdf-host" ref={host}/>{error&&<p role="alert">页面渲染失败。<a href={url+"#page="+page} target="_blank" rel="noreferrer">在浏览器中打开原版</a></p>}</>;
}
