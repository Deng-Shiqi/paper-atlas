"""Paper Atlas local reader and analysis API. Run after npm run build."""
import argparse
import json
import os
import re
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from tempfile import NamedTemporaryFile
from urllib.error import URLError
from urllib.parse import unquote, urlsplit
from urllib.request import Request, urlopen

from library import DATA, catalogue, write_json
from reader.hjfy import translation
from reader.pdf import extract_pdf
from reader.page_translation import page_translation
from reader.study import complete, notes

ROOT = Path(__file__).resolve().parent
STORE = Path(os.environ.get("ATLAS_LIBRARY", ROOT / ".atlas-library")).resolve()
LIMIT = 40 * 1024 * 1024
SAVE = threading.Lock()
ARXIV = re.compile(r"(?:\d{4}\.\d{4,5}|[a-z-]+(?:\.[A-Z]{2})?/\d{7})(?:v\d+)?", re.I)


def download(link):
    url = urlsplit(link.strip())
    if url.scheme:
        if url.scheme not in ("http","https") or url.hostname not in ("arxiv.org","www.arxiv.org"):
            raise ValueError("链接模式支持 arXiv 论文。其他来源请上传 PDF。")
        match = re.fullmatch(r"/(?:abs|pdf|html)/(.+?)(?:\.pdf)?/?", url.path)
        aid = match[1] if match else ""
    else:
        aid = link.strip().removeprefix("arXiv:")
    if not ARXIV.fullmatch(aid):
        raise ValueError("请填写有效的 arXiv 链接或编号。")
    try:
        with urlopen(Request("https://arxiv.org/pdf/" + aid, headers={"User-Agent":"PaperAtlas/1.0"}),timeout=45) as response:
            data = response.read(LIMIT+1)
    except (URLError, TimeoutError, OSError) as exc:
        raise ValueError("未能从 arXiv 下载 PDF，请检查网络或直接上传文件。") from exc
    if len(data)>LIMIT:
        raise ValueError("PDF 超过 40 MB。")
    return data, aid


def page_source(paper_id):
    """Use the shelf's original file or cache the arXiv copy on first use."""
    from pypdf import PdfReader
    if not isinstance(paper_id, str) or not re.fullmatch(r"[a-zA-Z0-9_-]{1,160}", paper_id):
        raise ValueError("无效的论文编号")
    cached = STORE/"page-index"/(paper_id+".json")
    pdf = STORE/"originals"/(paper_id+".pdf")
    if pdf.is_file() and cached.is_file():
        return json.loads(cached.read_text())
    if not pdf.is_file():
        book = next((p for p in json.loads((STORE/"index.json").read_text()) if p["id"] == paper_id), None)
        if not book or not book.get("arxiv"):
            raise ValueError("书架中没有这篇论文的原版 PDF，可继续使用章节文本。")
        data, _ = download(book["arxiv"])
        if not data.startswith(b"%PDF-"):
            raise ValueError("arXiv 暂未返回可用的 PDF。")
        with NamedTemporaryFile(dir=pdf.parent,delete=False) as f:
            f.write(data)
        Path(f.name).replace(pdf)
    with pdf.open("rb") as stream:
        reader = PdfReader(stream)
        pages = [page.extract_text() or "" for page in reader.pages]
    result = {"url":"/data/originals/"+pdf.name, "pages":pages}
    cached.parent.mkdir(exist_ok=True)
    write_json(cached,result)
    return result


