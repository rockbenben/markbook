import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { BrowserBackend } from '../../client/src/backend/browser'
import { loadRecents, loadUploadSnapshot } from '../../client/src/backend/idbHandle'

vi.mock('../../client/src/backend/idbHandle', () => ({
  loadRecents: vi.fn(),
  loadUploadSnapshot: vi.fn(),
}))

beforeEach(() => {
  localStorage.clear()
  vi.resetAllMocks()
  vi.useFakeTimers()
  vi.mocked(loadUploadSnapshot).mockResolvedValue(null)
})
afterEach(() => { vi.useRealTimers() })

it('浏览器存储一直不返回时结束自动恢复', async () => {
  vi.mocked(loadUploadSnapshot).mockReturnValue(new Promise(() => {}))
  const backend = new BrowserBackend()
  const restored = vi.fn()
  void backend.restore().then(restored)

  await vi.advanceTimersByTimeAsync(5000)

  expect(restored).toHaveBeenCalledWith(false)
  expect(await backend.chapters()).toEqual([])
})

it('自动恢复超时后，迟到的文件内容不会覆盖手动打开的书', async () => {
  const getFile = vi.fn(() => new Promise<{ lastModified: number; text(): Promise<string> }>((resolve) => {
    setTimeout(() => resolve({ lastModified: 1, text: async () => '# Late chapter' }), 6000)
  }))
  const handle = { kind: 'file', name: 'late.md', getFile }
  vi.mocked(loadRecents).mockResolvedValue([{ name: handle.name, kind: handle.kind, handle }])
  const backend = new BrowserBackend()
  const restored = vi.fn()
  void backend.restore().then(restored)

  await vi.advanceTimersByTimeAsync(5000)
  expect(getFile).toHaveBeenCalledOnce()
  expect(restored).toHaveBeenCalledWith(false)

  await backend.loadSample()
  const root = (await backend.getConfig()).root
  const chapters = await backend.chapters()
  await vi.advanceTimersByTimeAsync(1000)

  expect(await backend.chapters()).toEqual(chapters)
  expect((await backend.getConfig()).root).toBe(root)
  expect(backend.canEdit).toBe(false)
})

it('正常恢复已保存的只读快照', async () => {
  vi.mocked(loadUploadSnapshot).mockResolvedValue({
    kind: 'file', name: 'snapshot.md', content: '# Snapshot chapter', mtime: 1,
  })
  vi.mocked(loadRecents).mockResolvedValue([])
  const backend = new BrowserBackend()

  await expect(backend.restore()).resolves.toBe(true)
  expect((await backend.chapters()).map((chapter) => chapter.title)).toEqual(['Snapshot chapter'])
})
