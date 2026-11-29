import { useState } from "react";
import type { Passage } from "../lib/passages";
import { usePaper } from "./context";
import { Latex } from "./Latex";
import abstracts from "../lib/bilingualAbstracts.json";

type Pair = { original: string; chinese: string };
const pairs: Record<string, Pair> = abstracts;
const normalize = (text: string) => text.replace(/\s+/g, " ").trim();

export function PublicReading({ paperId, passages, anchor }: { paperId: string; passages: Passage[]; anchor: string }) {
  const { report } = usePaper();
  const aid = report.paper.arxiv_id;
  const url = aid ? "https://hjfy.top/arxiv/" + aid.split("/").map(encodeURIComponent).join("/") : null;
  const [position, setPosition] = useState(Math.max(0, passages.findIndex(p => p.id === anchor)));
  const [view, setView] = useState<"sections" | "official">(url && !passages.some(p => p.id === anchor) ? "official" : "sections");
  const [notes, setNotes] = useState(() => new URLSearchParams(location.hash.split("?")[1]).has("notes"));
  const p = passages[position];
  const pair = pairs[paperId];
  const chinese = p && pair && normalize(pair.original) === normalize(p.text) ? pair.chinese : null;
  const section = report.guide?.sections.find(s => s.id === p?.section);
  const firstPage = /^pdf-page-(\d+)$/.exec(anchor)?.[1];
  return <div className="study">
    <nav className="reader-tools" aria-label="阅读方式">
      {url && <button aria-pressed={view === "official"} onClick={() => setView("official")}>幻觉翻译 · 原版对照</button>}
      <button aria-pressed={view === "sections"} onClick={() => setView("sections")}>章节对照</button>
      <button aria-expanded={notes} onClick={() => setNotes(!notes)}>问答与笔记</button>
    </nav>
    {notes && <p>问答与个人书架笔记保存在本机版。请在运行 Paper Atlas 的电脑上打开本机阅读器。</p>}
    {firstPage && aid && <p><a href={`https://arxiv.org/pdf/${aid}#page=${Number(firstPage)}`} target="_blank" rel="noreferrer">回到笔记所在的原版第 {firstPage} 页 ↗</a></p>}
    {view === "official" && url ? <section className="public-translation">
      <div className="translation-controls"><span>幻觉翻译提供原版与译本，按译站授权范围阅读。</span>
        <a href={url} target="_blank" rel="noreferrer">在译站打开 ↗</a></div>
      <iframe key={url} src={url} title={report.paper.title + " · 幻觉翻译原版对照"} referrerPolicy="no-referrer" />
    </section> : p ? <div className="study-grid reader-only"><section className="study-text">
      <div className="study-controls">
        <button disabled={!position} onClick={() => setPosition(position - 1)}>上一段</button>
        <select aria-label="跳转段落" value={position} onChange={e => setPosition(Number(e.target.value))}>
          {passages.map((item, i) => <option key={item.id} value={i}>{i + 1} · {item.title}</option>)}
        </select>
        <button disabled={position + 1 === passages.length} onClick={() => setPosition(position + 1)}>下一段</button>
      </div>
      <div className="study-columns"><article><Latex src={p.text}/></article><article className="page-translation">
        {chinese ? <><h3>馆藏译文 · {p.title}</h3><Latex src={chinese}/></> : section?.summary
          ? <><h3>本节中文导读</h3><Latex src={section.summary}/></>
          : <p>馆藏中尚无这段的中文译文。</p>}
        {url && <button onClick={() => setView("official")}>阅读译站原版对照</button>}
      </article></div><footer>{p.source} · {p.title}</footer>
    </section></div> : <p>暂无可读章节。</p>}
  </div>;
}
