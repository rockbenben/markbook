import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { BrowserBackend } from '../../client/src/backend/browser'
import { clearLegacyRecents, loadRecents, loadUploadSnapshot, removeRecent, saveRecent, saveUploadSnapshot } from '../../client/src/backend/idbHandle'

vi.mock('../../client/src/backend/idbHandle', () => ({
  clearLegacyRecents: vi.fn(),
  loadRecents: vi.fn(),
  loadUploadSnapshot: vi.fn(),
  saveUploadSnapshot: vi.fn(),
  saveRecent: vi.fn(),
  removeRecent: vi.fn(),
  clearUploadSnapshot: vi.fn(),
}))

beforeEach(() => {
  localStorage.clear()
  vi.resetAllMocks()
  vi.useFakeTimers()
  vi.mocked(loadUploadSnapshot).mockResolvedValue(null)
  vi.mocked(saveRecent).mockResolvedValue(undefined)
})
afterEach(() => { vi.useRealTimers() })

it('浏览器存储一直不返回时仍可手动打开只读文件', async () => {
  vi.mocked(loadUploadSnapshot).mockReturnValue(new Promise(() => {}))
  vi.mocked(saveUploadSnapshot).mockReturnValue(new Promise(() => {}))
  const backend = new BrowserBackend()
  void backend.restore()
  const opened = vi.fn()
  void backend.loadSingleFile(new File(['# Manual chapter'], 'manual.md')).then(opened)

  await vi.advanceTimersByTimeAsync(0)

  expect(opened).toHaveBeenCalledWith(expect.objectContaining({ root: 'manual.md' }))
  expect((await backend.chapters()).map((chapter) => chapter.title)).toEqual(['Manual chapter'])
})

function mockSlowBook() {
  const getFile = vi.fn(() => new Promise<{ lastModified: number; text(): Promise<string> }>((resolve) => {
    setTimeout(() => resolve({ lastModified: 1, text: async () => '# Late chapter' }), 6000)
  }))
  const handle = { kind: 'file', name: 'late.md', getFile }
  vi.mocked(loadRecents).mockResolvedValue([{ key: 'late', name: handle.name, kind: handle.kind, handle }])
  return getFile
}

it('允许大文件在后台读取超过 5 秒后恢复', async () => {
  const getFile = mockSlowBook()
  const backend = new BrowserBackend()
  const restored = vi.fn()
  void backend.restore().then(restored)

  await vi.advanceTimersByTimeAsync(5000)
  expect(getFile).toHaveBeenCalledOnce()
  expect(restored).not.toHaveBeenCalled()
  expect(await backend.chapters()).toEqual([])

  await vi.advanceTimersByTimeAsync(1000)

  expect(restored).toHaveBeenCalledWith(true)
  expect((await backend.chapters()).map((chapter) => chapter.title)).toEqual(['Late chapter'])
})

it('手动打开书库会丢弃迟到的后台恢复结果', async () => {
  const getFile = mockSlowBook()
  const backend = new BrowserBackend()
  const restoring = backend.restore()
  await vi.advanceTimersByTimeAsync(1000)
  expect(getFile).toHaveBeenCalledOnce()

  await backend.loadSample()
  const root = (await backend.getConfig()).root
  const chapters = await backend.chapters()
  await vi.advanceTimersByTimeAsync(5000)

  await expect(restoring).resolves.toBe(false)
  expect(await backend.chapters()).toEqual(chapters)
  expect((await backend.getConfig()).root).toBe(root)
  expect(backend.canEdit).toBe(false)
})

it('读取失效的最近来源时保留当前书库', async () => {
  const handle = {
    name: 'gone', kind: 'directory',
    async *entries() { throw new DOMException('missing directory', 'NotFoundError') },
  }
  vi.mocked(loadRecents).mockResolvedValue([{ key: 'gone', name: handle.name, kind: handle.kind, handle }])
  const backend = new BrowserBackend()
  await backend.loadSample()
  const chapters = await backend.chapters()

  const [source] = await backend.listRecents()
  await expect(backend.openRecent(source)).resolves.toBe(false)
  expect(await backend.chapters()).toEqual(chapters)
})

it('取消最近来源后忽略迟到的文件内容', async () => {
  const getFile = mockSlowBook()
  const backend = new BrowserBackend()
  const controller = new AbortController()
  const [source] = await backend.listRecents()
  const opening = backend.openRecent(source, controller.signal)
  await vi.advanceTimersByTimeAsync(0)
  expect(getFile).toHaveBeenCalledOnce()
  controller.abort()
  await backend.loadSample()
  const root = (await backend.getConfig()).root
  const chapters = await backend.chapters()

  await vi.advanceTimersByTimeAsync(6000)

  await expect(opening).resolves.toBe(false)
  expect(await backend.chapters()).toEqual(chapters)
  expect((await backend.getConfig()).root).toBe(root)
})

it('点击最近记录时立即用该条记录的句柄申请授权', async () => {
  const requestPermission = vi.fn().mockResolvedValue('granted')
  const handle = {
    name: 'notes', kind: 'directory', requestPermission,
    async *entries() {
      yield ['chapter.md', {
        kind: 'file', name: 'chapter.md',
        async getFile() { return { lastModified: 1, text: async () => '# Reopened chapter' } },
      }]
    },
  }
  const stored = vi.mocked(loadRecents)
  stored.mockResolvedValueOnce([{ key: 'notes', name: handle.name, kind: handle.kind, handle }])
  const backend = new BrowserBackend()
  const [source] = await backend.listRecents()
  // 其他入口可能已刷新列表，但首屏仍持有旧列表中的这一行。
  stored.mockResolvedValueOnce([{ key: 'other', name: 'other', kind: 'directory', handle: {} }])
  await backend.listRecents()
  stored.mockReturnValue(new Promise(() => {}))

  const onReading = vi.fn()
  const opening = backend.openRecent(source, undefined, onReading)

  expect(requestPermission).toHaveBeenCalledWith({ mode: 'read' })
  expect(onReading).not.toHaveBeenCalled()
  await expect(opening).resolves.toBe(true)
  expect(onReading).toHaveBeenCalledOnce()
  expect((await backend.chapters()).map((chapter) => chapter.title)).toEqual(['Reopened chapter'])
  expect(saveRecent).toHaveBeenCalledWith(handle, 'notes', 'directory', 'notes')
  await backend.removeRecent(source)
  expect(removeRecent).toHaveBeenCalledWith('notes')
})

it('正常恢复已保存的只读快照', async () => {
  vi.mocked(loadUploadSnapshot).mockResolvedValue({
    kind: 'file', name: 'snapshot.md', content: '# Snapshot chapter', mtime: 1,
  })
  vi.mocked(loadRecents).mockResolvedValue([])
  const backend = new BrowserBackend()

  await expect(backend.restore()).resolves.toBe(true)
  expect(clearLegacyRecents).toHaveBeenCalledOnce()
  expect((await backend.chapters()).map((chapter) => chapter.title)).toEqual(['Snapshot chapter'])
})
