import { useEffect, useMemo, useState } from "react";
import { evidence, passages, type Passage } from "../lib/passages";
import { usePaper } from "./context";
import { Latex } from "./Latex";
import "./close-reading.css";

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
  return <article className="study-note"><small>{note.kind}</small> <button onClick={()=>onJump(note.passage)}>回到段落</button>
    {note.excerpt && <blockquote>{note.excerpt}</blockquote>}
    {note.refs.length>0 && <div>问答原文 {note.refs.map((ref,i)=><button key={ref} onClick={()=>onJump(ref)}>[{i+1}]</button>)}</div>}
    {editing ? <><textarea aria-label="修改心得" value={value} onChange={e=>setValue(e.target.value)}/><button onClick={async()=>{if(await change("edit",{id:note.id,comment:value}))setEditing(false);}}>保存修改</button></>
      : <><p>{note.comment}</p><button onClick={()=>{setValue(note.comment);setEditing(true);}}>编辑心得</button></>}
    <button onClick={()=>{if(window.confirm("删除这条笔记？")) void change("delete",{id:note.id});}}>删除</button>
  </article>;
}

export function CloseReading({paperId}:{paperId:string}) {
  const {report}=usePaper();
  const all=useMemo(()=>passages(report),[report]);
  const [index,setIndex]=useState(0),[bilingual,setBilingual]=useState(false),[settings,setSettings]=useState(false);
  const [translations,setTranslations]=useState<Record<string,string>>({}),[turns,setTurns]=useState<Turn[]>([]);
  const [question,setQuestion]=useState(""),[notes,setNotes]=useState<Note[]>([]),[pane,setPane]=useState<"ask"|"notes">(
    new URLSearchParams(location.hash.split("?")[1]).has("notes")?"notes":"ask");
  const [clip,setClip]=useState<Clip|null>(null),[comment,setComment]=useState(""),[busy,setBusy]=useState(""),[notice,setNotice]=useState("");
  const [saving,setSaving]=useState(false);
  const p=all[index];
  const groups=useMemo(()=>Array.from(new Map(all.map(x=>[x.section,x.title])).entries()),[all]);
  useEffect(()=>{let live=true;api<Note[]>("notes",{action:"list",paper:paperId}).then(n=>{if(live)setNotes(n);}).catch(e=>{if(live)setNotice(String(e));});return()=>{live=false;};},[paperId]);
  function jump(id:string) {const n=all.findIndex(x=>x.id===id);if(n>=0)setIndex(n);}
  function startClip(value:Clip) {setClip(value);setPane("notes");}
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
  if(!p)return <p>这份报告没有可用正文。</p>;
  const currentTurns=turns.filter(t=>t.refs[0].id===p.id);
  return <div className="study"><header className="study-head"><div><small>精读工作台</small><h2>{p.title}</h2></div>
    <div><label><input type="checkbox" checked={bilingual} onChange={e=>setBilingual(e.target.checked)}/> 中英对照</label> <button onClick={()=>setSettings(!settings)}>API 设置</button></div></header>
    {settings && <Settings onDone={()=>{setSettings(false);setNotice("API 设置已应用");}}/>}
    <div className="study-grid"><section className="study-text"><div className="study-controls">
      <select aria-label="跳转章节" value={p.section} onChange={e=>setIndex(all.findIndex(x=>x.section===e.target.value))}>{groups.map(([id,title])=><option key={id} value={id}>{title}</option>)}</select>
      <button disabled={!index} onClick={()=>setIndex(index-1)}>上一段</button><span>{index+1} / {all.length}</span><button disabled={index===all.length-1} onClick={()=>setIndex(index+1)}>下一段</button></div>
      <div className={bilingual?"study-columns":"study-columns single"}><article><h3>原文</h3><div onMouseUp={e=>capture(e.currentTarget,"原文摘录")} onKeyUp={e=>capture(e.currentTarget,"原文摘录")}><Latex src={p.text}/></div></article>
        {bilingual && <article><h3>中文译文</h3>{translations[p.id]?<div onMouseUp={e=>capture(e.currentTarget,"译文摘录")} onKeyUp={e=>capture(e.currentTarget,"译文摘录")}><Latex src={translations[p.id]}/></div>:
        <button disabled={!!busy} onClick={()=>model("translate")}>{busy==="translate"?"翻译中…":"翻译本段"}</button>}</article>}</div>
      <footer>{p.source} · {p.title}</footer>
      {clip && <button onClick={()=>setPane("notes")}>用选区写笔记</button>}
      </section><aside className="study-side">
      <nav><button aria-pressed={pane==="ask"} onClick={()=>setPane("ask")}>段落问答</button><button aria-pressed={pane==="notes"} onClick={()=>setPane("notes")}>书架笔记 · {notes.length}</button></nav>
      {pane==="ask"?<><label>围绕本段提问<textarea value={question} maxLength={3000} onChange={e=>setQuestion(e.target.value)} placeholder="这个结论依赖哪些假设？"/></label>
        {clip?.passage===p.id && <small>提问附带选区：{clip.text.slice(0,80)} <button onClick={()=>setClip(null)}>移除</button></small>}
        <button disabled={!question.trim()||!!busy} onClick={()=>model("ask")}>{busy==="ask"?"正在回答…":"发送问题"}</button>
        {currentTurns.map(turn=><Answer key={turn.id} turn={turn} onClip={startClip} capture={capture} onJump={jump}/>)}
        {clip && <button onClick={()=>setPane("notes")}>将选区加入笔记</button>}</>:<>
        <h3>写笔记</h3>{clip && <blockquote>{clip.text}<br/><button onClick={()=>setClip(null)}>移除摘录</button></blockquote>}
        <label>我的心得<textarea value={comment} maxLength={30000} onChange={e=>setComment(e.target.value)} placeholder="写下推导、疑问或自己的理解"/></label>
        <button disabled={saving||(!clip&&!comment.trim())} onClick={async()=>{if(await change("add",{passage:clip?.passage??p.id,kind:clip?.kind??"心得",excerpt:clip?.text??"",refs:clip?.refs??[],comment})){setClip(null);setComment("");}}}>保存到书架</button>
        {groups.map(([section,title])=>{const ids=new Set(all.filter(x=>x.section===section).map(x=>x.id));const rows=notes.filter(n=>ids.has(n.passage)).sort((a,b)=>all.findIndex(x=>x.id===a.passage)-all.findIndex(x=>x.id===b.passage));
          return rows.length?<section key={section}><h3>{title}</h3>{rows.map(n=><NoteCard key={n.id} note={n} change={change} onJump={jump}/>)}</section>:null;})}
      </>}</aside></div><p role="status">{notice}</p>
    </div>;
}
