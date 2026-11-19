import { describe, it, expect, beforeEach, vi } from 'vitest'
import { BrowserBackend } from '../../client/src/backend/browser'
import type { FileEntry } from '../../client/src/backend/browserStore'
import { makeFs, idOf } from './helpers/fsMock'

const SEED: { path: string; content: string; mtime: number }[] = [
  { path: 'a.md', content: '# 甲\n正文', mtime: 100 },
  { path: 'b.txt', content: '乙正文无标题', mtime: 200 },
]

function setup() {
  localStorage.clear()
  const fsInit = Object.fromEntries(SEED.map((e) => [e.path, { content: e.content, mtime: e.mtime }]))
  const fs = makeFs(fsInit)
  const be = new BrowserBackend()
  be.loadEntries(fs.root, SEED.map((e): FileEntry => ({ ...e })))
  return { be, fs }
}

beforeEach(() => localStorage.clear())

describe('Opening a local folder', () => {
  it('keeps the current chapters when a selected folder contains no supported files', async () => {
    const { be } = setup()
    const onReading = vi.fn()
    vi.stubGlobal('showDirectoryPicker', async () => makeFs({}).root)
    try {
      await expect(be.pickRoot(onReading)).rejects.toMatchObject({ body: { error: 'no_text_files' } })
      expect(onReading).toHaveBeenCalledOnce()
      expect(await be.chapters()).toHaveLength(SEED.length)
      await expect(be.loadFiles([new File(['image'], 'image.png')])).rejects.toMatchObject({ body: { error: 'no_text_files' } })
      expect(await be.chapters()).toHaveLength(SEED.length)
    } finally {
      vi.unstubAllGlobals()
    }
  })
})

