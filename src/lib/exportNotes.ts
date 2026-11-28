import { cleanTitle, type Paper } from "./library";
import type { Note } from "./studyApi";
import { compareLocations, noteLocation, type locationIndex } from "./noteLocations";

function inline(text: string) {
  return text.replace(/\s+/g, " ").replace(/[\\`*_\[\]<>#|~]/g, "\\$&");
}

export function downloadPaperNotes(paper: Paper, notes: Note[], index?: ReturnType<typeof locationIndex>) {
  const title = cleanTitle(paper.title);
  const reader = new URL(window.location.href);
  reader.hash = "/paper/" + encodeURIComponent(paper.id) + "?view=study";
  function link(anchor: string, label: string) {
    return "[" + inline(label) + "](<" + reader.href + "&anchor=" + encodeURIComponent(anchor) + ">)";
  }

  const lines = ["# " + inline(title), ""];
  if (paper.authors.length) lines.push(inline(paper.authors.join(", ")), "");
  lines.push("[在 Paper Atlas 中精读](<" + reader.href + ">)", "");
  const entries = notes.map(note => ({ note, at: noteLocation(note.passage, index) }))
    .sort((a, b) => compareLocations(a.at, b.at));

  let group: string | undefined;
  for (const { note, at } of entries) {
    if (group !== at.group) {
      lines.push("## " + inline(at.title), "");
      group = at.group;
    }
    lines.push("### " + inline(note.kind), "", link(note.passage, "原文 · " + at.label), "");
    if (note.excerpt) lines.push(note.excerpt.replace(/\r\n?/g, "\n").split("\n").map(line => "> " + line).join("\n"), "");
    if (note.comment) {
      if (note.kind !== "心得") lines.push("**我的心得**", "");
      lines.push(note.comment, "");
    }
    if (note.refs.length) {
      lines.push("问答依据", "");
      note.refs.forEach((ref, i) => lines.push((i + 1) + ". " + link(ref, noteLocation(ref, index).label)));
      lines.push("");
    }
  }
  const blob = new Blob([lines.join("\n")], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  const name = title.replace(/[<>:"/\\|?*\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim();
  a.href = url;
  a.download = (Array.from(name).slice(0, 55).join("") || "论文") + "-笔记.md";
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
