// 纯静态(浏览器)后端:无服务端,数据全在浏览器内。文件经 File System Access API 选目录 /
// 选文件读写,或上传降级(只读);配置存 localStorage。支持目录模式(每文件一章)与单文件
// 模式(一个大文件按标题拆章)。无跨进程实时监听;突变后用合成 reset 通知 UI 刷新。
import type { Chapter, RawResponse, SearchHit, ReplaceResult, AppConfig } from '../../../shared/types'
import type { Backend, BrowseResult, RecentSource, SubscribeHandlers } from './types'
import { BrowserStore, type FileEntry } from './browserStore'
import { BrowserSingleFileStore } from './singleFileStore'
import {
  readDirectory, supportsFsAccess, filesToEntries, uploadFolderName, isTextFile,
  writeFileAt, deleteEntryAt, statMtimeAt,
  readFileHandle, writeFileHandle,
  type DirHandleLike, type WritableDirHandleLike, type FileHandleRW,
} from './fsAccess'
import { loadBrowserConfig, saveBrowserConfig } from './browserConfig'
import { clearLegacyRecents, loadRecents, saveRecent, removeRecent, saveUploadSnapshot, loadUploadSnapshot, clearUploadSnapshot, type RecentEntry } from './idbHandle'
import { safeBaseName, uniqueName, renameFileTarget, rewriteHeadingTitle } from '../../../core/naming'
import { escapeRegExp, countMatches } from '../../../core/regex'
import { tidyText, type TidyOptions } from '../../../core/tidy'
import { TABLES, loadLang, fmt } from '../i18n'
import { SAMPLE_BOOK } from '../i18n/sample'

type RootHandle = DirHandleLike & WritableDirHandleLike

// 失败形状与服务端一致:带**错误码**的 body,界面才能按当前语言给出说明
// (只有 message 时客户端只能回落到一句笼统的「操作失败」)。
const conflict = (diskMtime: number) =>
  Object.assign(new Error('conflict'), { status: 409, body: { diskMtime, error: 'conflict', message: TABLES[loadLang()].diskChangedRejected } })
const badRequest = (error: string, message: string, detail?: string) =>
  Object.assign(new Error(message), { status: 400, body: { error, message, detail } })
// 当前模式不支持的操作:同样带**错误码**的 body —— 界面才能按当前语言给出说明
// (没有码时客户端只能回落到一句笼统的「浏览失败」,把「静态模式不支持」说没了)。
const unsupported = (error: string, message: string) =>
  Object.assign(new Error(message), { body: { error, message } })

function requireTextEntries(entries: FileEntry[]): void {
  if (!entries.length) throw badRequest('no_text_files', TABLES[loadLang()].noTextFiles)
}

function requireTextFile(name: string): void {
  if (!isTextFile(name)) throw badRequest('unsupported_text_file', TABLES[loadLang()].unsupportedTextFile)
}

function rememberRecent(handle: unknown, name: string, kind: string, previousKey?: string): void {
  void saveRecent(handle, name, kind, previousKey).catch((error) => {
    console.warn('[MarkBook] Could not save recent source', error)
  })
}

export class BrowserBackend implements Backend {
  readonly mode = 'browser' as const
  readonly canExport = true
  readonly canBrowsePaths = false

  // 目录模式
  private store = new BrowserStore()
  private entries: FileEntry[] = []
  private dirHandle: RootHandle | null = null
  // 单文件模式(非 null 时生效)
  private single: BrowserSingleFileStore | null = null
  private fileHandle: FileHandleRW | null = null
  private fileName = ''
  private fileMtime = 0

  private manualOrder: string[] = []
  private handlers: SubscribeHandlers | null = null
  // 一旦用户选定来源，本页启动时发起的恢复就不能再切换书库。
  private readonly restoreController = new AbortController()
  // 各入口可能持有不同批次的列表。把展示条目绑定到当时的句柄，点击时不必重读 IndexedDB。
  private readonly recentEntries = new WeakMap<RecentSource, RecentEntry>()

  // 持有可写句柄(目录或文件)才可编辑;上传降级只读。
  get canEdit(): boolean { return this.dirHandle !== null || this.fileHandle !== null }

  /** 当前生效的只读视图(单文件优先)。 */
  private active(): { list(): Chapter[]; raw(id: string): RawResponse; search(q: string): SearchHit[] } {
    return this.single ?? this.store
  }

