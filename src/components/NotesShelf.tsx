import { useEffect, useMemo, useState } from "react";
import { cleanTitle, type Paper } from "../lib/library";
import { api, type Note } from "../lib/studyApi";
import { readData } from "../lib/api";
import type { Report } from "../types";
import { NoteCard } from "./NoteCard";
import "./notes-shelf.css";

const norm=(s:string)=>s.toLowerCase().trim();
const includes=(note:Note,q:string)=>norm([note.kind,note.comment,note.excerpt].join(" ")).includes(q);

export function NotesShelf({papers,preferred}:{papers:Paper[];preferred:string|null}) {
  const [rows,setRows]=useState<Note[]>([]),[loaded,setLoaded]=useState(false),[error,setError]=useState("");
  const [query,setQuery]=useState(""),[retry,setRetry]=useState(0);
  useEffect(()=>{
    let live=true;
    api<Note[]>("notes",{action:"shelf"}).then(result=>{if(live){setRows(result);setLoaded(true);setError("");}})
      .catch(e=>{if(live)setError(String(e));});
    return ()=>{live=false;};
  },[retry]);
  const groups=useMemo(()=>{
    const index=new Map<string,Note[]>();
    for(const row of rows){if(!index.has(row.paper))index.set(row.paper,[]);index.get(row.paper)!.push(row);}
    return index;
  },[rows]);
  const q=norm(query);
  const titleMatch=(p:Paper)=>norm([p.title,...p.authors].join(" ")).includes(q);
  const matches=papers.filter(p=>titleMatch(p)||groups.get(p.id)?.some(n=>includes(n,q)));
  const paper=matches.find(p=>p.id===preferred)??matches.find(p=>groups.get(p.id)?.length)??matches[0];
  const notes=paper?(groups.get(paper.id)??[]).filter(n=>titleMatch(paper)||includes(n,q)):[];
  async function change(action:string,values:object){
    if(!paper)return false;
    try {
      const updated=await api<Note[]>("notes",{action,paper:paper.id,...values});
      setRows(old=>[...old.filter(n=>n.paper!==paper.id),...updated]);setError("");return true;
    }catch(e){setError(String(e));return false;}
  }
  return <div className="notes-workspace">
    <header><h1>笔记书架</h1><input aria-label="搜索论文和笔记" type="search" placeholder="搜索论文、摘录或心得" value={query} onChange={e=>setQuery(e.target.value)}/></header>
    {error&&<p role="alert">{error} <button onClick={()=>setRetry(n=>n+1)}>重试</button></p>}
    <div className="notes-layout"><aside aria-label="论文库"><h2>论文库 <small>{matches.length} 篇</small></h2>
      {matches.map(p=><a key={p.id} href={"#/notes?paper="+encodeURIComponent(p.id)} aria-current={p.id===paper?.id?"page":undefined}><strong>{cleanTitle(p.title)}</strong><small>{loaded?(groups.get(p.id)?.length??0)+" 条笔记":"…"}</small></a>)}
      {!matches.length&&<p>{papers.length?"没有匹配的论文或笔记。":"书架暂无论文。"} <a href="#/add">添加论文</a></p>}
    </aside>{paper&&<PaperNotes key={paper.id} paper={paper} notes={notes} loaded={loaded} change={change}/>}</div>
  </div>;
}

function PaperNotes({paper,notes,loaded,change}:{paper:Paper;notes:Note[];loaded:boolean;change:(a:string,v:object)=>Promise<boolean>}) {
  const [sections,setSections]=useState<Report["sections"]>([]);
  const needsLabels=notes.some(n=>!n.passage.startsWith("pdf-page-"));
  useEffect(()=>{
    if(!needsLabels)return;
    let live=true;readData<Report>(paper.file).then(r=>{if(live)setSections(r.sections);}).catch(()=>{});
    return ()=>{live=false;};
  },[paper.file,needsLabels]);
  const study="#/paper/"+paper.id+"?view=study";
  const jump=(anchor:string)=>{location.hash=study+"&anchor="+encodeURIComponent(anchor);};
  const ordered=[...notes].sort((a,b)=>a.passage.localeCompare(b.passage,"en",{numeric:true}));
  function label(note:Note) {
    if(note.passage.startsWith("pdf-page-"))return "第 "+note.passage.slice(9)+" 页";
    const [id,part]=note.passage.split(/\.(?=\d+$)/);
    const title=id==="abstract"?"摘要":sections.find(s=>s.id===id)?.title??id;
    return title+(part?" · 第 "+(Number(part)+1)+" 段":"");
  }
  return <section className="paper-notes"><header><h2>{cleanTitle(paper.title)}</h2><a href={study+"&notes=1"}>写笔记</a></header>
    {!loaded?<p>正在读取笔记…</p>:!ordered.length?<p>这篇论文还没有笔记。进入精读页，划选原文或直接写下心得。</p>:ordered.map((note,i)=><div key={note.id}>
      {note.passage!==ordered[i-1]?.passage&&<h3>{label(note)}</h3>}
      <NoteCard note={note} onJump={jump} change={change}/>
    </div>)}</section>;
}
