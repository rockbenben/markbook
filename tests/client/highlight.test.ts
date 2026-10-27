import { describe, it, expect } from 'vitest'
import { findMatchRanges, highlightInContainer, scheduleHighlight } from '../../client/src/highlight'

describe('findMatchRanges', () => {
  it('空查询 / 空文本返回空', () => {
    expect(findMatchRanges('abc', '')).toEqual([])
    expect(findMatchRanges('abc', '   ')).toEqual([])
    expect(findMatchRanges('', 'a')).toEqual([])
  })

  it('单词多次出现,全部命中(相邻命中合并为一段)', () => {
    expect(findMatchRanges('abab', 'ab')).toEqual([{ start: 0, end: 4 }])
    // 有间隔则保持分开
    expect(findMatchRanges('ab_ab', 'ab')).toEqual([
      { start: 0, end: 2 },
      { start: 3, end: 5 },
    ])
  })

  it('大小写不敏感', () => {
    expect(findMatchRanges('Hello HELLO hello', 'hello')).toEqual([
      { start: 0, end: 5 },
      { start: 6, end: 11 },
      { start: 12, end: 17 },
    ])
  })

  it('中文子串匹配', () => {
    expect(findMatchRanges('第一章风起第一章', '第一章')).toEqual([
      { start: 0, end: 3 },
      { start: 5, end: 8 },
    ])
  })

  it('多词分别匹配,结果按位置升序', () => {
    // 'foo' @0, 'bar' @8
    expect(findMatchRanges('foo xxx bar', 'bar foo')).toEqual([
      { start: 0, end: 3 },
      { start: 8, end: 11 },
    ])
  })

  it('重叠 / 相邻区间被合并', () => {
    // 'aa' 在 'aaaa' 中 indexOf 不重叠匹配得 [0,2],[2,4];相邻 → 合并为 [0,4]
    expect(findMatchRanges('aaaa', 'aa')).toEqual([{ start: 0, end: 4 }])
    // 多词重叠:'ab' @0..2 与 'bc' @1..3 → 合并 [0,3]
    expect(findMatchRanges('abc', 'ab bc')).toEqual([{ start: 0, end: 3 }])
  })

  it('无命中返回空', () => {
    expect(findMatchRanges('hello world', 'xyz')).toEqual([])
  })
})

/**
 * 高亮后的滚动落点。
 *
 * 「当前章」是按章标题的位置判定的(标题落在视口上沿之上 80px 内的那一章)。
 * 搜索跳转时若把命中**居中**,章标题会停在视口上半部分,判定便落到上一章 ——
 * 于是状态栏、目录高亮、右下角的编辑/书签全指向上 一章,用户改的是别的文件。
 * 滚到视口顶则章标题落到视口之外,判定与跳转目标一致。
 */
describe('highlightInContainer · 滚动落点', () => {
  it('把命中滚到视口顶部(start),不居中', () => {
    const g = globalThis as unknown as { CSS?: Record<string, unknown>; Highlight?: unknown }
    const prevCSS = g.CSS
    const prevHighlight = g.Highlight
    // jsdom 没有 CSS Custom Highlight API:补一个最小实现,好让高亮真的能跑起来。
    g.CSS = { ...(g.CSS ?? {}), highlights: new Map<string, unknown>() }
    g.Highlight = class { constructor(..._args: unknown[]) {} }

    const calls: (ScrollIntoViewOptions | undefined)[] = []
    const proto = Element.prototype as unknown as { scrollIntoView?: (o?: ScrollIntoViewOptions) => void }
    const orig = proto.scrollIntoView
    proto.scrollIntoView = function (o?: ScrollIntoViewOptions) { calls.push(o) }
    const el = document.createElement('div')
    el.innerHTML = '<p>老陈站在灯塔上，把灯芯往下拧了半格。</p>'
    document.body.appendChild(el)
    try {
      expect(highlightInContainer(el, '灯芯')).toBe(1)
      expect(calls.length).toBe(1)
      expect(calls[0]?.block, '命中应当滚到视口顶,否则当前章会判成上一章').toBe('start')
    } finally {
      if (orig) proto.scrollIntoView = orig
      else delete proto.scrollIntoView
      g.CSS = prevCSS
      g.Highlight = prevHighlight
      el.remove()
    }
  })
})

/**
 * 排队的章内高亮,和「后来的请求把它作废」。
 *
 * 章节正文异步载入,所以高亮要等目标章挂载(排一次重试)。
 * 查询词一改,先前排队的重试必须就此失效 —— 否则它落地时照着**旧词**标一遍,
 * 满篇黄底标着一个输入框里已经不存在的词,而 × 已经清不掉它。
 */
describe('scheduleHighlight · 排队的重试会被后来的请求作废', () => {
  /** 补上 jsdom 缺的 CSS Custom Highlight API 与 scrollIntoView。 */
  function stubHighlightApi() {
    const g = globalThis as unknown as { CSS?: Record<string, unknown>; Highlight?: unknown }
    const prevCSS = g.CSS
    const prevHighlight = g.Highlight
    const registry = new Map<string, unknown>()
    g.CSS = { ...(g.CSS ?? {}), highlights: registry }
    g.Highlight = class { constructor(..._args: unknown[]) {} }
    const proto = Element.prototype as unknown as { scrollIntoView?: (o?: ScrollIntoViewOptions) => void }
    const orig = proto.scrollIntoView
    proto.scrollIntoView = function () {}
    return {
      registry,
      restore() {
        if (orig) proto.scrollIntoView = orig
        else delete proto.scrollIntoView
        g.CSS = prevCSS
        g.Highlight = prevHighlight
      },
    }
  }

  function container() {
    const el = document.createElement('div')
    el.innerHTML = '<div data-chapter-id="ch-1"><p>老陈站在灯塔上，把灯芯往下拧了半格。</p></div>'
    document.body.appendChild(el)
    return el
  }

  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

  it('序号已过期 → 不落地(不照着旧词标)', async () => {
    const { registry, restore } = stubHighlightApi()
    const el = container()
    try {
      let current = 1
      scheduleHighlight({ container: el, id: 'ch-1', query: '灯芯', token: 1, currentToken: () => current, delay: 10 })
      current = 2 // 查询词改了:后来的请求把上一次作废
      await wait(80)
      expect(registry.has('cv-search'), '作废后的重试不该再标出黄底').toBe(false)
    } finally {
      restore()
      el.remove()
    }
  })

  it('序号仍是最新 → 照常高亮', async () => {
    const { registry, restore } = stubHighlightApi()
    const el = container()
    try {
      let current = 1
      scheduleHighlight({ container: el, id: 'ch-1', query: '灯芯', token: 1, currentToken: () => current, delay: 10 })
      await wait(80)
      expect(registry.has('cv-search')).toBe(true)
    } finally {
      restore()
      el.remove()
    }
  })
})