  // ── 载入 ──
  /** 目录模式载入(pickRoot / 测试共用)。 */
  loadEntries(handle: RootHandle | null, entries: FileEntry[]): void {
    this.single = null; this.fileHandle = null
    this.dirHandle = handle
    this.entries = entries
    this.manualOrder = []   // 新来源:丢弃旧库手动序(客户端会按新库重新下发);reload() 同库重读不经此处
    this.reloadFolder()
  }
  /** 单文件模式载入。fileHandle 为 null 即只读(上传)。 */
  private openSingle(fileHandle: FileHandleRW | null, content: string, name: string, mtime: number): void {
    this.dirHandle = null; this.entries = []
    this.manualOrder = []
    this.fileHandle = fileHandle
    this.fileName = name; this.fileMtime = mtime
    this.single = new BrowserSingleFileStore()
    this.single.load(content, name, mtime)
  }
  private reloadFolder(): void {
    const cfg = loadBrowserConfig()
    this.store.load(this.entries, { sortMode: cfg.sortMode, titleSource: cfg.titleSource, manualOrder: this.manualOrder })
  }
  private broadcast(): void {
    this.handlers?.onMessage({ type: 'reset', chapters: this.active().list() })
  }
  /** 单文件突变后:写回整文件、用新内容重建、广播。 */
  private async commitSingle(nextWhole: string): Promise<number> {
    const fh = this.requireFile()
    const mtime = await writeFileHandle(fh, nextWhole)
    this.fileMtime = mtime
    this.single!.load(nextWhole, this.fileName, mtime)
    this.broadcast()
    return mtime
  }
  private requireDir(): RootHandle { if (!this.dirHandle) throw new Error(TABLES[loadLang()].noFolderChosen); return this.dirHandle }
  private requireFile(): FileHandleRW { if (!this.fileHandle) throw new Error(TABLES[loadLang()].readOnlyMode); return this.fileHandle }
  /** 某个目录前缀下的直接子项名(用于判重名);prefix 为 '' 表示根目录。 */
  private siblingsOf(dirPrefix: string): string[] {
    return this.entries
      .filter((e) => e.path.startsWith(dirPrefix) && !e.path.slice(dirPrefix.length).includes('/'))
      .map((e) => e.path.slice(dirPrefix.length))
  }

  // ── 只读查询 ──
  async chapters(): Promise<Chapter[]> { return this.active().list() }
  async raw(id: string): Promise<RawResponse> { return this.active().raw(id) }
  async search(q: string): Promise<SearchHit[]> { return this.active().search(q) }

  async getConfig(): Promise<AppConfig> { return loadBrowserConfig() }
  async setConfig(patch: Partial<AppConfig>): Promise<AppConfig> {
    const cfg = saveBrowserConfig(patch)
    // 排序 / 标题来源仅影响目录模式;单文件保持阅读顺序、标题取自原文。
    if (!this.single && (patch.sortMode != null || patch.titleSource != null)) this.reloadFolder()
    return cfg
  }

  /** 设置手动顺序:更新内部 store 使导出 / 查询跟随。不广播(UI 由 store 乐观更新)。 */
  async setOrder(order: string[]): Promise<void> {
    this.manualOrder = order
    if (!this.single) this.reloadFolder()
  }

