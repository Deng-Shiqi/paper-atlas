import {useState} from "react";
import type {Note} from "../lib/studyApi";

export function NoteCard({note,onJump,change}:{note:Note;onJump:(id:string)=>void;change:(action:string,values:object)=>Promise<boolean>}) {
  const [editing,setEditing]=useState(false),[value,setValue]=useState(note.comment);
  const source=note.passage.startsWith("pdf-page-")?"回到第 "+note.passage.slice(9)+" 页":"回到段落";
  return <article className="study-note">
    <div className="note-tools"><small>{note.kind}</small><button onClick={()=>onJump(note.passage)}>{source}</button>
      <details><summary aria-label="笔记操作">···</summary><div>
        <button onClick={e=>{e.currentTarget.closest("details")?.removeAttribute("open");setValue(note.comment);setEditing(true);}}>编辑心得</button>
        <button onClick={()=>{if(window.confirm("删除这条笔记？"))void change("delete",{id:note.id});}}>删除</button>
      </div></details></div>
    {note.excerpt&&<blockquote>{note.excerpt}</blockquote>}
    {editing?<><textarea aria-label="修改心得" value={value} onChange={e=>setValue(e.target.value)}/>
      <button onClick={async()=>{if(await change("edit",{id:note.id,comment:value}))setEditing(false);}}>保存修改</button>
      <button onClick={()=>setEditing(false)}>取消</button></>:note.comment&&<p>{note.comment}</p>}
    {note.refs.length>0&&<div>问答原文 {note.refs.map((ref,i)=><button key={ref} onClick={()=>onJump(ref)}>[{i+1}]</button>)}</div>}
  </article>;
}