describe('BrowserBackend editing (folder mode)', () => {
  it('save 写回文件并返回新内容', async () => {
    const { be, fs } = setup()
    const res = await be.save(await idOf(be, 'a.md'), '# 甲\n新正文', 100)
    expect(fs.files.get('a.md')!.content).toBe('# 甲\n新正文')
    expect(res.content).toBe('# 甲\n新正文')
  })

  it('save 在磁盘 mtime 比基准更新时报 409 冲突', async () => {
    const { be } = setup()
    await expect(be.save(await idOf(be, 'a.md'), 'x', 0)).rejects.toMatchObject({ status: 409 })
  })

  it('createChapter 新建 # 标题文件,出现在章节列表', async () => {
    const { be, fs } = setup()
    await be.createChapter({ title: '丙' })
    expect(fs.files.get('丙.md')!.content).toBe('# 丙\n\n')
    expect((await be.chapters()).map((c) => c.title)).toContain('丙')
  })

  it('createChapter 放在 afterId 所在卷目录,不会跑到根目录', async () => {
    localStorage.clear()
    const seed = [{ path: '卷一/第1章.md', content: '# 第1章\n甲正文', mtime: 100 }]
    const fs = makeFs(Object.fromEntries(seed.map((e) => [e.path, { content: e.content, mtime: e.mtime }])))
    const be = new BrowserBackend()
    be.loadEntries(fs.root, seed)
    const afterId = await idOf(be, '卷一/第1章.md')
    await be.createChapter({ title: '第2章', afterId })
    expect(fs.files.get('卷一/第2章.md')!.content).toBe('# 第2章\n\n')
    expect(fs.files.has('第2章.md')).toBe(false)
  })

  it('renameChapter:有 # 标题则改正文、文件名不变', async () => {
    const { be, fs } = setup()
    await be.renameChapter(await idOf(be, 'a.md'), '甲改')
    expect(fs.files.get('a.md')!.content).toBe('# 甲改\n正文')
  })

  it('renameChapter:无标题(文件名派生)则改文件名', async () => {
    const { be, fs } = setup()
    await be.renameChapter(await idOf(be, 'b.txt'), '乙改')
    expect(fs.files.has('b.txt')).toBe(false)
    expect(fs.files.get('乙改.txt')!.content).toBe('乙正文无标题')
  })

  it('renameChapter:无标题文件在子目录(卷)内改名仍留在该子目录(不丢卷)', async () => {
    localStorage.clear()
    const seed = [
      { path: '卷一/x.txt', content: '正文无标题', mtime: 100 },
      { path: '卷一/y.txt', content: '另一篇', mtime: 200 },
    ]
    const fsInit = Object.fromEntries(seed.map((e) => [e.path, { content: e.content, mtime: e.mtime }]))
    const fs = makeFs(fsInit)
    const be = new BrowserBackend()
    be.loadEntries(fs.root, seed.map((e): FileEntry => ({ ...e })))
    await be.renameChapter(await idOf(be, '卷一/x.txt'), '序幕')
    expect(fs.files.has('卷一/x.txt')).toBe(false)
    expect(fs.files.get('卷一/序幕.txt')!.content).toBe('正文无标题')
    expect(fs.files.has('序幕.txt')).toBe(false) // 没被移到根
    const renamed = (await be.chapters()).find((c) => c.title === '序幕')!
    expect(renamed.path).toBe('卷一/序幕.txt')
    expect(renamed.volume).toBe('卷一')
  })

  it('deleteChapter 删文件并移出列表', async () => {
    const { be, fs } = setup()
    await be.deleteChapter(await idOf(be, 'a.md'))
    expect(fs.files.has('a.md')).toBe(false)
    expect((await be.chapters()).some((c) => c.path === 'a.md')).toBe(false)
  })

  it('replace dryRun 预览命中,正式替换写回所有命中文件', async () => {
    const { be, fs } = setup()
    const dry = await be.replace({ find: '正文', replace: '内容', dryRun: true })
    expect(dry.total).toBe(2) // a.md 一处 + b.txt 一处
    expect(dry.chapters).toHaveLength(2)
    const done = await be.replace({ find: '正文', replace: '内容' })
    expect(done.replaced).toBe(2)
    expect(fs.files.get('a.md')!.content).toBe('# 甲\n内容')
    expect(fs.files.get('b.txt')!.content).toBe('乙内容无标题')
  })

  it('tidy(folder):整理有改动的文件并写回,返回 changed 计数', async () => {
    localStorage.clear()
    const seed = [
      { path: 'a.txt', content: '第１章\n\n\n\n正文', mtime: 1 }, // 全角数字 + 多余空行
      { path: 'b.txt', content: '干净正文', mtime: 2 },
    ]
    const fs = makeFs(Object.fromEntries(seed.map((e) => [e.path, { content: e.content, mtime: e.mtime }])))
    const be = new BrowserBackend()
    be.loadEntries(fs.root, seed.map((e): FileEntry => ({ ...e })))
    const res = await be.tidy!({ halfWidth: true, compressBlankLines: true })
    expect(res.changed).toBe(1) // 仅 a.txt 改变
    expect(fs.files.get('a.txt')!.content).toBe('第1章\n\n正文')
    expect(fs.files.get('b.txt')!.content).toBe('干净正文') // 无改动不写
  })

  it('exportToBlob 生成 txt blob 与文件名', async () => {
    const { be } = setup()
    const out = await be.exportToBlob('txt')
    expect(out).toBeTruthy()
    expect(out!.filename).toMatch(/\.txt$/)
    expect(out!.blob.type).toContain('text/plain')
    expect(out!.blob.size).toBeGreaterThan(0)
  })

  it('exportToBlob 空范围返回 null', async () => {
    const { be } = setup()
    expect(await be.exportToBlob('txt', 'vol:不存在')).toBeNull()
  })

  it('exportToBlob 不支持的格式(epub)返回 null,而非静默导成 txt', async () => {
    const { be } = setup()
    expect(await be.exportToBlob('epub')).toBeNull()
  })

  it('突变后向订阅者广播 reset', async () => {
    const { be } = setup()
    let lastReset: unknown = null
    be.subscribe({ onMessage: (m) => { if (m.type === 'reset') lastReset = m }, onStatus: () => {}, onOpen: () => {} })
    await be.createChapter({ title: '丁' })
    expect(lastReset).toBeTruthy()
  })

  it('setOrder 后 chapters() 跟随手动顺序(供导出)', async () => {
    localStorage.setItem('cv-browser-config', JSON.stringify({ sortMode: 'manual', titleSource: 'heading' }))
    const be = new BrowserBackend()
    be.loadEntries(null, [
      { path: 'a.md', content: '# A', mtime: 0 },
      { path: 'b.md', content: '# B', mtime: 0 },
    ])
    const ids = (await be.chapters()).map(c => c.id)
    await be.setOrder([ids[1], ids[0]])
    expect((await be.chapters()).map(c => c.id)).toEqual([ids[1], ids[0]])
  })

  /**
   * 静态版不支持目录浏览:错误里要带**错误码**。
   *
   * 没有码时界面只能回落到一句笼统的「浏览失败」,把「静态模式不支持」这层
   * 信息说没了 —— 用户以为自己操作错了,其实换个模式就行。
   */
  it('browse 抛出的错误带错误码 browse_unavailable', async () => {
    const { be } = setup()
    await expect(be.browse()).rejects.toMatchObject({ body: { error: 'browse_unavailable' } })
  })
})
