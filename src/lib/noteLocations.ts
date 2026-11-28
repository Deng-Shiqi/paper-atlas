import type { Report } from "../types";

export interface NoteLocation {
  group: string;
  title: string;
  label: string;
  page: number | null;
  order: number;
  paragraph: number;
}

export function locationIndex(report: Report) {
  const index = new Map([["abstract", { title: "摘要", order: 0 }]]);
  for (const section of report.sections) {
    index.set(section.id, { title: section.title || section.id, order: index.size });
  }
  for (const node of report.nodes) {
    if (!index.has(node.id)) index.set(node.id, { title: node.title || node.display || node.id, order: index.size });
  }
  return index;
}

export function noteLocation(anchor: string, index?: ReturnType<typeof locationIndex>): NoteLocation {
  const pageMatch = /^pdf-page-([1-9]\d*)$/.exec(anchor);
  if (pageMatch) {
    const page = Number(pageMatch[1]);
    const title = "第 " + page + " 页";
    return { group: anchor, title, label: title, page, order: page, paragraph: 0 };
  }
  const match = /^(.*)\.(\d+)$/.exec(anchor);
  const group = match?.[1] ?? anchor;
  const section = index?.get(group);
  const title = section?.title ?? (group === "abstract" ? "摘要" : group);
  const paragraph = match ? Number(match[2]) + 1 : 0;
  const label = paragraph ? title + " · 第 " + paragraph + " 段" : title;
  return { group, title, label, page: null, order: section?.order ?? Number.MAX_SAFE_INTEGER, paragraph };
}

export function compareLocations(a: NoteLocation, b: NoteLocation) {
  return Number(a.page === null) - Number(b.page === null) || a.order - b.order ||
    a.group.localeCompare(b.group, "en", { numeric: true }) || a.paragraph - b.paragraph;
}
