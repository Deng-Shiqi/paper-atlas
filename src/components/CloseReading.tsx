import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { lastPage, rememberPage } from "../lib/readingPosition";
import { evidence, passages, type Passage } from "../lib/passages";
import { usePaper } from "./context";
import { ApiTranslationPane } from "./ApiTranslationPane";
import { HjfyPane } from "./HjfyPane";
import { Latex } from "./Latex";
import "./close-reading.css";

const PdfSheet = lazy(()=>import("./PdfSheet"));
interface PageSource {url:string; pages:string[]}

interface Note {id:string; passage:string; kind:string; excerpt:string; comment:string; refs:string[]}
interface Turn {id:string; question:string; answer:string; refs:Passage[]}
interface Clip {kind:string; text:string; passage:string; refs?:string[]}
const config = {base:sessionStorage.getItem("atlas.base")??"",model:sessionStorage.getItem("atlas.model")??"",key:""};

async function api<T>(path:string, data:object):Promise<T> {
  const res=await fetch("/api/"+path,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(data)});
  if(!res.headers.get("content-type")?.includes("application/json")) throw new Error("请使用正在运行的 Paper Atlas 本机服务。");
  const result=await res.json();
  if(!res.ok) throw new Error(result.error??"请求失败");
  return result;
}

function Settings({onDone}:{onDone:()=>void}) {
  const [draft,setDraft]=useState({...config});
  return <form className="study-settings" onSubmit={e=>{e.preventDefault();Object.assign(config,draft);
    sessionStorage.setItem("atlas.base",draft.base);sessionStorage.setItem("atlas.model",draft.model);onDone();}}>
    <strong>连接兼容 Chat Completions 的 API</strong>
    <label>Base URL<input required type="url" placeholder="https://你的服务地址/v1" value={draft.base} onChange={e=>setDraft({...draft,base:e.target.value.trim()})}/></label>
    <label>模型名称<input required value={draft.model} onChange={e=>setDraft({...draft,model:e.target.value.trim()})}/></label>
    <label>API Key<input type="password" autoComplete="off" placeholder="本地免密模型可留空" value={draft.key} onChange={e=>setDraft({...draft,key:e.target.value})}/></label>
    <p>翻译和提问会把所需片段发送到这个地址。密钥只保留到页面刷新。</p><button>应用设置</button>
  </form>;
}

function Answer({turn,onClip,onJump,capture}:{turn:Turn;onClip:(clip:Clip)=>void;onJump:(id:string)=>void;capture:(el:HTMLElement,kind:string,refs?:string[])=>void}) {
  const [q,setQ]=useState(false),[a,setA]=useState(false);
  return <article className="study-answer">
    <label><input type="checkbox" checked={q} onChange={e=>setQ(e.target.checked)}/> 问题</label>
    <p onMouseUp={e=>capture(e.currentTarget,"问题摘录")} onKeyUp={e=>capture(e.currentTarget,"问题摘录")}>{turn.question}</p>
    <label><input type="checkbox" checked={a} onChange={e=>setA(e.target.checked)}/> 解答</label>
    <p onMouseUp={e=>capture(e.currentTarget,"解答摘录",turn.refs.map(r=>r.id))} onKeyUp={e=>capture(e.currentTarget,"解答摘录",turn.refs.map(r=>r.id))}>{turn.answer}</p>
    <div>本次提供的原文片段 {turn.refs.map((r,i)=><button key={r.id} title={r.title} onClick={()=>onJump(r.id)}>[{i+1}]</button>)}</div>
    <button disabled={!q&&!a} onClick={()=>onClip({passage:turn.refs[0].id,kind:q&&a?"问答":q?"问题":"解答",refs:a?turn.refs.map(r=>r.id):[],
      text:[q?"问："+turn.question:"",a?"答："+turn.answer:""].filter(Boolean).join("\n\n")})}>摘录勾选内容</button>
  </article>;
}

