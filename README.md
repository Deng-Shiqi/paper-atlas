# Paper Atlas · 论文阅读室

独立的本地论文阅读产品。书架内置四篇带导读的论文，包括 *Attention Is All You Need* 和三篇量子电路合成论文。首页提供书架搜索和添加论文。打开精读后，书架会在当前浏览器中按论文记录上次查看的原版 PDF 页码。在书架列表选中论文，阅读桌会显示其精读、图谱和笔记入口；点击「继续读第 N 页」可直接返回该页。

## 项目展示

读论文时，一个好问题常常散落在某页的空白处。Paper Atlas 把论文图谱、逐页中英对照和带出处的问答放在同一张阅读桌上。摘下原文，写下心得，就能带走一份随时翻回原页的笔记。

[离线 HTML 演示](public/demo.html) · [项目说明 PDF](showcase/Paper-Atlas-项目说明.pdf) · [宣传展示图](showcase)

HTML 文件下载后可直接用浏览器打开，也可在本机服务运行时访问 [/demo.html](http://127.0.0.1:4178/demo.html)。演示内置了三个原文片段及对应的译文和问答，可翻页、保存心得、下载 Markdown。

## 本地启动

首次启动需要 Node.js 22.12 或更新版本、npm、Python 3.13 或更新版本，以及 uv。在项目目录执行：

```sh
npm ci
npm run build
uv run python server.py
```

打开 http://127.0.0.1:4178 。日常使用只需最后一条命令。前端开发时可另开终端执行 `npm run dev`，开发服务器将数据和分析请求转发到 4178。

## 实时添加论文

首页点击「添加论文」，上传文字版 PDF，或输入 arXiv 摘要页、PDF 链接或编号。服务即时提取正文、章节和可识别的编号书目，生成阅读视图并加入本地书架。识别不到章节时会按页建立大纲。单篇上限为 40 MB、500 页；扫描件需先 OCR。链接下载需要联网，上传 PDF 可离线分析。原始 PDF 可从书架重新打开。

分析接口为 `POST /api/analyze`。上传时使用 `Content-Type: application/pdf` 和二进制正文；链接模式使用 JSON `{"link":"https://arxiv.org/abs/1706.03762"}`。成功返回报告 ID。原件与报告保存在忽略提交的 `.atlas-library/`，重启后保留。可设置环境变量 `ATLAS_LIBRARY` 指定个人数据目录。此版本使用本地文本解析，识别结果取决于 PDF 的文字层及排版。

## 阅读视图

- 思维导图显示导读提取的概念层级。点击带链接的条目可查看章节、论断或图表。没有预生成导读时从章节和关键条目建立大纲。
- 全文流程图按作者的章节顺序展示全文，有中文导读的章节可与原文行号对照。全文依赖图则按前置关系连接定义、结果、证明及图表，使用图例区分明确引用、推断和符号依赖。
- 选中图中的条目可查看陈述、证据和符号，并设为阅读目标。阅读路径展示达到目标所需的前置条目。

## 从命令行导入 LaTeX 工程

在项目目录中，用 Python 3.13 或更新版本和 uv 运行以下命令。参数是含主 .tex 文件的本地工程目录，可包含子文件和参考文献。可选参数 `--arxiv 1212.0506` 用于馆内匹配。

```sh
uv run python library.py "/path/to/latex-project"
npm run build
```

导入会提取章节、公式、符号、证明、引文和源文件位置，书架会随之更新。更新后重启分析服务以重建合并书架。新导入论文使用结构化大纲；内置论文附带原项目已生成的中文导读。PDF 链接打开 arXiv 原版，网页入口另支持 PDF 与 arXiv。

## 原项目拆分与产品参考

从用户提供的本地 Paper Checkup 源码提取了 reader/latex、reader/analysis 里的结构解析、引文、符号和依赖构建逻辑，保留了前端的 MindMap、GraphPanel、ReadingPathPanel、SourceViewer、FigureView 与数学排版组件。新写的书架、章节流程和引文目录共用同一份论文报告。运行时不需要原项目目录、审稿服务或模型密钥。

- 阅读时查看符号定义与上下文，参考 [ScholarPhi](https://github.com/allenai/scholarphi)。
- 阅读导读时保留原文公式与原版入口，参考 [PDFMathTranslate](https://github.com/PDFMathTranslate/PDFMathTranslate) 的双语对照思路。逐页 API 翻译可继续处理整篇论文。
- 从解读回到可核对的证据，参考 [PaperQA](https://github.com/Future-House/paper-qa) 的带引用回答设计。精读问答保留本次发送给模型的原文片段位置。

## 精读、问答与笔记

从图谱导航的「精读」或书架卡片进入，按章节和段落阅读。启用「中英对照」后点击「翻译本段」调用自己的模型，原文和中文译文并排显示。API 设置填写兼容 Chat Completions 的 Base URL（例如服务商提供的、以 /v1 结尾的地址）、模型名和密钥。本地免密模型可以留空密钥。远端服务使用 HTTPS，本地模型可使用 localhost 的 HTTP 地址。

段落问答将当前段落、选区及最多三段关键词匹配的相关原文发送到配置的服务。回答下的编号可返回所提供的段落。勾选问题或解答后可摘入笔记，也可以在正文、译文、问题或答案中划选一部分文字，补充心得后保存。书架中的「书架笔记」按论文、章节和段落顺序展示摘录，可编辑心得和返回原文。笔记存储于本地书架目录中的 SQLite 数据库。问答历史和章节译文在本次精读页面内保留，需要长期保存的内容可加入笔记。原版 PDF 的逐页 API 译文会另行持久保存。API 密钥仅在内存中保留。

精读的批注摘录与章节组织参考 [Zotero Reader](https://github.com/zotero/reader) 和 [Zotero Better Notes](https://github.com/windingwind/zotero-better-notes)，回答附原文片段参考 [PaperQA](https://github.com/Future-House/paper-qa)，双语对照参考 [PDFMathTranslate](https://github.com/PDFMathTranslate/PDFMathTranslate)。

### 按原版页码精读

精读默认打开原版 PDF，可翻页、跳页、缩放和划选原文。上传文件使用本地原件，已有 arXiv 编号的内置论文首次打开时下载并缓存原件。PDF.js 在浏览器渲染原始版面，当前页的文字层用于按页翻译和提问。「章节文本」可继续阅读原有段落，旧笔记仍按原段落定位。新建页笔记使用 PDF 页码定位。

点击「幻觉翻译」在精读页内并排查看原版和译版 PDF。服务按论文的 arXiv 编号和可识别的版本获取公开译本；每次翻动原文，右栏随之翻页。译本重新排版时，可以在右栏校准译文页码，之后按校准偏移继续联动。公开预览会标明可读页数；超出范围或没有译本时，可在右栏切到「我的 API」翻译当前原文页。alphaXiv 和 Google Scholar 保留论文资源入口。

两侧 PDF 均可用触控板或触屏双指连续缩放、平移，点击「复位」恢复初始宽度。译文获取参考 [HJFY 分屏阅读器](https://github.com/Infinity4B/zotero-hjfy-split-reader)，论文资源入口参考 [vibe-reader](https://github.com/XBsleepy/vibe-reader)。

**用自己的 API 翻译整篇。** 在精读页打开「API 设置」填写模型信息，再选「中英对照 → 我的 API → 翻译全文」。应用依次读取原版 PDF 各页的文字层，较长的页分块调用模型；图像页缺少文字层时会计入跳过页数。完成一页即将译文按论文、页码和原文内容指纹保存在个人书架的 SQLite 数据库。可在翻译中翻页，也可以暂停；离开该翻译面板会停止排入新页，正在请求的页仍会保存。重新进入后可阅读已保存页，或点击「继续翻译全文」处理剩余页。模型额度和费用取决于自己的服务商。

### 笔记书架

从顶部「笔记书架」浏览全部馆藏及各篇笔记数，也可从首页选中论文的「书架笔记」直接打开该篇。搜索框同时检索题名、作者、摘录和心得。阅读区按来源位置展示笔记，保留问答证据链接；点击来源可回到 PDF 页或章节段落，点击「···」可编辑心得或删除笔记。此视图和精读侧栏共用本地书架的笔记数据库。按出处整理参考 [Zotero Better Notes](https://github.com/windingwind/zotero-better-notes)，检索批注并回到原位置参考 [Sioyek](https://github.com/ahrm/sioyek)。

在笔记书架选中论文，点击「导出 Markdown」即可下载该篇的全部已保存笔记。PDF 摘录按页码排列，章节笔记按原文章节和段落排列。每条笔记附有原文位置，问答另保留各条证据的位置。打开本地 Paper Atlas 后，点击文件中的位置链接可回到精读页。书架搜索只影响屏幕显示，导出范围始终是所选论文。
