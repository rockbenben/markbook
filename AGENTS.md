# AGENTS.md

写给在本仓库里工作的 AI agent(以及第一次上手的协作者):这里只有**怎么改**的硬信息——命令、边界、约定、坑。
产品是什么、能做什么看 [README.md](README.md);面向用户的操作说明在 [docs/](docs/)。

## 项目形态

一次构建、两种运行模式、同一套前端:

| | 服务端版 | 静态版(网页版) |
|---|---|---|
| 入口 | `server/index.ts`(Fastify + WS) | 纯静态文件,无后端 |
| 文件从哪来 | 本机文件系统(`CV_ROOT`) | 浏览器 File System Access 选的目录 / 单个文件 |
| 后端实现 | `client/src/api.ts` 的 `serverApi`(HTTP + WS) | `browserApi`(`client/src/backend/`) |
| 编辑 / 导出 | 全功能(含 EPUB) | 浏览器内编辑 + TXT / MD / HTML,无 EPUB |
| 用户设置 | 浏览器 localStorage,**服务端不落盘** | localStorage + IndexedDB 目录句柄 |
| 装成 App / 离线 | — | ✅ PWA(仅静态构建) |

构建期由 `vite.config.ts` 的 `define: __CV_STATIC__` 选择实现;运行时看 `api.mode`。
**UI 一律按能力位裁剪**(`api.canEdit` / `api.canExport` / `api.tidy` / `api.asset` / `api.browse`),不要在各处写死模式判断。

## 常用命令

```bash
npm install
npm run dev            # 并发:后端 tsx watch(5179) + Vite(5173),开发用这个
npm run dev:server     # 只起后端
npm run dev:client     # 只起前端
npm run build          # vite → dist/client;tsc 服务端类型检查;esbuild → dist/server/index.js
npm start              # node dist/server/index.js(需先 build)
npm run build:static   # → dist/static(相对 base,可放任意子路径)
npm test               # vitest run(server 用 node 环境、client 用 jsdom)
npm run test:watch
npx tsc -p tsconfig.json --noEmit        # 前端 + core + shared + tests
npx tsc -p tsconfig.server.json --noEmit # 服务端 + core + shared
```

**没有 lint / format 脚本**,也没装 ESLint / Prettier:风格靠阅读现有代码 + 两个 tsc + 测试守住。
代码里能看到的 `// eslint-disable-next-line` 是历史标记,不是可用的工具链。

## 目录与边界(重要)

- `core/`:浏览器与 Node **双端同构**的纯逻辑。禁止 import `node:*`、DOM、React;依赖只能是纯 JS 库(如 `yaml`)。
  新写的"两端都要用"的逻辑优先放这里,不要在 `client/` 和 `server/` 各写一份。
- `shared/types.ts`:两端唯一共享的类型来源(`Chapter` / `AppConfig` / `WSMessage` / 请求响应形态)。
- `server/`:仅 Node。绝不能被 `client/` import。
- `client/src/api.ts`:前端唯一后端抽象层,实现 `Backend` 接口(`client/src/backend/types.ts`)。
  **组件只调 `api.*`**,不直接 `fetch`、不直接碰 File System Access;`backend/` 里的实现也不许出现 `node:*`。
- `client/src/components/`、`store.ts`:UI 与状态(zustand)。文案一律 `t.xxx`,见下。
- `tests/`:vitest;分层对应 `tests/client`(jsdom)与 `tests/server`(node)。

## 数据与持久化

| 位置 | 键 | 内容 |
|---|---|---|
| localStorage | `cv-lang` | 界面语言(与阅读偏好分开存,换书不该重置语言) |
| localStorage | `cv-prefs` / `cv-reading` / `cv-prefs.immersive` / `cv-bookmarks` | 主题与视图、阅读样式、沉浸态、书签 id |
| localStorage | `cv-order:<root>` | 手动拖动排序(按书库隔离)**权威副本** |
| localStorage | `cv-browser-config` | 静态版的 root / 排序 / 标题来源 / 最近来源 |
| sessionStorage | `cv-token` | 访问令牌(URL `?token=` 写入) |
| IndexedDB | 目录 / 文件句柄 MRU | 静态版「最近打开」,最多 8 个 |