function NoteCard({note,onJump,change}:{note:Note;onJump:(id:string)=>void;change:(action:string,values:object)=>Promise<boolean>}) {
  const [editing,setEditing]=useState(false),[value,setValue]=useState(note.comment);
  return <article className="study-note"><small>{note.kind}</small> <button onClick={()=>onJump(note.passage)}>{note.passage.startsWith("pdf-page-")?"回到第 "+note.passage.slice(9)+" 页":"回到段落"}</button>
    {note.excerpt && <blockquote>{note.excerpt}</blockquote>}
    {note.refs.length>0 && <div>问答原文 {note.refs.map((ref,i)=><button key={ref} onClick={()=>onJump(ref)}>[{i+1}]</button>)}</div>}
    {editing ? <><textarea aria-label="修改心得" value={value} onChange={e=>setValue(e.target.value)}/><button onClick={async()=>{if(await change("edit",{id:note.id,comment:value}))setEditing(false);}}>保存修改</button></>
      : <><p>{note.comment}</p><button onClick={()=>{setValue(note.comment);setEditing(true);}}>编辑心得</button></>}
    <button onClick={()=>{if(window.confirm("删除这条笔记？")) void change("delete",{id:note.id});}}>删除</button>
  </article>;
}

export function CloseReading({paperId}:{paperId:string}) {
  const {report}=usePaper();
  const original=useMemo(()=>passages(report),[report]);
  const [source,setSource]=useState<PageSource>();
  const [pageError,setPageError]=useState(""),[retry,setRetry]=useState(0);
  const [textMode,setTextMode]=useState(false),[translateWith,setTranslateWith]=useState<"hjfy"|"api">("hjfy");
  const [side,setSide]=useState(new URLSearchParams(location.hash.split("?")[1]).has("notes"));
  useEffect(()=>{
    let live=true;
    setPageError("");
    api<PageSource>("pages",{paper:paperId}).then(result=>{if(live)setSource(result);})
      .catch(e=>{if(live)setPageError(String(e));});
    return ()=>{live=false;};
  },[paperId,retry]);
  const pages=useMemo<Passage[]>(()=>source?.pages.map((text,i)=>({
    id:"pdf-page-"+(i+1),section:"pdf-page-"+(i+1),title:"第 "+(i+1)+" 页",source:"原版 PDF",text
  }))??[],[source]);
  const byPage=pages.length>0 && !textMode;
  const all=byPage?pages:original;
  const anchors=useMemo(()=>[...pages,...original],[pages,original]);
  const [pdfIndex,setPdfIndex]=useState(()=> (lastPage(paperId) ?? 1)-1);
  const [textIndex,setTextIndex]=useState(0);
  const index=byPage?Math.min(pdfIndex,pages.length-1):textIndex;
  const setIndex=byPage?setPdfIndex:setTextIndex;
  useEffect(()=>{
    if(byPage)rememberPage(paperId,index+1);
  },[paperId,byPage,index]);
  const [bilingual,setBilingual]=useState(false),[settings,setSettings]=useState(false);
  const [translations,setTranslations]=useState<Record<string,string>>({}),[turns,setTurns]=useState<Turn[]>([]);
  const [question,setQuestion]=useState(""),[notes,setNotes]=useState<Note[]>([]),[pane,setPane]=useState<"ask"|"notes">(
    new URLSearchParams(location.hash.split("?")[1]).has("notes")?"notes":"ask");
  const [clip,setClip]=useState<Clip|null>(null),[comment,setComment]=useState(""),[busy,setBusy]=useState(""),[notice,setNotice]=useState("");
  const [saving,setSaving]=useState(false);
  const p=all[index]??all[0];
  const groups=useMemo(()=>Array.from(new Map(anchors.map(x=>[x.section,x.title])).entries()),[anchors]);
  useEffect(()=>{let live=true;api<Note[]>("notes",{action:"list",paper:paperId}).then(n=>{if(live)setNotes(n);}).catch(e=>{if(live)setNotice(String(e));});return()=>{live=false;};},[paperId]);
  function jump(id:string) {const n=pages.findIndex(x=>x.id===id);if(n>=0){setTextMode(false);setPdfIndex(n);return;} const other=original.findIndex(x=>x.id===id);if(other>=0){setTextMode(true);setTextIndex(other);}}
  function startClip(value:Clip) {setClip(value);setPane("notes");setSide(true);}
  function capture(el:HTMLElement,kind:string,refs?:string[]) {
    const selection=window.getSelection();
    if(!selection?.rangeCount || !el.contains(selection.getRangeAt(0).commonAncestorContainer))return;
    const text=selection.toString().trim();
    if(text) setClip({kind,text,passage:p.id,refs});
  }
  async function change(action:string,values:object) {
    if(saving)return false;
    setSaving(true);
    try {setNotes(await api<Note[]>("notes",{action,paper:paperId,...values}));setNotice("书架笔记已更新");return true;}
    catch(e){setNotice(String(e));return false;} finally {setSaving(false);}
  }
  async function model(task:"translate"|"ask") {
    if(!config.base||!config.model){setSettings(true);setNotice("请先填写 API 地址和模型名称。");return;}
    const refs=task==="translate"?[p]:evidence(all,p,question);
    const query=question.trim();
    const selected=task==="ask" && clip?.passage===p.id ? clip.text : "";
    setBusy(task);setNotice("");
    try {
      const answer=await api<string>("model",{...config,task,context:refs.map((r,i)=>`[${i+1}] ${r.title}\n${r.text}`).join("\n\n"),
        question:task==="ask"?query+(selected?"\n选区："+selected.slice(0,2500):""):""});
      if(task==="translate")setTranslations(t=>({...t,[p.id]:answer}));
      else {setTurns(t=>[...t,{id:crypto.randomUUID(),question:query,answer,refs}]);setQuestion("");}
    } catch(e){setNotice(String(e));} finally{setBusy("");}
  }
  const stamp=source?.pages[0]?.match(/\barXiv:\s*((?:\d{4}\.\d{4,5}|[a-z-]+(?:\.[a-z]{2})?\/\d{7})(?:v\d+)?)\s*\[/i);
  const aid=stamp?.[1] || report.paper.arxiv_id;
  const hjfy=byPage && !!aid && translateWith==="hjfy";
  const scholar=new URLSearchParams({title:report.paper.title.replace(/\$/g,"")});
  if(report.paper.authors[0])scholar.set("author",report.paper.authors[0]);
  const currentTurns=turns.filter(t=>t.refs[0].id===p?.id);
  return <div className="study"><header className="study-head"><h2>{report.paper.title.replace(/\$/g,"")}</h2>
    <nav className="paper-resources" aria-label="论文外部资源">{aid && <>
      <button onClick={()=>{setBilingual(true);setTextMode(false);setTranslateWith("hjfy");}}>幻觉翻译</button>
      <a href={"https://www.alphaxiv.org/abs/"+aid} target="_blank" rel="noreferrer">alphaXiv ↗</a></>}
      <a href={"https://scholar.google.com/scholar_lookup?"+scholar} target="_blank" rel="noreferrer">Google Scholar ↗</a></nav></header>
    <div className="reader-tools"><button aria-pressed={bilingual} onClick={()=>setBilingual(!bilingual)}>中英对照</button>
      <button aria-pressed={side} onClick={()=>setSide(!side)}>问答与笔记 · {notes.length}</button>
      {clip&&clip.passage===p?.id&&<button onClick={()=>{setPane("notes");setSide(true);}}>摘录选区</button>}
      <button onClick={()=>setSettings(!settings)}>API 设置</button>
      {pages.length>0 && <button onClick={()=>setTextMode(!textMode)}>{byPage?"章节文本":"返回原版 PDF"}</button>}
    </div>
    {settings && <Settings onDone={()=>{setSettings(false);setNotice("API 设置已应用");}}/>}
    {!source&&!textMode&&!pageError ? <p role="status">正在打开原版 PDF… <button onClick={()=>setTextMode(true)}>先读章节文本</button></p> : <>
    {pageError && <p>{pageError} <button onClick={()=>setRetry(n=>n+1)}>重试加载原版</button></p>}
    {p ? <div className={"study-grid"+(side?"":" reader-only")}><section className="study-text"><div className="study-controls">
      <button disabled={!index} onClick={()=>setIndex(index-1)}>{byPage?"上一页":"上一段"}</button>
      <select aria-label={byPage?"跳转页码":"跳转段落"} value={p.id} onChange={e=>jump(e.target.value)}>{all.map((x,i)=><option key={x.id} value={x.id}>{byPage?x.title+" / "+all.length:(i+1)+" · "+x.title}</option>)}</select>
      <button disabled={index>=all.length-1} onClick={()=>setIndex(index+1)}>{byPage?"下一页":"下一段"}</button>
      </div>
      <div className={bilingual?"study-columns":"study-columns single"}><article>
        <div onMouseUp={e=>capture(e.currentTarget,"原文摘录")} onKeyUp={e=>capture(e.currentTarget,"原文摘录")}>
          {byPage&&source?<Suspense fallback={<p>正在绘制页面…</p>}><PdfSheet url={source.url} page={index+1}/></Suspense>:<Latex src={p.text}/>}</div></article>
        {bilingual && <article className="page-translation"><div className="translation-tabs">{byPage&&aid&&<button aria-pressed={hjfy} onClick={()=>setTranslateWith("hjfy")}>幻觉翻译</button>}<button aria-pressed={!hjfy} onClick={()=>setTranslateWith("api")}>我的 API</button></div>
          {hjfy&&aid?<div onMouseUp={e=>capture(e.currentTarget,"幻觉译文摘录")} onKeyUp={e=>capture(e.currentTarget,"幻觉译文摘录")}><HjfyPane key={aid} aid={aid} page={index+1}/></div>:byPage&&source?<ApiTranslationPane key={paperId} paper={paperId} page={index+1} pages={source.pages} config={config} configure={()=>{setSettings(true);setNotice("请先填写 API 地址和模型名称。");}} capture={capture}/>:<><h3>中文译文 · {p.title}</h3>{translations[p.id]?<div onMouseUp={e=>capture(e.currentTarget,"译文摘录")} onKeyUp={e=>capture(e.currentTarget,"译文摘录")}><Latex src={translations[p.id]}/></div>:
        <button disabled={!!busy||!p.text.trim()} onClick={()=>model("translate")}>{busy==="translate"?"翻译中…":byPage?"翻译本页":"翻译本段"}</button>}</>}</article>}</div>
      <footer>{p.source} · {p.title}</footer>
      {clip && <button onClick={()=>{setPane("notes");setSide(true);}}>用选区写笔记</button>}
      </section>{side && <aside className="study-side">
      <nav><button aria-pressed={pane==="ask"} onClick={()=>setPane("ask")}>{byPage?"本页问答":"段落问答"}</button><button aria-pressed={pane==="notes"} onClick={()=>setPane("notes")}>书架笔记 · {notes.length}</button></nav>
      {pane==="ask"?<><label>{byPage?"围绕本页提问":"围绕本段提问"}<textarea value={question} maxLength={3000} onChange={e=>setQuestion(e.target.value)} placeholder="这个结论依赖哪些假设？"/></label>
        {clip?.passage===p.id && <small>提问附带选区：{clip.text.slice(0,80)} <button onClick={()=>setClip(null)}>移除</button></small>}
        <button disabled={!question.trim()||!!busy} onClick={()=>model("ask")}>{busy==="ask"?"正在回答…":"发送问题"}</button>
        {currentTurns.map(turn=><Answer key={turn.id} turn={turn} onClip={startClip} capture={capture} onJump={jump}/>)}
        {clip && <button onClick={()=>setPane("notes")}>将选区加入笔记</button>}</>:<>
        <h3>写笔记</h3>{clip && <blockquote>{clip.text}<br/><button onClick={()=>setClip(null)}>移除摘录</button></blockquote>}
        <label>我的心得<textarea value={comment} maxLength={30000} onChange={e=>setComment(e.target.value)} placeholder="写下推导、疑问或自己的理解"/></label>
        <button disabled={saving||(!clip&&!comment.trim())} onClick={async()=>{if(await change("add",{passage:clip?.passage??p.id,kind:clip?.kind??"心得",excerpt:clip?.text??"",refs:clip?.refs??[],comment})){setClip(null);setComment("");}}}>保存到书架</button>
        {groups.map(([section,title])=>{const ids=new Set(anchors.filter(x=>x.section===section).map(x=>x.id));const rows=notes.filter(n=>ids.has(n.passage)).sort((a,b)=>anchors.findIndex(x=>x.id===a.passage)-anchors.findIndex(x=>x.id===b.passage));
          return rows.length?<section key={section}><h3>{title}</h3>{rows.map(n=><NoteCard key={n.id} note={n} change={change} onJump={jump}/>)}</section>:null;})}
      </>}</aside>}</div>:<p>暂无可读正文。</p>}</>}<p role="status">{notice}</p>
    </div>;
}
