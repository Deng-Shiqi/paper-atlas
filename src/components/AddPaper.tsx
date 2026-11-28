import { useState, type FormEvent } from "react";

export function AddPaper({onAdded}:{onAdded:(id:string)=>Promise<void>}) {
  const [mode,setMode] = useState<"file"|"link">("file");
  const [file,setFile] = useState<File>();
  const [link,setLink] = useState("");
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  async function submit(event:FormEvent) {
    event.preventDefault();
    if (busy) return;
    setError(""); setBusy(true);
    try {
      if(mode==="file" && (!file || file.size>40*1024*1024)) throw new Error("请选择 40 MB 以内的 PDF。");
      const response = await fetch("/api/analyze",mode==="file" && file
        ? {method:"POST",headers:{"Content-Type":"application/pdf","X-Paper-Name":encodeURIComponent(file.name)},body:file}
        : {method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({link:link.trim()})});
      if (!response.headers.get("content-type")?.includes("application/json")) throw new Error("分析服务尚未启动。请按项目说明启动本地服务。");
      const result = await response.json();
      if(!response.ok) throw new Error(result.error || "添加失败，请重试。");
      await onAdded(result.id);
    } catch(e) {setError(e instanceof Error ? e.message : String(e));}
    finally {setBusy(false);}
  }
  return <div className="library-home"><a href="#/">返回书架</a><h1>添加论文</h1>
    <form className="add-form" onSubmit={submit}><fieldset disabled={busy}>
      <legend>论文来源</legend><div className="network-tabs">
      <button type="button" aria-pressed={mode==="file"} onClick={()=>{setMode("file");setError("");}}>上传 PDF</button>
      <button type="button" aria-pressed={mode==="link"} onClick={()=>{setMode("link");setError("");}}>论文链接</button></div>
      {mode==="file" ? <label>选择文字版 PDF（最多 40 MB）<input required type="file" accept="application/pdf,.pdf" onChange={e=>setFile(e.target.files?.[0])}/></label>
       : <label>arXiv 链接或编号<input required value={link} onChange={e=>setLink(e.target.value)} placeholder="https://arxiv.org/abs/1706.03762"/></label>}
      <p>提取章节、可定位的原文和编号参考文献，完成后自动加入书架。</p>
      <button className="btn-primary" disabled={busy || (mode==="file" ? !file : !link.trim())}>{busy?"正在分析…":"分析并加入书架"}</button>
      </fieldset><p role="status">{busy?(mode==="link"?"正在下载论文并解析正文…":"正在解析 PDF 正文…"):""}</p>
      {error && <p role="alert">{error}</p>}
    </form></div>;
}