  // ── 选择来源 ──
  /** 选目录(FS Access,可编辑)。 */
  async pickRoot(onReading?: () => void, signal?: AbortSignal): Promise<AppConfig | null> {
    const picker = (globalThis as { showDirectoryPicker?: () => Promise<RootHandle> }).showDirectoryPicker
    if (!supportsFsAccess() || !picker) return null
    let handle: RootHandle
    try { handle = await picker() } catch (err) {
      if ((err as Error)?.name === 'AbortError') return null
      throw err
    }
    signal?.throwIfAborted()
    this.restoreController.abort()
    onReading?.()
    const entries = await readDirectory(handle, '', signal)
    signal?.throwIfAborted()
    requireTextEntries(entries)
    this.loadEntries(handle, entries)
    rememberRecent(handle, handle.name, 'directory')
    void clearUploadSnapshot() // 改用可持久化句柄,清掉只读上传快照
    return saveBrowserConfig({ root: handle.name })
  }
  /** 选单个文件(FS Access,可编辑)。 */
  async pickFile(onReading?: () => void, signal?: AbortSignal): Promise<AppConfig | null> {
    const picker = (globalThis as { showOpenFilePicker?: (o?: unknown) => Promise<FileHandleRW[]> }).showOpenFilePicker
    if (!picker) return null
    let handles: FileHandleRW[]
    try {
      handles = await picker({
        excludeAcceptAllOption: true,
        types: [{ description: TABLES[loadLang()].textLabel, accept: { 'text/*': ['.md', '.txt'] } }],
      })
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') return null
      throw err
    }
    const fh = handles[0]
    if (!fh) return null
    requireTextFile(fh.name)
    signal?.throwIfAborted()
    this.restoreController.abort()
    onReading?.()
    const { content, mtime } = await readFileHandle(fh)
    signal?.throwIfAborted()
    this.openSingle(fh, content, fh.name, mtime)
    rememberRecent(fh, fh.name, 'file')
    void clearUploadSnapshot()
    return saveBrowserConfig({ root: fh.name })
  }
  /** 上传文件夹(只读)。 */
  async loadFiles(files: File[], signal?: AbortSignal): Promise<AppConfig> {
    signal?.throwIfAborted()
    this.restoreController.abort()
    const entries = await filesToEntries(files, signal)
    signal?.throwIfAborted()
    requireTextEntries(entries)
    const name = uploadFolderName(files) || TABLES[loadLang()].uploadedSuffix
    this.loadEntries(null, entries)
    // 缓存以便刷新后只读重开，IndexedDB 无响应时也能继续阅读。
    void saveUploadSnapshot({ kind: 'folder', name, entries })
    return saveBrowserConfig({ root: name })
  }
  /** 上传单个文件(只读)。 */
  async loadSingleFile(file: File, signal?: AbortSignal): Promise<AppConfig> {
    requireTextFile(file.name)
    signal?.throwIfAborted()
    this.restoreController.abort()
    const content = await file.text()
    signal?.throwIfAborted()
    this.openSingle(null, content, file.name, file.lastModified)
    void saveUploadSnapshot({ kind: 'file', name: file.name, content, mtime: file.lastModified })
    return saveBrowserConfig({ root: file.name })
  }

  /** 加载内置示例(只读),供首次上手体验。 */
  async loadSample(): Promise<void> {
    this.restoreController.abort()
    this.openSingle(null, SAMPLE_BOOK[loadLang()], TABLES[loadLang()].sampleFileName, 0)
    saveBrowserConfig({ root: TABLES[loadLang()].sampleTitle })
  }

  /** 重新读取当前来源以反映外部改动(目录重扫 / 单文件重读);上传快照无可重读。 */
  async reload(): Promise<void> {
    if (this.single && this.fileHandle) {
      const { content, mtime } = await readFileHandle(this.fileHandle)
      this.openSingle(this.fileHandle, content, this.fileName, mtime)
    } else if (this.dirHandle) {
      this.entries = await readDirectory(this.dirHandle)
      this.reloadFolder()
    }
    this.broadcast()
  }

  /** 用已授权的句柄(目录或文件)载入。 */
  private async openFromHandle(handle: { kind?: string; name?: string }, signal?: AbortSignal): Promise<void> {
    if (handle.kind === 'file') {
      const fh = handle as unknown as FileHandleRW
      const { content, mtime } = await readFileHandle(fh)
      signal?.throwIfAborted()
      this.openSingle(fh, content, fh.name, mtime)
      saveBrowserConfig({ root: fh.name }) // 与目录分支对称:回填 root(localStorage 被清但句柄尚存时仍正确)
    } else {
      const dh = handle as unknown as RootHandle
      const entries = await readDirectory(dh, '', signal)
      signal?.throwIfAborted()
      requireTextEntries(entries)
      this.loadEntries(dh, entries)
      saveBrowserConfig({ root: dh.name })
    }
  }

