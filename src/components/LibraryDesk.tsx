import { useEffect, useState } from "react";
import { BookOpen, FileText, GitBranch, ListTree, Network, NotebookPen, Plus, Search } from "lucide-react";
import { lastPage } from "../lib/readingPosition";
import { cleanTitle, type Paper } from "../lib/library";
import { readData } from "../lib/api";
import type { Report } from "../types";

const views = [
  {Icon:GitBranch,label:"全文依赖图",query:""},
  {Icon:Network,label:"思维导图",query:"?view=mindmap"},
  {Icon:ListTree,label:"全文流程图",query:"?view=flow"},
];

function PaperDesk({paper}:{paper:Paper}) {
  const [report,setReport]=useState<Report>();
  useEffect(()=>{
    let live=true;
    readData<Report>(paper.file).then(r=>{if(live)setReport(r);}).catch(()=>{});
    return ()=>{live=false;};
  },[paper.file]);
  const page=lastPage(paper.id);
  const route="#/paper/"+paper.id;
  const pdf=paper.id.startsWith("pdf-")?"data/originals/"+paper.id+".pdf":paper.arxiv?"https://arxiv.org/pdf/"+encodeURIComponent(paper.arxiv):null;
  return <>
    <section className="desk-cover">
      <div className="desk-cover-head"><span><BookOpen size={19}/> 阅读桌</span>{paper.arxiv&&<a href={"https://arxiv.org/abs/"+paper.arxiv} target="_blank" rel="noreferrer">arXiv · {paper.arxiv}</a>}</div>
      <h1>{cleanTitle(paper.title)}</h1><p className="desk-authors">{paper.authors.join(" · ")}</p>
      <div className="desk-cover-foot"><a className="desk-primary" href={route+"?view=study"}><BookOpen size={16}/>{page?`继续读第 ${page} 页`:"开始精读"}</a>{pdf&&<a href={pdf} target="_blank" rel="noreferrer">原版 PDF ↗</a>}</div>
      <div className="paper-stack" aria-hidden="true">{Array.from({length:14},(_,i)=><i key={i} style={{transform:`rotate(${-31+i*2.7}deg)`}}/>)}</div>
    </section>
    <div className="desk-shortcuts">
      <section className="desk-views"><h2>阅读视图</h2>{views.map(({Icon,label,query})=>
        <a key={label} href={route+query}><Icon size={17}/>{label}</a>)}</section>
      <a className="desk-notebook" href={route+"?view=study&notes=1"}><NotebookPen size={25}/><h2>书架笔记</h2><span>查看摘录与心得</span></a>
    </div>
    <section className="desk-stats"><h2>论文概览</h2><div>{[["章节",report?.sections.length],["参考文献",paper.refs.length],["符号",report?.symbols.length]].map(([name,value])=><div key={name}><small>{name}</small><strong>{value??"—"}</strong></div>)}</div></section>
  </>;
}

export function LibraryDesk({papers}:{papers:Paper[]}) {
  const [query,setQuery]=useState(""),[chosen,setChosen]=useState("");
  const matches=papers.filter(p=>[p.title,...p.authors,p.arxiv].join(" ").toLowerCase().includes(query.trim().toLowerCase()));
  const selected=matches.find(p=>p.id===chosen)??matches.find(p=>lastPage(p.id))??matches[0];
  return <div className="desk">
    <div className="desk-bar"><label><Search size={16}/><input aria-label="搜索书架" placeholder="搜索论文、作者或 arXiv 编号" value={query} onChange={e=>setQuery(e.target.value)}/></label><a className="desk-add" href="#/add"><Plus size={16}/>添加论文</a></div>
    <div className="desk-layout">
      {selected&&<PaperDesk key={selected.id} paper={selected}/>}
      <section className="desk-list"><header><h2>我的书架</h2><small>{matches.length} 篇论文</small></header>
      {!matches.length&&<p>{papers.length?"没有找到匹配的论文。":"书架为空，从「添加论文」开始。"}</p>}
      {matches.map((p,i)=>{const page=lastPage(p.id);const active=p.id===selected?.id;
        return <article className={"desk-row"+(active?" selected":"")} key={p.id}>
          <button onClick={()=>setChosen(p.id)} aria-pressed={active}><span className={"desk-icon tone-"+i%4}><FileText size={20}/></span><span><strong>{cleanTitle(p.title)}</strong><small>{p.authors.join(" · ")}</small></span></button>
          {page&&<a className="desk-resume" href={"#/paper/"+p.id+"?view=study"}>继续读第 {page} 页</a>}
        </article>;
      })}</section>
    </div>
  </div>;
}
