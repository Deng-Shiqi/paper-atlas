"""Read the translation PDF supplied by HJFY under its current access scope."""
import io
import json
from pathlib import Path
from tempfile import NamedTemporaryFile
from urllib.error import URLError
from urllib.parse import quote, urlsplit
from urllib.request import urlopen

from pypdf import PdfReader


def translation(store, aid):
    try:
        with urlopen("https://hjfy.top/api/arxivFiles/" + quote(aid, safe=""), timeout=18) as response:
            meta = json.loads(response.read(512_000)).get("data") or {}
        resolved = meta.get("id", "")
        if resolved != aid and not (resolved.startswith(aid+"v") and resolved[len(aid)+1:].isdigit()):
            raise ValueError("没有找到与该 arXiv 版本匹配的幻觉译文。")
        url = meta.get("zhCN")
        if not url:
            raise ValueError("幻觉翻译暂未提供这篇论文的译文。")
        host = urlsplit(url).hostname or ""
        if urlsplit(url).scheme != "https" or not (host=="hjfy.top" or host.endswith(".hjfy.top") or host.startswith("hjfy-files.") and host.endswith(".aliyuncs.com")):
            raise ValueError("译文文件地址暂不支持。")
        preview = bool(meta.get("isPreview") or meta.get("canReadFullPdf") is False or ".preview.pdf" in urlsplit(url).path)
        limit = int(meta.get("previewPageLimit") or 0) if preview else 0
        if preview and limit < 1:
            raise ValueError("当前账户没有可用译文页。")
        import hashlib
        name = hashlib.sha256((resolved+str(preview)+str(limit)+urlsplit(url).path).encode()).hexdigest()[:32]+".pdf"
        folder = store/"translations"
        folder.mkdir(exist_ok=True)
        path = folder/name
        if not path.is_file():
            with urlopen(url,timeout=40) as response:
                data = response.read(60*1024*1024+1)
            if len(data)>60*1024*1024 or not data.startswith(b"%PDF-"):
                raise ValueError("服务未返回可读取的译文 PDF。")
            count = len(PdfReader(io.BytesIO(data)).pages)
            with NamedTemporaryFile(dir=folder,delete=False) as output:
                output.write(data)
            Path(output.name).replace(path)
        else:
            with path.open("rb") as handle:
                count = len(PdfReader(handle).pages)
        return {"url":"/data/translations/"+name, "available":min(count,limit) if preview else count,
                "total":meta.get("translatedPageCount") or count,"preview":preview}
    except (URLError,OSError,TimeoutError) as exc:
        raise ValueError("幻觉翻译连接失败，请稍后重试。") from exc