  /** 刷新后在后台尝试恢复最近打开的书库，含上传降级保存的只读快照。 */
  async restore(): Promise<boolean> {
    const { signal } = this.restoreController
    try {
      signal.throwIfAborted()
      // 先发起快照读取，旧历史的后台清理不占用它的事务顺序。
      const snapshot = loadUploadSnapshot()
      clearLegacyRecents()
      const snap = await snapshot
      signal.throwIfAborted()
      // 当前来源是只读快照时，避免较早的已授权句柄覆盖它。
      if (!snap || snap.name !== loadBrowserConfig().root) {
        try {
          const e = (await loadRecents())[0]
          signal.throwIfAborted()
          if (e) {
            const h = e.handle as { queryPermission?: (o: { mode: string }) => Promise<string> }
            const q = h.queryPermission
            if (!q || (await q.call(h, { mode: 'read' })) === 'granted') {
              signal.throwIfAborted()
              await this.openFromHandle(e.handle as { kind?: string; name?: string }, signal)
              return !signal.aborted
            }
          }
        } catch { /* 句柄不可用:继续尝试上传快照 */ }
      }
      signal.throwIfAborted()
      if (snap) {
        if (snap.kind === 'file') this.openSingle(null, snap.content, snap.name, snap.mtime)
        else this.loadEntries(null, snap.entries)
        saveBrowserConfig({ root: snap.name }) // 两种快照都回填 root(用于阅读位置命名空间等)
        return true
      }
      return false
    } catch {
      return false
    }
  }

  /** 最近来源列表(MRU,队首最新),供「最近」快捷入口显示。 */
  async listRecents(): Promise<RecentSource[]> {
    return (await loadRecents()).map((entry, id) => {
      const { name, kind, openedAt } = entry
      const source = { id, name, kind, openedAt }
      this.recentEntries.set(source, entry)
      return source
    })
  }

  /** 用户手势触发:打开对应句柄，成功后置顶。 */
  async openRecent(source: RecentSource, signal?: AbortSignal, onReading?: () => void): Promise<boolean> {
    try {
      signal?.throwIfAborted()
      const e = this.recentEntries.get(source)
      if (!e) return false
      const h = e.handle as { requestPermission?: (o: { mode: string }) => Promise<string> }
      const rq = h.requestPermission
      // 申请权限必须沿用点击产生的用户激活，等存储或其他异步操作可能使它失效。
      if (rq && (await rq.call(h, { mode: 'read' })) !== 'granted') return false
      signal?.throwIfAborted()
      this.restoreController.abort()
      onReading?.()
      await this.openFromHandle(e.handle as { kind?: string; name?: string }, signal)
      signal?.throwIfAborted()
      rememberRecent(e.handle, e.name, e.kind, e.key)
      void clearUploadSnapshot()
      return true
    } catch {
      return false
    }
  }

  /** 用该行绑定的存储键移除记录。 */
  async removeRecent(source: RecentSource): Promise<void> {
    const entry = this.recentEntries.get(source)
    if (entry) await removeRecent(entry.key)
  }

  // ── 编辑(突变)──
  async save(id: string, content: string, baseMtime: number): Promise<RawResponse> {
    if (this.single) {
      const fh = this.requireFile()
      const cur = (await fh.getFile()).lastModified
      if (cur - baseMtime > 1) throw conflict(cur)
      const mtime = await this.commitSingle(this.single.saveSection(id, content))
      return { content, mtime }
    }
    const handle = this.requireDir()
    const rel = this.store.pathOf(id)
    if (!rel) throw new Error(`unknown chapter id: ${id}`)
    const cur = await statMtimeAt(handle, rel)
    if (cur != null && cur - baseMtime > 1) throw conflict(cur)
    const mtime = await writeFileAt(handle, rel, content)
    const e = this.entries.find((x) => x.path === rel)
    if (e) { e.content = content; e.mtime = mtime }
    this.reloadFolder(); this.broadcast()
    return { content, mtime }
  }

  async createChapter(body: { title: string; afterId?: string }): Promise<{ ok: boolean }> {
    const title = body.title.trim()
    if (!title) throw badRequest('empty_title', TABLES[loadLang()].titleRequired)
    if (this.single) { await this.commitSingle(this.single.createSection(title)); return { ok: true } }
    const handle = this.requireDir()
    // 与服务端一致:新章放进当前章所在目录(= 卷);没有当前章时写根目录。
    const afterRel = body.afterId ? this.store.pathOf(body.afterId) : undefined
    const dirPrefix = afterRel?.includes('/') ? afterRel.slice(0, afterRel.lastIndexOf('/') + 1) : ''
    const name = uniqueName(this.siblingsOf(dirPrefix), safeBaseName(title), '.md')
    const rel = dirPrefix + name
    const content = `# ${title}\n\n`
    const mtime = await writeFileAt(handle, rel, content)
    this.entries.push({ path: rel, content, mtime })
    this.reloadFolder(); this.broadcast()
    return { ok: true }
  }