- **服务端不持久化用户配置**:root / 排序 / 标题来源由各浏览器连上后下发。不要加回"写服务端配置文件"的函数——那等于制造一份多人共用的隐藏状态。
  启动时只读一个可选的 `~/.chapter-viewer/config.json` 作引导默认值。
- 手动排序:localStorage 是权威,服务端只在**内存**持有当前顺序;WS `reorder` 消息同步给其它标签页 / 浏览器。
- 服务端同一时刻只服务**一个** root(单一索引 + 单一 watcher);多人不同库请用静态版。

## 约定

- **注释**:以中文为主;写"为什么 / 约束 / 平台差异 / 坑",不写复述代码的废话。改了行为就同步改对应注释——
  注释与实现冲突时按实现修正,这是本仓库的硬规矩(docs 同理)。
- **i18n**:`client/src` 里不许出现硬编码中文——`tests/client/noHardcodedText.test.ts` 会扫出来变红。
  新增 UI 文案要同时改 `i18n/types.ts` 契约 + `zh` / `zhTW` / `en` 三份,占位符写成 `{name}`。
  语言回退与缓存逻辑在 `i18n/index.ts`,改动前先读那里的注释。
- **样式**:类名以 `mb-*` 为主(还有较早的 `chapter-*` 与「更多」菜单的 `cv-*`);主题靠 `[data-theme]` / `[data-paper]`
  切换,配色优先走 `--mb-*` CSS 变量与 antd token(`App.tsx` 的 `BRAND_TOKEN` / `PAPER_THEME`),不要新起一套硬编码色值。
- **可访问性**:纯图标按钮必须有 `aria-label`;`aria-expanded` 标展开态;编辑器关闭后焦点要回到阅读区。
  页内跳转(如章内大纲)用 `<button>`,不要用无 `href` 的 `<a>` —— 后者没有链接角色、也不进 Tab 顺序。
- **测试**:client project 在 `test-setup.ts` 把界面语言钉死为中文,断言按中文文案写;换语言要先 `resetLangCache()`。
  修 bug 尽量补一个会红的回归用例(现有测试大多这么来的)。
- **提交信息**:Conventional Commits(`feat(editor): …` / `fix(recent): …` / `docs(usage): …` / `chore(static): …`),描述用英文短句,与现有历史一致。

## 改之前先看这些坑

1. **开发端口**:后端 `127.0.0.1:5179`,Vite 5173;代理目标在 `vite.config.ts` 里写死 IP(绕开 `localhost` 解析成 IPv6 的问题),别改回 `localhost`。
2. **打包产物**:`dist/server/index.js` 用 esbuild 打成单文件且 `--packages=external`,运行时依赖 `node_modules`。
   新依赖必须进 `dependencies`(只进 devDependencies 会在 `npm start` 时炸)。
3. **章节 id = base64url(相对根目录的 POSIX 路径)**,编解码在 `core/id.ts`,两端必须算出同一个值。改编码 = 全站书签 / 手动顺序 / 位置记忆一起失效。
4. **冲突检测靠 mtime**:写回要带 `baseMtime`,不能"先写后比";外部改动与本地编辑同时发生时要提示,不许静默覆盖。
5. **路径风格**:仓库内逻辑一律 POSIX `/`(`toRel` 负责转换),只有真正操作文件系统时才用 `path.sep`。
6. **`client/public/` 会被原样复制进产物根**:`edgeone.json`(CDN 缓存规则)、`robots.txt`、`sitemap.xml` 是有意存在的——SPA 回退会把不存在的路径伪装成 200,删了就是在骗爬虫。
   反过来,**打磨稿 `design-preview/` 只能留在仓库根**(dev 插件挂载),绝不能放进 `client/public`,否则会被构建发布出去。
