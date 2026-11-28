"""Extract page-backed sections and explicit numbered citations from a textual PDF."""
import hashlib
import io
import re
from datetime import datetime, timezone

from pypdf import PdfReader

from .models import Citation, Edge, Evidence, Loc, Node, PaperMeta, PipelineInfo, Report, SectionInfo

HEADING = re.compile(r"^(?:(\d+(?:\.\d+)*)[.)]?\s+(.{2,85})|(abstract|introduction|methods?|results?|discussion|conclusions?|references|bibliography|摘要|引言|参考文献))$", re.I)
REFERENCE = re.compile(r"^\s*(?:\[(\d+)\]|(\d+)[.)])\s*(.+)")
BIB = {"references", "bibliography", "参考文献"}


def extract_pdf(data, filename, arxiv=None):
    if not data.startswith(b"%PDF-"):
        raise ValueError("收到的内容不是 PDF 文件。")
    try:
        pdf = PdfReader(io.BytesIO(data))
        if pdf.is_encrypted and not pdf.decrypt(""):
            raise ValueError("请先解除 PDF 的打开密码。")
        if len(pdf.pages) > 500:
            raise ValueError("单篇论文最多支持 500 页。")
        title_candidates = []
        def collect_title(text, cm, tm, font, size):
            text = " ".join(text.split())
            if 4 <= len(text) <= 300 and not text.casefold().startswith(("arxiv:", "doi:", "http")):
                title_candidates.append((size, text))
        pages = [page.extract_text(visitor_text=collect_title if i == 0 else None) or ""
                 for i, page in enumerate(pdf.pages)]
        meta = pdf.metadata
    except ValueError:
        raise
    except Exception as exc:
        raise ValueError("无法读取 PDF，请检查文件是否完整。") from exc
    if not any(len(text.strip()) >= 15 for text in pages):
        raise ValueError("没有提取到可读文字，请对扫描版 PDF 执行 OCR 后再添加。")
    lines = []
    starts = []
    first_line = next(l.strip() for text in pages for l in text.splitlines() if l.strip())
    visual_title = max(title_candidates, key=lambda item: item[0])[1] if title_candidates else first_line
    title = (meta.title if meta else None) or visual_title or filename
    key = "pdf-" + hashlib.sha256(data).hexdigest()[:24]
    report = Report(paper=PaperMeta(id=key, title=str(title), authors=[meta.author] if meta and meta.author else [],
                                    arxiv_id=arxiv, main_file="PDF 提取文本", mode="structure"),
                    pipeline=PipelineInfo(version="pdf-1", generated_at=datetime.now(timezone.utc).isoformat(), llm_enabled=False))
    page_starts = []
    for page, text in enumerate(pages, 1):
        page_starts.append((len(lines), None, f"第 {page} 页"))
        lines.append(f"〔PDF 第 {page} 页〕")
        for line in text.splitlines():
            line = line.strip()
            match = HEADING.fullmatch(line)
            if match and not re.search(r"[.!?。]$",line) and not re.match(r"^\d+\s+\d",line):
                starts.append((len(lines), match[1], match[2] or match[3]))
            lines.append(line)
    if not starts:
        starts = page_starts
    elif starts[0][0] > 1:
        starts.insert(0, (0, None, "题名与前言"))
    source = report.paper.main_file
    report.sources[source] = "\n".join(lines)
    in_refs = False
    spans = []
    # Numbered bibliography entries can look like numbered section headings.
    for start, number, label in starts:
        if not in_refs:
            spans.append((start, number, label))
        if label.casefold() in BIB:
            in_refs = True
    for i, (start, number, label) in enumerate(spans):
        end = spans[i+1][0] if i+1 < len(spans) else len(lines)
        loc = Loc(file=source, line_start=start+1, line_end=end)
        id_ = f"sec-{i+1}"
        level = 1 + (number or "").count(".")
        parent = next((s.id for s in reversed(report.sections) if s.level < level), None)
        section = SectionInfo(id=id_, title=label, number=number, level=level, parent=parent, loc=loc)
        report.sections.append(section)
        body = "\n".join(lines[start:end])
        report.nodes.append(Node(id=id_, kind="section", display="章节", title=label, number=number,
                                 section_id=id_, order=i, loc=loc, statement=body, statement_chars=len(body)))
        if label.casefold() == "abstract":
            report.paper.abstract = " ".join(lines[start+1:end])[:4000]
        if label.casefold() in BIB:
            current = None
            for line in lines[start+1:end]:
                match = REFERENCE.match(line)
                if match:
                    current = match[1] or match[2]
                    report.citations[current] = Citation(key=current, number=int(current), text=match[3])
                elif current and not line.startswith("〔PDF"):
                    report.citations[current].text += " " + line
    for node in list(report.nodes):
        if node.title.casefold() in BIB:
            continue
        for n in dict.fromkeys(re.findall(r"\[(\d+)\]", node.statement)):
            citation = report.citations.get(n)
            if citation is None:
                continue
            if not citation.used_in:
                report.nodes.append(Node(id=f"ext-{n}", kind="external", display="文献", title=f"[{n}]",
                                         statement=citation.text or "", order=len(report.nodes)))
            citation.used_in.append(node.id)
            node.cites.append(n)
            report.edges.append(Edge(id=f"e-{len(report.edges)+1}", source=f"ext-{n}", target=node.id,
                                     kind="explicit", context="statement", via="cite",
                                     evidence=[Evidence(loc=node.loc, text=f"[{n}]")]))
    report.stats = {"sections":len(report.sections), "edges_explicit":len(report.edges)}
    return report
