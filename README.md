# MarkBook · 文集

> 把散落的 `.md` / `.txt` 拼成能读、能搜、能改的一本书，纯本地。

[![License: MIT](https://img.shields.io/badge/license-MIT-green)](LICENSE) [![365 开源计划 #011](https://img.shields.io/badge/365%20%E5%BC%80%E6%BA%90%E8%AE%A1%E5%88%92-%23011-1f6feb)](https://github.com/rockbenben/365opensource)

**[▶ 在线体验](https://markbook.newzone.top/)** · [⬇ 本地部署](#本地部署) · [English](README.en.md)

![MarkBook：左侧目录、右侧连续滚动的正文](docs/screenshot.png)

你电脑里是不是有一坨散落的文本——几百个 `第NNN章.md`，或一个几兆的下载网文 `.txt`？MarkBook 把它们变成一本连续的书来读；读到哪里不顺眼，就地改完写回原文件。它不跟专业编辑器抢活，只把一件事做透：**让那堆文本变得能舒服地读。**

网文、技术手册、笔记、研究资料——任何想当成一本书来读的东西都适用。

## 支持范围

| 方面 | 支持 |
|---|---|
| 运行环境 | 网页版：新版 Chrome / Edge / Firefox / Safari；服务端版：Windows / macOS / Linux，Node 20.19+ |
| 文件格式 | `.md`（含 YAML frontmatter）、`.txt` |
| 打开对象 | 一个文件夹（顶层子目录 = 卷、文件 = 章），或一个大文件（按标题自动切章） |
| 章节标题 | `#` / `##`、`第X章`、`一、`、`1.1`、Setext 下划线……（[完整规则](docs/FORMATS.md)） |
| 就地编辑 | Chrome / Edge（File System Access）；其它浏览器只读 |
| 导出 | TXT / Markdown / HTML / EPUB；PDF 走浏览器打印 |
| 界面语言 | 简体中文 / 繁体中文 / English（跟随浏览器，设置里可钉死） |

## 能做什么

- **📚 聚合 / 拆分** —— 散文件拼成一页连续长文，大文件按标题自动切章
- **🎨 舒服地读** —— 字号 / 行距 / 页宽 / 缩进随手调，护眼 / 羊皮纸 / 夜间背景，几千章也流畅
- **🧭 找得到** —— 目录按卷分组、跟随滚动；全文搜索带中文分词，跳转后高亮命中
- **✏️ 顺手改** —— 就地编辑、跨章查找替换统一称谓、一键清理下载文本的乱码与重复行
- **📤 带得走** —— 整本或按卷导出，送进 Kindle 或手机阅读器

逐项说明见 [使用指南](docs/USAGE.md)。

## 三十秒用上

1. 打开 **[markbook.newzone.top](https://markbook.newzone.top/)**
2. 点「打开文件夹」，选你放小说或笔记的目录——或直接选一个大 `.txt`
3. 开始读：左侧是自动生成的目录，`空格` 翻页，搜索框直达任何一句

> [!TIP]
> 一切都在你自己的浏览器和机器里完成：不上传、不联网、不注册。网页版读本地文件夹用的是浏览器自带的 File System Access，文件不出电脑。

## 本地部署

网页版够日常用。想让它常驻本机、外部改动实时同步，跑服务端版：

```bash
npm install && npm run build
CV_ROOT=/path/to/library npm start    # 单进程启动，自动打开浏览器
# Windows PowerShell：$env:CV_ROOT='D:\我的小说'; npm start
```

| 方面 | 服务端版 | 网页版（纯静态） |
|---|---|---|
| 文件从哪来 | 本机文件系统 | 你浏览器里选的文件夹 |
| 外部改动实时同步 | ✅ | 手动「刷新」重读 |
| 可安装 / 离线（PWA） | — | ✅ |
| EPUB 导出 | ✅ | — |
| 适合 | 自己机器上常驻 | 打开网页就用 |

部署到自己服务器、令牌与目录沙箱见 [部署指南](docs/DEPLOY.md)。

## 限制

- 就地编辑依赖 File System Access，Firefox / Safari 打开网页版只读
- EPUB 导出仅服务端版有；网页版请用 HTML，或走浏览器打印出 PDF
- 搜索的中文分词需要较新环境：网页版要新版浏览器，服务端版要 Node 20.19+

## 文档

| 文档 | 内容 |
|---|---|
| [使用指南](docs/USAGE.md) | 阅读、编辑、搜索、导出、设置逐项说明 |
| [部署](docs/DEPLOY.md) | 服务端版 vs 网页版、对外部署安全、PWA |
| [配置](docs/CONFIGURATION.md) | 设置存哪、环境变量、排序与忽略规则 |
| [支持的格式](docs/FORMATS.md) | 标题 / 卷 / 章 / 编号识别规则、自然排序 |

## 贡献

欢迎 Issue 与 Pull Request。环境 Node 20.19+，`npm install` → `npm run dev` 跑通，提交前过 `npm test` 与两个类型检查；开发约定与排障见 [AGENTS.md](AGENTS.md)。

## 关于 365 开源计划

[365 开源计划](https://github.com/rockbenben/365opensource) 的第 **#011** 个项目——一个人 + AI，一年 300+ 个开源项目。

[提交你的需求 →](https://365.aishort.top/) · [Discord](https://discord.gg/PZTQfJ4GjX) · [Telegram](https://t.me/aishort_top)
