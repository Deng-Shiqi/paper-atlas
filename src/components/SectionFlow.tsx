import { usePaper } from "./context";
import { Latex } from "./Latex";

export function SectionFlow() {
  const { report, goTo, openSource } = usePaper();
  const chapters = report.sections.filter(s => s.level === 1);
  const sections = chapters.length ? chapters : report.sections;
  const summaries = new Map(report.guide?.sections.map(s => [s.id,s.summary]));
  return <div className="section-flow"><h2>全文流程图</h2>
    <ol>{sections.map(section => <li key={section.id}><article>
      <span className="kicker">{section.appendix ? "附录" : "章节"} {section.number}</span>
      <h3><Latex src={section.title} inline/></h3>
      {summaries.has(section.id) && <Latex src={summaries.get(section.id)!}/>}
      <div className="book-actions">
        {section.loc && <button onClick={()=>openSource(section.loc!)}>对照原文</button>}
        {report.nodes.some(n=>n.id===section.id) && <button onClick={()=>goTo(section.id)}>查看章节详情</button>}
      </div>
    </article></li>)}</ol>
    {!sections.length && <p>论文没有章节标题，可切换到全文依赖图查看条目。</p>}
  </div>;
}
