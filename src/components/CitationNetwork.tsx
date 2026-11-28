import { useState } from "react";
import { cleanTitle, type Paper, type Reference } from "../lib/library";

interface Neighbor { ref: Reference; paper?: Paper; incoming: boolean }

export function CitationNetwork({ papers }: {papers: Paper[]}) {
  const [seedId, setSeed] = useState("");
  const [incoming, setIncoming] = useState(false);
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState(0);
  const seed = papers.find(p => p.id === seedId) ?? papers.find(p => p.id === "ross-selinger-2016") ?? papers[0];
  if (!seed) return null;
  const outgoing: Neighbor[] = seed.refs.map(ref => ({ref, paper: papers.find(p => p.id === ref.target), incoming: false}));
  outgoing.sort((a,b) => Number(!!b.paper) - Number(!!a.paper));
  const citing: Neighbor[] = papers.flatMap(p => p.refs.filter(ref => ref.target === seed.id).map(ref => ({ref, paper:p, incoming:true})));
  const items = incoming ? citing : outgoing;
  const visible = items.slice(page * 5, page * 5 + 5);
  const active = visible[selected];
  const reset = () => { setPage(0); setSelected(0); };
  const center = { x:115, y:100 };
  const ys = visible.map((_, i) => (i + .5) * 200 / visible.length);
  return <section className="network-card" aria-label="Local Citation Network">
    <header className="network-head"><div><span className="kicker">引文探索</span><h2>Local Citation Network</h2></div>
      <select aria-label="中心论文" value={seed.id} onChange={e => {setSeed(e.target.value); reset();}}>{papers.map(p => <option key={p.id} value={p.id}>{cleanTitle(p.title)}</option>)}</select>
    </header>
    <div className="network-body"><div className="network-map">
      <div className="network-tabs">{[[false,"参考文献",outgoing.length],[true,"馆内引用本文",citing.length]].map(([mode,label,count]) => <button key={String(label)} aria-pressed={incoming===mode} onClick={() => {setIncoming(Boolean(mode));reset();}}>{label} · {count}</button>)}</div>
      {visible.length ? <svg viewBox="0 0 490 200" role="group" aria-label="有向引用网络">
        <defs><marker id="arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0L8 4L0 8Z" fill="#49897e"/></marker></defs>
        {visible.map((v,i) => {
          const y = ys[i]; const label = incoming ? v.paper!.authors.at(-1)?.split(" ").pop() ?? v.paper!.id : v.ref.key;
          return <g key={v.ref.key + v.paper?.id}>
            <path d={incoming ? `M282 ${y} C210 ${y} 200 100 135 100` : `M135 100 C200 100 210 ${y} 282 ${y}`} fill="none" stroke={i === selected ? "#277d70" : "#9fbdb8"} strokeWidth={i === selected ? 2.5 : 1.3} markerEnd="url(#arrow)"/>
            <g role="button" tabIndex={0} aria-label={v.paper?.title ?? v.ref.title} aria-pressed={i===selected} onClick={() => setSelected(i)} onKeyDown={e => {if(e.key==="Enter" || e.key===" "){e.preventDefault();setSelected(i);}}} className="network-node">
              <title>{v.paper?.title ?? v.ref.title}</title><rect x="281" y={y-15} width="197" height="30" rx="6" fill={i===selected?"#d8f0e8":"#ffffff"} stroke={i===selected?"#337d70":"#bfd3cd"}/><circle cx="294" cy={y} r="3.4" fill={v.paper?"#167666":"#a1aaa7"}/><text x="306" y={y+4}>{label.length>19 ? label.slice(0,18)+"…" : label}</text>
            </g></g>;
        })}
        <circle cx={center.x} cy={center.y} r="17" fill="#216f61"/><circle cx={center.x} cy={center.y} r="6" fill="#e4f2d6"/>
        <text x="112" y="136" textAnchor="middle">{seed.authors[0]?.split(" ").pop() || "中心论文"} 等</text>
      </svg> : <p className="network-empty">{incoming?"书架中尚未匹配到引用这篇论文的记录。":"这篇论文没有可用的参考文献。"}</p>}
      {items.length > 5 && <div className="pager"><button disabled={!page} onClick={()=>{setPage(page-1);setSelected(0);}}>上一组</button><span>{page+1} / {Math.ceil(items.length/5)}</span><button disabled={(page+1)*5>=items.length} onClick={()=>{setPage(page+1);setSelected(0);}}>下一组</button></div>}
    </div><aside className="reference"><span className="kicker">{active ? (incoming?"引用本文的论文":"参考文献 "+(active.ref.number??"")) : "中心论文"}</span>
      <h3>{cleanTitle(active?.paper?.title ?? active?.ref.title ?? seed.title)}</h3>
      {active && <p>{active.ref.text !== active.ref.title || active.paper ? active.ref.text : "书目记录已完整显示。"}</p>}
      {(!active || active.paper) && <a href={"#/paper/"+(active?.paper??seed).id}>打开馆内论文</a>}
    </aside></div>
  </section>;
}
