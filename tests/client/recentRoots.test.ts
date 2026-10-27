import { describe, it, expect, vi, afterEach } from 'vitest'
import { api } from '../../client/src/api'

/**
 * 服务端版的「最近打开」。
 *
 * 最近来源由各浏览器自己记(localStorage),服务端不持久化配置。以前只有本浏览器
 * **切过库**才记一条,于是「服务端启动时那本 → 切到别的书」之后,那本再也回不去了
 * (列表里只有切过去的那本),而静态版选文件夹时是会记的 —— 两端行为不一致。
 */
const KEY = 'cv-browser-config'

function stubServerConfig(root: string) {
  vi.stubGlobal('fetch', vi.fn(async () => ({
    ok: true,
    status: 200,
    json: async () => ({ root, ignore: [], sortMode: 'path', titleSource: 'heading', recentRoots: [] }),
  })))
}

describe('服务端版的「最近打开」', () => {
  afterEach(() => {
    localStorage.removeItem(KEY)
    vi.unstubAllGlobals()
  })

  it('本浏览器还没记住过书库时,把服务端当前的书库记进最近列表', async () => {
    localStorage.removeItem(KEY)
    stubServerConfig('D:/books')
    const cfg = await api.getConfig()
    expect(cfg.recentRoots).toContain('D:/books')
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '{}')
    expect(saved.root).toBe('D:/books')
    expect(saved.recentRoots).toContain('D:/books')
  })

  it('本浏览器已记住过书库时,不覆盖它(那本是 restore() 要恢复的那本)', async () => {
    localStorage.setItem(KEY, JSON.stringify({ root: 'D:/mine', recentRoots: ['D:/mine'] }))
    stubServerConfig('D:/books')
    const cfg = await api.getConfig()
    expect(cfg.recentRoots).toEqual(['D:/mine'])
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '{}')
    expect(saved.root).toBe('D:/mine')
  })
})