7. **PWA 只在 `build:static` 挂载**,service worker 是 `autoUpdate`;入口 html / `sw.js` / `registerSW.js` / manifest 必须 `max-age=0` 才能可靠更新。
8. **`dist/`、`node_modules/`、`.claude/`、`design-preview/`、`.qoder*` 已在 .gitignore**,不要提交产物或本地草稿。
9. **首帧主题**:`client/index.html` 的 head 内联脚本会先按 `cv-prefs.theme` + `cv-reading.paper` 写
   `data-theme` / `data-paper`(否则深色用户刷新会白闪)。改 `App.tsx` 里 `PAPER_THEME` 的
   「背景 → 明暗」映射时必须同步改它,否则首帧与挂载后的底色会不一致。

## 提交前验证

注释 / 文档类改动:

```bash
npx tsc -p tsconfig.json --noEmit
npx tsc -p tsconfig.server.json --noEmit
npm test
```

改到构建 / 依赖 / PWA / 静态部署时再加:

```bash
npm run build          # 同时验证服务端打包
npm run build:static   # 验证静态产物与 service worker
```

## 文档地图

- `README.md` / `README.en.md`:**必须事实一致**(不是逐字对译)。改一边的能力 / 限制 / 命令,另一边同步。
- `docs/USAGE.md` 阅读 / 编辑 / 搜索 / 导出 / 设置;`docs/DEPLOY.md` 两种模式、对外部署安全、静态缓存规则;
  `docs/CONFIGURATION.md` 设置存哪、环境变量、排序与忽略规则;`docs/FORMATS.md` 标题 / 卷 / 章识别与自然排序。
- 截图:`docs/screenshot.png`(中文)、`docs/screenshot-en.png`(英文)。两张都取自**当前构建的内置示例**,可以复现:
  `npm run build:static` → 本地起静态服务 → 空库首屏点「试读示例」→ **1280×640** 视口截图(宽高比 2.0:首屏图越横,正文越早进入视野;等「已以只读方式打开」提示消失再拍)。
  社交预览稿 `docs/social-card.html`(重新生成命令写在文件头注释里,输出 `client/public/social-card.png`)。
- 文档里的按钮位置、快捷键、环境变量默认值、localStorage 键名都是**可验证断言**:改 UI 时顺手核对,别让文档腐烂。

## 已知遗留问题(2026-11 审计实测,尚未修)

改这些之前先补一个会红的回归用例。文档按**当前实现**描述,不把这些写成特性。

1. **单文件模式的卷标题文本会丢**:`core/splitFile.ts` 中卷标题行不生成 Section——首个卷标题到首章之间的正文在阅读视图里看不到;后续卷的「卷标题行 + 卷序文字」会被并入上一章正文。
2. **单文件 `.txt` 新建章节可能静默消失**:标题超过 40 字或含「。」时,兜底生成的「第N章 标题」同样过不了 `passesNovelHeadingGuard`,append 后 rebuild 识别不到。
3. **`.txt` 带 `#` 装饰的章节标题会在正文里重复**:`stripLeadingTitle` 按整行比较,`# 第一章` ≠ 标题 `第一章`。
4. **`titleSource=filename` 下重命名只改标题行**:界面标题取自文件名,改名后看起来没变(`server/store.ts` 与 `client/src/backend/browser.ts` 两处都走 `rewriteHeadingTitle`)。
5. **网页版不读 `ignore`**:只跳过 `.` 隐藏项;选含 `node_modules` 的项目目录会把里面的 `.md` 一并收进来。
6. **Windows 下 `isWithinBase` 可能误拒**:`server/paths.ts` 用字符串 `===` 判「base 本身」,盘符大小写不同时返回 false。
7. **目录名带点时导出书名被截**:`server/routes.ts` 对目录也执行 `basename.replace(/\.[^.]+$/, '')`(注释只提单文件去扩展名)。
8. 其他:`server/config.ts` 的 `pushRecentRoot` / `RECENT_ROOTS_CAP` 生产代码已无调用(客户端另有一份);`server/paths.ts` re-export 的 `decodeId` 无人使用;i18n 表里留有重构后的孤儿键(`sourceIntro` / `openSettings` / `toggleTheme` 等,清理需三语同步)。
