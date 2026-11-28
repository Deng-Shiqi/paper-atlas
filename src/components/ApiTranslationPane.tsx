import { useEffect, useRef, useState } from "react";
import { Latex } from "./Latex";

interface Props {
  paper:string;
  page:number;
  pages:string[];
  config:{base:string;model:string;key:string};
  configure:()=>void;
  capture:(el:HTMLElement,kind:string)=>void;
}

async function request<T>(data:object):Promise<T> {
  const res=await fetch("/api/page-translation",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(data)});
  if(!res.headers.get("content-type")?.includes("application/json"))throw Error("无法连接本机翻译服务。");
  const result=await res.json();
  if(!res.ok)throw Error(result.error||"翻译服务未返回结果。");
  return result;
}

export function ApiTranslationPane({paper,page,pages,config,configure,capture}:Props) {
  const [saved,setSaved]=useState<Record<number,string>>({});
  const [ready,setReady]=useState(false),[active,setActive]=useState(0),[status,setStatus]=useState("");
  const [retry,setRetry]=useState(0),[pausing,setPausing]=useState(false);
  const session=useRef(0),stop=useRef(false);
  useEffect(()=>{
    const id=++session.current;
    setReady(false);setStatus("");
    request<Record<number,string>>({paper,action:"list"}).then(rows=>{
      if(session.current===id){setSaved(rows);setReady(true);}
    }).catch(e=>{if(session.current===id)setStatus(String(e));});
    return ()=>{session.current++;stop.current=true;};
  },[paper,retry]);
  const readable=pages.flatMap((text,i)=>text.trim()?[i+1]:[]);
  const missing=readable.filter(n=>!saved[n]);
  async function run(numbers:number[]) {
    if(!config.base||!config.model){configure();return;}
    const id=session.current,provider={...config};
    stop.current=false;setPausing(false);setStatus("");
    let current=0;
    try {
      for(const n of numbers){
        if(session.current!==id||stop.current)break;
        current=n;setActive(n);
        const text=await request<string>({action:"translate",paper,page:n,...provider});
        if(session.current===id)setSaved(previous=>({...previous,[n]:text}));
      }
      if(session.current===id)setStatus(stop.current?"已暂停，已译页已保存。":"译文已保存到本地书架。");
    }catch(e){if(session.current===id)setStatus("第 "+current+" 页未完成。"+String(e));}
    finally{if(session.current===id){setActive(0);setPausing(false);}}
  }
  return <><h3>中文译文 · 第 {page} 页</h3>
    <div className="translation-controls"><span>已译 {readable.length-missing.length} / {readable.length} 页</span>
    {readable.length!==pages.length&&<small>{pages.length-readable.length} 页无文字层</small>}
    {active?<button disabled={pausing} onClick={()=>{stop.current=true;setPausing(true);}}>{pausing?"本页完成后暂停":"暂停翻译"}</button>:
    <button disabled={!ready||!missing.length} onClick={()=>run(missing)}>{missing.length===0&&ready?"全文已完成":missing.length<readable.length?"继续翻译全文":"翻译全文"}</button>}</div>
    {active>0&&<p role="status">正在翻译第 {active} 页…</p>}
    {status&&<p role="status">{status} {!ready&&<button onClick={()=>setRetry(n=>n+1)}>重试读取</button>}</p>}
    {saved[page]?<div onMouseUp={e=>capture(e.currentTarget,"译文摘录")} onKeyUp={e=>capture(e.currentTarget,"译文摘录")}><Latex src={saved[page]}/></div>:
      pages[page-1]?.trim()?<button disabled={!ready||!!active} onClick={()=>run([page])}>翻译本页</button>:<p>本页没有可提取的文字。</p>}
  </>;
}