class Handler(SimpleHTTPRequestHandler):
    def __init__(self,*args,**kwargs):
        super().__init__(*args,directory=str(ROOT/"dist"),**kwargs)

    def translate_path(self,path):
        base = Path(super().translate_path(path))
        parts = base.relative_to(ROOT/"dist").parts
        if parts[:1] == ("data",) and (parts[1:2] in (("papers",), ("originals",), ("translations",)) or parts[1:] == ("index.json",)):
            local = STORE.joinpath(*parts[1:])
            if local.is_file():
                return str(local)
            return str(DATA.joinpath(*parts[1:]))
        return str(base)

    def list_directory(self,path):
        self.send_error(404)
        return None

    def end_headers(self):
        self.send_header("Cache-Control","no-store")
        super().end_headers()

    def reply(self,status,value):
        body = json.dumps(value,ensure_ascii=False).encode()
        self.send_response(status)
        self.send_header("Content-Type","application/json; charset=utf-8")
        self.send_header("Content-Length",str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path == "/api/status":
            return self.reply(200, {"service": "paper-atlas", "study": True})
        return super().do_GET()

    def do_POST(self):
        if self.path not in ("/api/analyze", "/api/notes", "/api/model", "/api/pages", "/api/hjfy", "/api/page-translation"):
            return self.reply(404,{"error":"未知接口"})
        origin = self.headers.get("Origin")
        if origin and urlsplit(origin).netloc != self.headers.get("Host"):
            return self.reply(403,{"error":"请从本机阅读器提交"})
        try:
            length = int(self.headers.get("Content-Length",0))
            if self.path in ("/api/notes", "/api/model", "/api/pages", "/api/hjfy", "/api/page-translation"):
                if (self.headers.get_content_type() != "application/json" or not 0 < length <= 512000
                    or urlsplit("//"+self.headers.get("Host","")).hostname not in {"localhost","127.0.0.1","::1"}):
                    return self.reply(400,{"error":"请通过本机服务提交 JSON 请求"})
                data = json.loads(self.rfile.read(length))
                if not isinstance(data,dict):
                    raise ValueError("请求格式不正确")
                if self.path == "/api/page-translation":
                    source = page_source(data.get("paper"))
                    return self.reply(200,page_translation(STORE,data,source["pages"]))
                if self.path == "/api/hjfy":
                    aid = data.get("arxiv")
                    if not isinstance(aid,str) or not ARXIV.fullmatch(aid):
                        raise ValueError("缺少有效的 arXiv 编号。")
                    return self.reply(200,translation(STORE,aid))
                if self.path == "/api/pages":
                    return self.reply(200,page_source(data.get("paper")))
                result = notes(STORE,data) if self.path == "/api/notes" else complete(data)
                return self.reply(200,result)
            if not 0 < length <= LIMIT:
                raise ValueError("请选择不超过 40 MB 的 PDF，或输入论文链接。")
            media = self.headers.get_content_type()
            if media not in ("application/json","application/pdf"):
                raise ValueError("支持 PDF 文件或 arXiv 链接。")
            payload = self.rfile.read(length)
            aid = None
            if media == "application/json":
                req = json.loads(payload)
                if not isinstance(req,dict) or not isinstance(req.get("link"),str):
                    raise ValueError("请填写论文链接。")
                payload, aid = download(req["link"])
            name = unquote(self.headers.get("X-Paper-Name","paper.pdf"))
            report = extract_pdf(payload,name,aid)
            key = report.paper.id
            with SAVE:
                path = STORE/"papers"/(key+".json")
                if not path.exists() or aid:
                    write_json(path,report.model_dump(mode="json"))
                pdf = STORE/"originals"/(key+".pdf")
                if not pdf.exists():
                    with NamedTemporaryFile(dir=pdf.parent,delete=False) as f:
                        f.write(payload)
                    Path(f.name).replace(pdf)
                catalogue(STORE)
            self.reply(200,{"id":key})
        except (ValueError,TypeError) as exc:
            self.reply(422,{"error":str(exc)})
        except Exception:
            self.log_error("analysis failed")
            self.reply(500,{"error":"分析失败，请检查服务日志和磁盘空间。"})


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--port",type=int,default=4178)
    args = parser.parse_args()
    for folder in ("papers","originals"):
        (STORE/folder).mkdir(parents=True,exist_ok=True)
    catalogue(STORE)
    ThreadingHTTPServer(("127.0.0.1",args.port),Handler).serve_forever()
