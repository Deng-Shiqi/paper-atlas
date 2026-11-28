import type {Report} from "../types";

export interface Passage { id:string; section:string; title:string; text:string; source:string }

export function passages(report:Report):Passage[] {
  const output:Passage[]=[];
  function append(section:string,title:string,raw:string,source:string) {
    // Keep paragraphs together and bound unusually long PDF blocks for the model.
    const chunks:string[]=[];
    for (const paragraph of raw.trim().split(/\n\s*\n/)) {
      let rest=paragraph.trim();
      while(rest.length>3500) {
        const breakAt=Math.max(rest.lastIndexOf("\n",3500),rest.lastIndexOf(" ",3500));
        const end=breakAt>1800?breakAt:3500;
        chunks.push(rest.slice(0,end)); rest=rest.slice(end).trim();
      }
      if(rest) chunks.push(rest);
    }
    chunks.forEach((text,i)=>output.push({id:section+"."+i,section,title,text,source}));
  }
  if(report.paper.abstract) append("abstract","摘要",report.paper.abstract,"作者摘要");
  for (const [i,s] of report.sections.entries()) {
    const loc=s.loc;
    const node=report.nodes.find(n=>n.id===s.id && n.kind==="section");
    let body=node?.statement?.trim();
    if(!body && loc && report.sources[loc.file]) {
      const lines=report.sources[loc.file].split("\n");
      const next=report.sections.slice(i+1).find(x=>x.loc?.file===loc.file && x.loc.line_start>loc.line_start);
      body=lines.slice(loc.line_start,(next?.loc?.line_start??lines.length+1)-1).join("\n")
        .split(/\\(?:end\{document\}|bibliography\{|begin\{thebibliography\})/)[0]
        .replace(/^\s*%.*$/gm,"").trim();
    }
    if(!body) body=report.nodes.filter(n=>n.section_id===s.id && n.statement).map(n=>n.statement).join("\n\n");
    if(body) append(s.id,s.title,body,loc?loc.file+" · 第 "+loc.line_start+" 行起":"章节正文");
  }
  if(!output.length) for(const n of report.nodes) if(n.statement) append(n.id,n.title||n.display,n.statement,"论文条目");
  return output;
}

export function evidence(all:Passage[],current:Passage,question:string) {
  const words=question.toLowerCase().match(/[a-z0-9]{3,}|[\u3400-\u9fff]/g)??[];
  const ranked=all.filter(p=>p.id!==current.id).map(p=>{
    const text=(p.title+" "+p.text).toLowerCase();
    return {p,score:words.reduce((sum,w)=>sum+Number(text.includes(w)),0)};
  }).filter(x=>x.score>0).sort((a,b)=>b.score-a.score);
  return [current,...ranked.slice(0,3).map(x=>x.p)];
}
