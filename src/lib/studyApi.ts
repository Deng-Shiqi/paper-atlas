export interface Note {paper:string;id:string; passage:string; kind:string; excerpt:string; comment:string; refs:string[]}

export async function api<T>(path:string, data:object):Promise<T> {
  const res=await fetch("/api/"+path,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(data)});
  if(!res.headers.get("content-type")?.includes("application/json")) throw new Error("请使用正在运行的 Paper Atlas 本机服务。");
  const result=await res.json();
  if(!res.ok) throw new Error(result.error??"请求失败");
  return result;
}

// Static previews may return index.html with HTTP 200 for every unknown route.
export async function hasStudyService(signal: AbortSignal): Promise<boolean> {
  try {
    const response = await fetch("/api/status", { signal: AbortSignal.any([signal, AbortSignal.timeout(4000)]), cache: "no-store" });
    if (!response.ok || !response.headers.get("content-type")?.includes("application/json")) return false;
    const status = await response.json();
    return status.service === "paper-atlas" && status.study === true;
  } catch {
    return false;
  }
}
