import { BookOpen, Library, NotebookPen, Plus, Search } from "lucide-react";
import { useEffect, useState } from "react";
import { AddPaper } from "./components/AddPaper";
import { NotesShelf } from "./components/NotesShelf";
import { LibraryDesk } from "./components/LibraryDesk";
import "./desk.css";
import { PaperView } from "./components/PaperView";
import { readData } from "./lib/api";
import { cleanTitle, type Paper } from "./lib/library";
import type { Report } from "./types";
import "./atlas.css";

function Reader({paper, query}: {paper:Paper; query:URLSearchParams}) {
  const [report,setReport] = useState<Report>();
  const [error,setError] = useState("");
  useEffect(()=>{
    let current = true;
    readData<Report>(paper.file).then(r=>{if(current)setReport(r);}).catch(e=>{if(current)setError(String(e));});
    return ()=>{current=false;};
  },[paper.file]);
  if(error) return <p className="loading" role="alert">{error}</p>;
  if(!report) return <p className="loading">正在打开论文…</p>;
  return <PaperView report={report} paperId={paper.id} initialNode={query.get("node")} initialTab={query.get("tab")??undefined}/>;
}

export default function App() {
  const [search,setSearch]=useState("");
  const [hash,setHash] = useState(location.hash);
  const [papers,setPapers] = useState<Paper[]>();
  const [error,setError] = useState("");
  useEffect(()=>{
    const navigate = ()=>{setHash(location.hash);setSearch("");};
    window.addEventListener("hashchange",navigate);
    readData<Paper[]>("index.json").then(setPapers).catch(e=>setError(String(e)));
    return ()=>window.removeEventListener("hashchange",navigate);
  },[]);
  const [path,query] = hash.split("?");
  const id = path.startsWith("#/paper/") ? path.slice(8) : null;
  const paper = papers?.find(p=>p.id===id);
  return <div className={"app"+(paper?" app-paper":" desk-shell")}>
    <header className="topbar"><a className="atlas-brand" href="#/"><span><BookOpen size={20}/></span>Paper Atlas</a>
      {paper && <span className="topbar-title">{cleanTitle(paper.title)}</span>}
      <nav className="library-nav"><a href="#/" aria-current={!id && path!=="#/notes" && path!=="#/add"?"page":undefined}><Library size={16}/> 我的书架</a>
        <a href="#/notes" aria-current={path==="#/notes"?"page":undefined}><NotebookPen size={16}/> 笔记书架</a></nav>
      {!id && path!=="#/add" && path!=="#/notes" && <div className="desk-bar">
        <label><Search size={17}/><input aria-label="搜索书架" placeholder="搜索论文、作者或 arXiv 编号" value={search} onChange={e=>setSearch(e.target.value)}/></label>
        <a className="desk-add" href="#/add"><Plus size={19}/>添加论文</a>
      </div>}
    </header><main className="main">{error ? <p className="loading" role="alert">{error}</p> : !papers ? <p className="loading">正在载入书架…</p> : path === "#/notes" ? <NotesShelf papers={papers} preferred={new URLSearchParams(query).get("paper")}/> : path === "#/add" ? <AddPaper onAdded={async id=>{setPapers(await readData<Paper[]>("index.json"));location.hash="#/paper/"+id;}}/> : paper ? <Reader key={paper.id} paper={paper} query={new URLSearchParams(query)}/> : id ? <p className="loading">书架中没有这篇论文。 <a href="#/">返回书架</a></p> : <LibraryDesk papers={papers} query={search}/>}</main>
  </div>;
}