  async renameChapter(id: string, title: string): Promise<{ ok: boolean }> {
    const trimmed = title.trim()
    if (!trimmed) throw badRequest('empty_title', TABLES[loadLang()].titleRequired)
    if (this.single) { await this.commitSingle(this.single.renameSection(id, trimmed)); return { ok: true } }
    const handle = this.requireDir()
    const rel = this.store.pathOf(id)
    const e = rel ? this.entries.find((x) => x.path === rel) : undefined
    if (!rel || !e) throw new Error(`unknown chapter id: ${id}`)
    const rewritten = rewriteHeadingTitle(e.content, trimmed)
    if (rewritten !== null) {
      const mtime = await writeFileAt(handle, rel, rewritten)
      e.content = rewritten; e.mtime = mtime
    } else {
      // 文件名派生标题:重命名文件,但必须留在原目录(= 卷)内,否则子目录里的章会被移到根而丢卷(错位)。
      const slash = rel.lastIndexOf('/')
      const dirPrefix = slash === -1 ? '' : rel.slice(0, slash + 1) // '卷一/' 或 ''
      const base = rel.slice(slash + 1)
      const dot = base.lastIndexOf('.')
      const ext = dot > 0 ? base.slice(dot) : '.md'
      // 同目录内的占用名(basename,排除自身),供唯一化避免冲突。
      const siblings = this.entries
        .filter((x) => x.path !== rel && x.path.slice(0, x.path.lastIndexOf('/') + 1) === dirPrefix)
        .map((x) => x.path.slice(dirPrefix.length))
      // 目标名由 core/renameFileTarget 统一计算(与服务端同一实现)。null(净化后同名)或
      // caseOnly(仅大小写不同)都跳过 IO:FSA 按名字打开文件,在不区分大小写的文件系统
      // (Windows/macOS)上「写新 + 删旧」会作用于同一底层文件,把刚写回的文件删掉(数据丢失)。
      const target = renameFileTarget(base, trimmed, ext, siblings)
      if (target !== null && !target.caseOnly) {
        const newRel = dirPrefix + target.name
        const mtime = await writeFileAt(handle, newRel, e.content)
        await deleteEntryAt(handle, rel)
        e.path = newRel; e.mtime = mtime
      }
    }
    this.reloadFolder(); this.broadcast()
    return { ok: true }
  }

  async deleteChapter(id: string): Promise<{ ok: boolean }> {
    if (this.single) { await this.commitSingle(this.single.deleteSection(id)); return { ok: true } }
    const handle = this.requireDir()
    const rel = this.store.pathOf(id)
    if (!rel) throw new Error(`unknown chapter id: ${id}`)
    await deleteEntryAt(handle, rel)
    this.entries = this.entries.filter((x) => x.path !== rel)
    this.reloadFolder(); this.broadcast()
    return { ok: true }
  }

  async replace(body: { find: string; replace: string; useRegex?: boolean; dryRun?: boolean }): Promise<ReplaceResult> {
    const { find, replace, useRegex = false, dryRun = false } = body
    if (!find) throw badRequest('empty_find', TABLES[loadLang()].findEmpty)
    let re: RegExp
    try { re = new RegExp(useRegex ? find : escapeRegExp(find), 'g') } catch (err) {
      throw badRequest('invalid_regex', fmt(TABLES[loadLang()].regexInvalid, { message: (err as Error).message }), (err as Error).message)
    }
    // 字面模式下转义替换串里的 $:String.replace 会把 $$、$&、$` 等当特殊模式,
    // 不转义会损坏含 $ 的字面替换(如 markdown 行间公式 $$)。正则模式保留 $ 语义。
    const repl = useRegex ? replace : String(replace).replace(/\$/g, '$$$$')
    const chapters = this.active().list()
    if (dryRun) {
      let total = 0
      const affected: { id: string; title: string; count: number }[] = []
      for (const c of chapters) {
        const n = countMatches(re, this.active().raw(c.id).content)
        if (n > 0) { total += n; affected.push({ id: c.id, title: c.title, count: n }) }
      }
      return { total, chapters: affected }
    }
    if (this.single) {
      // 单文件:整文件一次扫描 + 替换 + 写回。replaced = 含命中的节数(重建前统计)。
      let replaced = 0
      for (const c of chapters) if (countMatches(re, this.single.raw(c.id).content) > 0) replaced++
      const whole = this.single.whole()
      const total = countMatches(re, whole)
      if (total === 0) return { replaced: 0, total: 0 }
      re.lastIndex = 0
      await this.commitSingle(whole.replace(re, repl))
      return { replaced, total }
    }
    const handle = this.requireDir()
    let replaced = 0
    let total = 0
    for (const c of chapters) {
      const e = this.entries.find((x) => x.path === c.path)
      if (!e) continue
      const n = countMatches(re, e.content)
      if (n === 0) continue
      re.lastIndex = 0
      const next = e.content.replace(re, repl)
      const mtime = await writeFileAt(handle, e.path, next)
      e.content = next; e.mtime = mtime
      replaced++; total += n
    }
    this.reloadFolder(); this.broadcast()
    return { replaced, total }
  }

