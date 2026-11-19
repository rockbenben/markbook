import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { act, cleanup, render, screen, fireEvent, waitFor } from '@testing-library/react'
import { Toolbar } from '../../client/src/components/Toolbar'
import { StatusBar } from '../../client/src/components/StatusBar'
import { api } from '../../client/src/api'
import { useStore } from '../../client/src/store'
import type { Backend } from '../../client/src/backend/types'
import type { Chapter } from '../../shared/types'

class ResizeObserverStub { observe() {} unobserve() {} disconnect() {} }
globalThis.ResizeObserver = ResizeObserverStub
window.matchMedia ??= (query) => ({
  matches: false, media: query, onchange: null,
  addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {}, dispatchEvent() { return false },
})

const chapters: Chapter[] = [
  { id: 'a', path: 'a.md', title: '第一章', volume: null, ext: 'md', mtime: 1, wordCount: 10 },
  { id: 'b', path: 'b.md', title: '第二章', volume: null, ext: 'md', mtime: 1, wordCount: 20 },
]

describe('阅读工具', () => {
  beforeEach(() => {
    vi.spyOn(api as unknown as Required<Backend>, 'listRecents').mockResolvedValue([])
    useStore.setState({ chapters, activeChapterId: 'a', bookmarks: [] })
  })
  afterEach(() => { cleanup(); vi.restoreAllMocks(); useStore.setState(useStore.getInitialState()) })

  it('空库首屏直接提供设置，隐藏需要章节的操作', () => {
    useStore.setState({ chapters: [] })
    render(<Toolbar tocCollapsed onToggleToc={() => {}} />)
    expect(screen.getByRole('button', { name: '设置' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: '目录' })).toBeNull()
    expect(screen.queryByRole('combobox', { name: '搜索全文…' })).toBeNull()
  })

  it('阅读时可切换目录，并用快捷键聚焦全文搜索', async () => {
    const toggle = vi.fn()
    await act(async () => { render(<Toolbar tocCollapsed onToggleToc={toggle} />) })
    const toc = screen.getByRole('button', { name: '目录' })
    expect(toc.getAttribute('aria-expanded')).toBe('false')
    fireEvent.click(toc)
    expect(toggle).toHaveBeenCalledOnce()
    const input = screen.getByRole('combobox', { name: '搜索全文…' })
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true })
    expect(document.activeElement).toBe(input)
    for (const name of ['打开书库', '阅读设置', '书签']) {
      expect(screen.getByRole('button', { name })).toBeTruthy()
    }
  })

  it('更多菜单提供阅读模式、刷新和设置，打开设置后菜单退场', async () => {
    await act(async () => { render(<Toolbar tocCollapsed onToggleToc={() => {}} />) })
    fireEvent.click(screen.getByRole('button', { name: '更多' }))
    for (const label of ['沉浸阅读', '刷新', '原文']) {
      expect(await screen.findByText(label)).toBeTruthy()
    }
    fireEvent.click(await screen.findByText('设置'))
    await waitFor(() => {
      expect(document.querySelector('.ant-popover')?.className).toContain('leave')
      expect(document.querySelector('.ant-modal')).toBeTruthy()
    })
  })

  it('底栏直接翻章，书签作用于底栏所显示的章节', () => {
    const jump = vi.fn()
    window.addEventListener('cv:jump', jump)
    try {
      render(<StatusBar />)
      expect(screen.getByRole<HTMLButtonElement>('button', { name: '上一章' }).disabled).toBe(true)
      fireEvent.click(screen.getByRole('button', { name: '下一章' }))
      expect(jump.mock.calls[0][0].detail).toBe('b')
      fireEvent.click(screen.getByRole('button', { name: '为当前章加书签' }))
      expect(useStore.getState().bookmarks).toEqual(['a'])
      expect(screen.getByRole('button', { name: '移除书签' }).getAttribute('aria-pressed')).toBe('true')
    } finally {
      window.removeEventListener('cv:jump', jump)
    }
  })
})
