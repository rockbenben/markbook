import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { SearchBox } from '../../client/src/components/SearchBox'
import { api } from '../../client/src/api'
import type { Backend } from '../../client/src/backend/types'
import type { SearchHit } from '../../shared/types'

/**
 * 搜索框与正文高亮的"同一件事"。
 *
 * 高亮是给"这次搜的那个词"做的标记。以前选中一条结果后,输入框被清空、
 * 高亮却留在全书 —— 用户看到满篇黄底,却不知道标的是哪个词,也没法让它消失
 * (框空了,连 × 都没得点)。
 */
const HIT: SearchHit = { id: 'ch-1', title: '第二章 名单', count: 2, line: 37, snippet: '窗外的雾还没散。' }

/** jsdom 没有 CSS Custom Highlight API:补一个最小实现,好让 clearHighlight 真能删条目。 */
function installHighlightRegistry(): Map<string, unknown> {
  const registry = new Map<string, unknown>()
  const css = (globalThis as unknown as { CSS?: Record<string, unknown> }).CSS ?? {}
  ;(globalThis as unknown as { CSS: Record<string, unknown> }).CSS = { ...css, highlights: registry }
  return registry
}

// antd 的下拉浮层用 ResizeObserver 量尺寸,jsdom 里没有,得补个空实现。
class ResizeObserverStub { observe() {} unobserve() {} disconnect() {} }
;(globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = ResizeObserverStub

describe('搜索框 · 高亮与查询词', () => {
  afterEach(() => { vi.restoreAllMocks() })

  function setup() {
    vi.spyOn(api as unknown as Required<Backend>, 'search').mockResolvedValue([HIT])
    render(<SearchBox />)
    const input = screen.getByRole('combobox', { name: '搜索全文…' }) as HTMLInputElement
    input.focus() // 用户总是先点进输入框再打字(框会记下这个原生元素)
    return input
  }

  it('选中结果后查询词留在框里(高亮还在,词不能消失)', async () => {
    const input = setup()
    fireEvent.change(input, { target: { value: '雾' } })
    await waitFor(() => expect(document.querySelector('.ant-select-item-option')).toBeTruthy())
    fireEvent.click(document.querySelector('.ant-select-item-option')!)
    await waitFor(() => expect(input.value).toBe('雾'))
  })

  it('换查询词时,上一轮的高亮随之作废', async () => {
    const registry = installHighlightRegistry()
    const input = setup()
    fireEvent.change(input, { target: { value: '雾' } })
    await waitFor(() => expect(document.querySelector('.ant-select-item-option')).toBeTruthy())
    fireEvent.click(document.querySelector('.ant-select-item-option')!)
    await waitFor(() => expect(input.value).toBe('雾'))

    // 模拟正文里已经打上"雾"的高亮
    registry.set('cv-search', { fake: true })
    expect(registry.has('cv-search')).toBe(true)

    // 换了一个词 → 旧词的高亮必须清掉,否则满篇黄底无出处
    fireEvent.change(input, { target: { value: '雾光' } })
    await waitFor(() => expect(registry.has('cv-search')).toBe(false))
  })

  it('清空查询词时高亮也清掉', async () => {
    const registry = installHighlightRegistry()
    const input = setup()
    fireEvent.change(input, { target: { value: '雾' } })
    await waitFor(() => expect(document.querySelector('.ant-select-item-option')).toBeTruthy())
    fireEvent.click(document.querySelector('.ant-select-item-option')!)
    await waitFor(() => expect(input.value).toBe('雾'))

    registry.set('cv-search', { fake: true })
    fireEvent.change(input, { target: { value: '' } })
    await waitFor(() => expect(registry.has('cv-search')).toBe(false))
  })

  /**
   * 留着查询词 + 选完整段选中 = 再输入即替换。
   *
   * 词留着(黄底标的是哪个词一眼可见),但下一次输入不能接在词尾:
   * 搜「灯芯」选完结果,再敲「塔」若变成「灯芯塔」,搜的词就变了样。
   * 整段选中后,浏览器会把新输入替换掉选区 —— 这里钉住这个前提。
   */
  it('选中结果后,框里的词整段选中(再输入即替换,不接在词尾)', async () => {
    const input = setup()
    fireEvent.change(input, { target: { value: '雾' } })
    await waitFor(() => expect(document.querySelector('.ant-select-item-option')).toBeTruthy())
    fireEvent.click(document.querySelector('.ant-select-item-option')!)
    await waitFor(() => expect(input.value).toBe('雾'))
    await waitFor(() => {
      expect(input.selectionStart, '整段选中:起点应在词首').toBe(0)
      expect(input.selectionEnd, '整段选中:终点应在词尾').toBe('雾'.length)
    })
  })

  /**
   * 换查询词 → 取消「还没落地」的那次高亮。
   *
   * 已经标出来的黄底,改词时会被清掉;但正文那边可能还排着一次没落地的重试
   * (章节正文异步载入,高亮要等它挂载)。那次重试落地会照着旧词再标一遍 ——
   * 满篇黄底标着一个输入框里已经不存在的词,× 也清不掉。
   */
  it('换查询词时,派发一次「取消」的空高亮请求', async () => {
    const events: { id: string; q: string }[] = []
    const h = (e: Event) => events.push((e as CustomEvent<{ id: string; q: string }>).detail)
    window.addEventListener('cv:highlight', h)
    try {
      const input = setup()
      fireEvent.change(input, { target: { value: '雾' } })
      await waitFor(() => expect(document.querySelector('.ant-select-item-option')).toBeTruthy())
      fireEvent.click(document.querySelector('.ant-select-item-option')!)
      await waitFor(() => expect(input.value).toBe('雾'))
      expect(events).toEqual([{ id: 'ch-1', q: '雾' }])

      // 换词 → 取消排队中的那次高亮
      fireEvent.change(input, { target: { value: '雾光' } })
      await waitFor(() => expect(events.length).toBe(2))
      expect(events[1], '取消信号:空词').toEqual({ id: '', q: '' })
    } finally {
      window.removeEventListener('cv:highlight', h)
    }
  })
})
