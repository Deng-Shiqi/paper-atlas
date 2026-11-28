export interface Note {paper:string;id:string; passage:string; kind:string; excerpt:string; comment:string; refs:string[]}

export async function api<T>(path:string, data:object):Promise<T> {
  const res=await fetch("/api/"+path,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(data)});
  if(!res.headers.get("content-type")?.includes("application/json")) throw new Error("请使用正在运行的 Paper Atlas 本机服务。");
  const result=await res.json();
  if(!res.ok) throw new Error(result.error??"请求失败");
  return result;
}