  /** 整理:单文件整文件清洗一次;目录逐文件清洗,只写回有改动者。返回改动文件数。 */
  async tidy(options: TidyOptions): Promise<{ changed: number }> {
    if (this.single) {
      const whole = this.single.whole()
      const ext = this.fileName.toLowerCase().endsWith('.txt') ? 'txt' : 'md'
      const next = tidyText(whole, options, ext)
      if (next === whole) return { changed: 0 }
      await this.commitSingle(next) // 写回 + 重建 + 广播
      return { changed: 1 }
    }
    const handle = this.requireDir()
    let changed = 0
    for (const e of this.entries) {
      const ext = e.path.toLowerCase().endsWith('.txt') ? 'txt' : 'md'
      const next = tidyText(e.content, options, ext)
      if (next === e.content) continue
      const mtime = await writeFileAt(handle, e.path, next)
      e.content = next; e.mtime = mtime
      changed++
    }
    if (changed) { this.reloadFolder(); this.broadcast() }
    return { changed }
  }

  /** 相对资源(本地图片):仅 FS Access 目录模式可用;逐级取子目录句柄后读文件,返回 blob: URL(调用方负责回收)。 */
  async asset(relPath: string): Promise<string | null> {
    if (this.single || !this.dirHandle || !relPath) return null
    try {
      const parts = relPath.split('/').filter((p) => p && p !== '.')
      const file = parts.pop()
      if (!file) return null
      let dir = this.dirHandle as unknown as {
        getDirectoryHandle(n: string): Promise<typeof dir>
        getFileHandle(n: string): Promise<{ getFile(): Promise<Blob> }>
      }
      for (const p of parts) dir = await dir.getDirectoryHandle(p)
      const fh = await dir.getFileHandle(file)
      return URL.createObjectURL(await fh.getFile())
    } catch {
      return null
    }
  }

  async browse(): Promise<BrowseResult> { throw unsupported('browse_unavailable', TABLES[loadLang()].browseUnavailable) }
  exportUrl(): string | null { return null }

  async exportToBlob(format: string, scope?: string): Promise<{ blob: Blob; filename: string } | null> {
    let chapters = this.active().list()
    if (scope && scope.startsWith('vol:')) {
      const vol = scope.slice('vol:'.length)
      chapters = chapters.filter((c) => c.volume === vol)
    }
    if (chapters.length === 0) return null
    const getContent = async (id: string) => this.active().raw(id).content
    const book = loadBrowserConfig().root.replace(/\.[^.]+$/, '') || TABLES[loadLang()].export
    // 导出管线(unified/remark)按需加载,不进首屏 bundle。
    // 仅支持纯前端可生成的格式;EPUB 依赖服务端的 epub-gen-memory(node-only),静态版不提供——
    // 显式返回 null,避免落入兜底分支把 EPUB 静默导成 TXT。
    const { buildTxt, buildMarkdown, buildHtml } = await import('../../../core/export')
    const result =
      format === 'md' || format === 'markdown' ? await buildMarkdown(chapters, getContent, book)
        : format === 'html' ? await buildHtml(chapters, getContent, book)
          : format === 'txt' ? await buildTxt(chapters, getContent)
            : null
    if (!result) return null
    return { blob: new Blob([result.buffer as string], { type: result.mime }), filename: `${book}.${result.ext}` }
  }

  subscribe(handlers: SubscribeHandlers): () => void {
    this.handlers = handlers
    queueMicrotask(() => { handlers.onStatus('open'); handlers.onOpen() })
    return () => { if (this.handlers === handlers) this.handlers = null }
  }
}

export const browserApi: Backend = new BrowserBackend()
