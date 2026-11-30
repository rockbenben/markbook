import { describe, it, expect, vi, afterEach } from 'vitest'
import { act, render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import { App as AntdApp } from 'antd'
import { RecentMenu } from '../../client/src/components/RecentMenu'
import { api } from '../../client/src/api'
import { useStore } from '../../client/src/store'
import type { Backend, RecentSource } from '../../client/src/backend/types'

// antd Popover/Trigger 依赖 ResizeObserver、List 依赖 matchMedia,jsdom 均未实现:补空实现。
class ResizeObserverStub { observe() {} unobserve() {} disconnect() {} }
;(globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = ResizeObserverStub
if (!window.matchMedia) {
  window.matchMedia = (query: string) => ({
    matches: false, media: query, onchange: null,
    addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {}, dispatchEvent() { return false },
  }) as unknown as MediaQueryList
}

// Backend.listRecents/openRecent 为可选方法;转成 Required 以便 spyOn 推断出方法类型。
const reqApi = api as unknown as Required<Backend>

describe('RecentMenu(顶栏最近打开)', () => {
  afterEach(() => { vi.restoreAllMocks() })

  it('区分同名来源、标记实际打开项，聚焦时显示完整路径', async () => {
    const list = vi.spyOn(reqApi, 'listRecents').mockResolvedValue([
      { id: 0, name: '小说', kind: 'directory', path: 'D:/收藏/小说' },
      { id: 1, name: '小说', kind: 'directory', path: 'D:/连载/小说' },
    ])
    const previousRoot = useStore.getState().root
    useStore.setState({ root: 'D:/连载/小说' })
    const view = render(<RecentMenu />)
    try {
      await waitFor(() => expect(list).toHaveBeenCalled())
      fireEvent.click(screen.getByLabelText('最近打开'))
      const archive = await screen.findByRole('button', { name: /小说.*D:\/收藏\// })
      const current = screen.getByRole('button', { name: /小说.*D:\/连载\// })
      expect(within(current.closest('li')!).getByText('当前')).toBeTruthy()
      expect(within(archive.closest('li')!).queryByText('当前')).toBeNull()

      fireEvent.focus(current)
      expect(await screen.findByText('D:/连载/小说')).toBeTruthy()
    } finally {
      view.unmount()
      useStore.setState({ root: previousRoot })
    }
  })

  it('点击条目调用 openRecent(条目本身是键盘可达的按钮)', async () => {
    vi.spyOn(reqApi, 'listRecents').mockResolvedValue([{ id: 3, name: '某库', kind: 'directory' }])
    const open = vi.spyOn(reqApi, 'openRecent').mockResolvedValue(true)
    render(<RecentMenu />)
    fireEvent.click(screen.getByLabelText('最近打开'))
    // 整行 onClick 只有鼠标到得了;名字必须是按钮,键盘/读屏才有入口。
    const item = await screen.findByRole('button', { name: '某库' })
    fireEvent.click(item)
    await waitFor(() => expect(open).toHaveBeenCalledWith({ id: 3, name: '某库', kind: 'directory' }))
  })

  it('无最近来源时显示空状态', async () => {
    vi.spyOn(reqApi, 'listRecents').mockResolvedValue([])
    render(<RecentMenu />)
    fireEvent.click(screen.getByLabelText('最近打开'))
    expect(await screen.findByText('暂无最近打开')).toBeTruthy()
  })

  it('写入后的最近列表不被早先尚未完成的读取覆盖', async () => {
    let finishOld: ((sources: RecentSource[]) => void) | undefined
    const pending = new Promise<RecentSource[]>((resolve) => { finishOld = resolve })
    const list = vi.spyOn(reqApi, 'listRecents').mockReturnValue(pending)
    render(<RecentMenu />)
    fireEvent.click(screen.getByLabelText('最近打开'))
    list.mockResolvedValue([{ id: 0, name: '刚打开的书库', kind: 'directory' }])
    act(() => { window.dispatchEvent(new Event('cv:recents')) })
    expect(await screen.findByRole('button', { name: '刚打开的书库' })).toBeTruthy()

    await act(async () => { finishOld?.([{ id: 0, name: '旧书库', kind: 'directory' }]) })

    expect(screen.queryByRole('button', { name: '旧书库' })).toBeNull()
  })

  it('浏览器一直没有读到最近来源时可取消并重新选择', async () => {
    const previousMode = api.mode
    Object.assign(api, { mode: 'browser' })
    try {
      vi.spyOn(reqApi, 'listRecents').mockResolvedValue([
        { id: 0, name: '卡住的书库', kind: 'directory' },
        { id: 1, name: '另一本书', kind: 'file' },
      ])
      const open = vi.spyOn(reqApi, 'openRecent')
        .mockReturnValueOnce(new Promise<boolean>(() => {}))
        .mockResolvedValueOnce(false)
      render(<AntdApp><RecentMenu /></AntdApp>)
      fireEvent.click(screen.getByLabelText('最近打开'))
      fireEvent.click(await screen.findByRole('button', { name: '卡住的书库' }))
      const signal = open.mock.calls[0][1]
      expect(await screen.findByText('正在等待浏览器授权，请查看地址栏旁的提示。')).toBeTruthy()

      fireEvent.click(await screen.findByRole('button', { name: /取\s*消/ }))

      expect(signal?.aborted).toBe(true)
      fireEvent.click(await screen.findByRole('button', { name: '另一本书' }))
      expect(open.mock.calls[1][0].id).toBe(1)
      await screen.findByRole('button', { name: '另一本书' })
    } finally {
      Object.assign(api, { mode: previousMode })
    }
  })
})
