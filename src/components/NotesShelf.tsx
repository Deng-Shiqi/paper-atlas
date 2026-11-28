import { useEffect, useMemo, useState } from "react";
import { cleanTitle, type Paper } from "../lib/library";
import { api, type Note } from "../lib/studyApi";
import { readData } from "../lib/api";
import type { Report } from "../types";
import { compareLocations, locationIndex, noteLocation } from "../lib/noteLocations";
import { downloadPaperNotes } from "../lib/exportNotes";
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
  const allNotes=(paper && groups.get(paper.id)) ?? [];
  const notes=paper?allNotes.filter(n=>titleMatch(paper)||includes(n,q)):[];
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
    </aside>{paper&&<PaperNotes key={paper.id} paper={paper} notes={notes} allNotes={allNotes} loaded={loaded} change={change}/>}</div>
  </div>;
}

function PaperNotes({paper,notes,allNotes,loaded,change}:{paper:Paper;notes:Note[];allNotes:Note[];loaded:boolean;change:(a:string,v:object)=>Promise<boolean>}) {
  const [index,setIndex]=useState<ReturnType<typeof locationIndex>>();
  const [indexedFile,setIndexedFile]=useState("");
  const needsLabels=allNotes.some(n=>[n.passage,...n.refs].some(id=>!id.startsWith("pdf-page-")));
  useEffect(()=>{
    if(!needsLabels)return;
    let live=true;
    readData<Report>(paper.file).then(locationIndex).then(result=>{if(live)setIndex(result);})
      .catch(()=>{if(live)setIndex(undefined);})
      .finally(()=>{if(live)setIndexedFile(paper.file);});
    return ()=>{live=false;};
  },[paper.file,needsLabels]);
  const study="#/paper/"+paper.id+"?view=study";
  const jump=(anchor:string)=>{location.hash=study+"&anchor="+encodeURIComponent(anchor);};
  const ordered=notes.map(note=>({note,at:noteLocation(note.passage,index)})).sort((a,b)=>compareLocations(a.at,b.at));
  return <section className="paper-notes"><header><h2>{cleanTitle(paper.title)}</h2>
    <div className="paper-note-actions">
      <a href={study+"&notes=1"}>写笔记</a>
      <button type="button" disabled={!loaded||!allNotes.length||(needsLabels&&indexedFile!==paper.file)}
        onClick={()=>downloadPaperNotes(paper,allNotes,index)}>导出 Markdown</button>
    </div></header>
    {!loaded?<p>正在读取笔记…</p>:!ordered.length?<p>这篇论文还没有笔记。进入精读页，划选原文或直接写下心得。</p>:ordered.map(({note,at},i)=><div key={note.id}>
      {note.passage!==ordered[i-1]?.note.passage&&<h3>{at.label}</h3>}
      <NoteCard note={note} onJump={jump} change={change}/>
    </div>)}</section>;
}
