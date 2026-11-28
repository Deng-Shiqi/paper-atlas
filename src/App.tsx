import { BookOpen, Library, Search } from "lucide-react";
import { useEffect, useState } from "react";
import { AddPaper } from "./components/AddPaper";
import { lastPage } from "./lib/readingPosition";
import { PaperView } from "./components/PaperView";
import { readData } from "./lib/api";
import { cleanTitle, type Paper } from "./lib/library";
import type { Report } from "./types";
import "./atlas.css";

function LibraryHome({papers}: {papers: Paper[]}) {
  const [query,setQuery] = useState("");
  const matches = papers.filter(p => [p.title,...p.authors,p.arxiv].join(" ").toLowerCase().includes(query.trim().toLowerCase()));
  return <div className="library-home">
    <div className="library-heading"><h1>论文阅读室</h1><a className="btn-primary" href="#/add">＋ 添加论文</a></div>
    <section className="shelf">
      <header><h2>我的书架 <small>{papers.length} 篇</small></h2><label className="search"><Search size={16}/><input aria-label="搜索书架" placeholder="搜索标题、作者或 arXiv 编号" value={query} onChange={e=>setQuery(e.target.value)}/></label></header>
      <div className="books">{matches.map((p,i) => {
        const page = lastPage(p.id);
        const study = "#/paper/"+p.id+"?view=study";
        return <article key={p.id} className="book">
        <div className={"binding binding-"+(i%4)} aria-hidden="true"><BookOpen size={20}/></div>
        <div><h3><a href={page ? study : "#/paper/"+p.id}>{cleanTitle(p.title)}</a></h3><p>{p.authors.join(" · ")}</p>
        <div className="book-actions"><a href={study}>{page ? `继续读第 ${page} 页` : "精读"}</a><a href={"#/paper/"+p.id+"?view=mindmap"}>思维导图</a><a href={"#/paper/"+p.id}>全文依赖图</a><a href={"#/paper/"+p.id+"?view=flow"}>全文流程图</a><a href={"#/paper/"+p.id+"?view=study&notes=1"}>书架笔记</a>{p.id.startsWith("pdf-") && <a href={"data/originals/"+p.id+".pdf"} target="_blank" rel="noreferrer">原版 PDF ↗</a>}{!p.id.startsWith("pdf-") && p.arxiv && <a href={"https://arxiv.org/pdf/"+encodeURIComponent(p.arxiv)} target="_blank" rel="noreferrer">原版 PDF ↗</a>}</div></div>
      </article>;})}</div>{!matches.length && <p>没有匹配的论文。</p>}
    </section>
  </div>;
}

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
  const [hash,setHash] = useState(location.hash);
  const [papers,setPapers] = useState<Paper[]>();
  const [error,setError] = useState("");
  useEffect(()=>{
    const navigate = ()=>setHash(location.hash);
    window.addEventListener("hashchange",navigate);
    readData<Paper[]>("index.json").then(setPapers).catch(e=>setError(String(e)));
    return ()=>window.removeEventListener("hashchange",navigate);
  },[]);
  const [path,query] = hash.split("?");
  const id = path.startsWith("#/paper/") ? path.slice(8) : null;
  const paper = papers?.find(p=>p.id===id);
  return <div className={"app"+(paper?" app-paper":"")}>
    <header className="topbar"><a className="atlas-brand" href="#/"><span><BookOpen size={20}/></span>Paper Atlas</a>
      {paper && <span className="topbar-title">{cleanTitle(paper.title)}</span>}
      <a className="library-link" href="#/"><Library size={16}/> 我的书架</a>
    </header><main className="main">{error ? <p className="loading" role="alert">{error}</p> : !papers ? <p className="loading">正在载入书架…</p> : path === "#/add" ? <AddPaper onAdded={async id=>{setPapers(await readData<Paper[]>("index.json"));location.hash="#/paper/"+id;}}/> : paper ? <Reader key={paper.id} paper={paper} query={new URLSearchParams(query)}/> : id ? <p className="loading">书架中没有这篇论文。 <a href="#/">返回书架</a></p> : <LibraryHome papers={papers}/>}</main>
  </div>;
}
