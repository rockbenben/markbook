# MarkBook

> Turn loose `.md` / `.txt` files into one searchable, editable book — fully local.

[![License: MIT](https://img.shields.io/badge/license-MIT-green)](LICENSE) [![365 Open Source Plan #011](https://img.shields.io/badge/365%20Open%20Source%20Plan-%23011-1f6feb)](https://github.com/rockbenben/365opensource)

**[▶ Try it in your browser](https://markbook.newzone.top/)** · [⬇ Run it locally](#run-it-locally) · [简体中文](README.md)

![MarkBook: contents on the left, continuous text on the right](docs/screenshot-en.png)

Do you have a pile of loose text on disk — a few hundred `chapter-NNN.md` files, or a multi-megabyte `.txt` you downloaded? MarkBook turns it into one continuous book to read; when you spot something worth fixing, you edit it in place and it writes back to the file. It isn't trying to replace your editor. It does one thing thoroughly: **make that pile of text comfortable to read.**

Novels, technical manuals, notes, research material — anything you'd rather read as a book.

## Supported

| Aspect | Support |
|---|---|
| Runs on | Web version: a current Chrome, Edge, Firefox or Safari. Server version: Windows / macOS / Linux with Node 20.19+ |
| File formats | `.md` (YAML frontmatter included), `.txt` |
| What you open | A folder (top-level subfolder = volume, file = chapter), or one large file (split by headings) |
| Headings | `#` / `##`, `Chapter X`, `第X章`, `1.1`, Setext underlines… ([full rules](docs/FORMATS.md)) |
| Editing in place | Chrome / Edge (File System Access); other browsers read-only |
| Export | TXT / Markdown / HTML / EPUB; PDF via the browser's print dialog |
| UI languages | Simplified Chinese, Traditional Chinese, English (follows the browser; pinnable in Settings) |

## What it does

- **📚 Gather / split** — loose files become one continuous scroll; a large file is split into chapters by heading
- **🎨 Comfortable reading** — size, leading, page width and indent all adjustable, sepia / parchment / night backgrounds, smooth at thousands of chapters
- **🧭 Findable** — contents grouped by volume and following your scroll; full-text search with CJK segmentation and hit highlighting
- **✏️ Fix as you read** — edit in place, replace across chapters to rename a character, clean garbled lines from downloaded text in one click
- **📤 Take it with you** — export whole or by volume, straight into Kindle or a phone reader

Feature-by-feature detail in the [usage guide](docs/USAGE.md).

## Thirty seconds to your first page

1. Open **[markbook.newzone.top](https://markbook.newzone.top/)**
2. Click "Open folder" and pick the directory holding your novel or notes — or pick one large `.txt`
3. Start reading: contents on the left, `Space` to page, search to jump anywhere

> [!TIP]
> Everything happens in your own browser and on your own machine: no upload, no account, no network. Reading a local folder from the web version uses the browser's own File System Access API — your files never leave the computer.

## Run it locally

The web version is enough day to day. Run the server version when you want it resident on your machine, with external file changes syncing live:

```bash
npm install && npm run build
CV_ROOT=/path/to/library npm start    # single process, opens your browser
# Windows PowerShell: $env:CV_ROOT='D:\novels'; npm start
```

| Aspect | Server version | Web version (static) |
|---|---|---|
| Where files come from | Local filesystem | The folder you pick in your browser |
| External changes sync live | ✅ | Manual "Refresh" |
| Installable / offline (PWA) | — | ✅ |
| EPUB export | ✅ | — |
| Best for | Living on your own machine | Opening a page and going |

Self-hosting, access tokens and directory sandboxing are covered in the [deployment guide](docs/DEPLOY.md).

## Limitations

- Editing in place needs File System Access — Firefox and Safari get a read-only web version
- EPUB export is server-version only; on the web, use HTML or print to PDF
- CJK search segmentation needs a recent environment: a current browser, or Node 20.19+ on the server

## Documentation

| Document | Contents |
|---|---|
| [Usage](docs/USAGE.md) | Reading, editing, search, export, settings |
| [Deployment](docs/DEPLOY.md) | Server vs web version, securing a public deployment, PWA |
| [Configuration](docs/CONFIGURATION.md) | Where settings live, environment variables, sorting and ignore rules |
| [Formats](docs/FORMATS.md) | Heading / volume / chapter / numbering detection, natural sort |

## Contributing

Issues and pull requests welcome. Node 20.19+, `npm install` → `npm run dev` to get running, `npm test` and both type checks before you push; dev conventions and troubleshooting live in [AGENTS.md](AGENTS.md).

## About the 365 Open Source Plan

Project **#011** of the [365 Open Source Plan](https://github.com/rockbenben/365opensource) — one person + AI, 300+ open-source projects in a year.

[Submit your idea →](https://365.aishort.top/) · [Discord](https://discord.gg/PZTQfJ4GjX) · [Telegram](https://t.me/aishort_top)
