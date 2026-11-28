import { lazy, Suspense, useEffect, useState } from "react";
const PdfSheet=lazy(()=>import("./PdfSheet"));
interface Translation {url:string;available:number;total:number;preview:boolean}

export function HjfyPane({aid,page}:{aid:string;page:number}) {
  const [pdf,setPdf]=useState<Translation>();
  const [error,setError]=useState(""),[attempt,setAttempt]=useState(0),[offset,setOffset]=useState(0);
  useEffect(()=>{
    const controller=new AbortController();
    setError("");setPdf(undefined);
    fetch("/api/hjfy",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({arxiv:aid}),signal:controller.signal})
      .then(async r=>{const result=await r.json();if(!r.ok)throw Error(result.error||"无法打开译文");return result;})
      .then(setPdf).catch(e=>{if(!controller.signal.aborted)setError(e.message);});
    return ()=>controller.abort();
  },[aid,attempt]);
  if(error)return <p role="status">{error} <button onClick={()=>setAttempt(x=>x+1)}>重试</button></p>;
  if(!pdf)return <p role="status">正在加载幻觉翻译 PDF…</p>;
  const translated=page+offset;
  return <><div className="translation-controls"><label>译文页码 <select aria-label="校准译文页码" value={translated>=1&&translated<=pdf.total?translated:""} onChange={e=>setOffset(Number(e.target.value)-page)}>
    <option disabled value="">超出译本页数</option>{Array.from({length:pdf.total},(_,i)=><option key={i} value={i+1}>{i+1} / {pdf.total}</option>)}</select></label>
    {pdf.preview&&<small>公开预览 · 前 {pdf.available} 页</small>}{offset!==0&&<button onClick={()=>setOffset(0)}>恢复同页码</button>}</div>
    {translated>=1&&translated<=pdf.available?<Suspense fallback={<p>正在绘制译文…</p>}><PdfSheet url={pdf.url} page={translated} label="幻觉译文 PDF"/></Suspense>:
      <p>{pdf.preview&&translated>pdf.available?"本页超出幻觉翻译公开预览范围。可切换到「我的 API」，翻译本页或全文。":"当前页超出译本范围，请校准译文页码。"}</p>}</>;
}
