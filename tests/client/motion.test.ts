import { afterEach, describe, expect, it } from 'vitest'
import { scrollBehavior } from '../../client/src/motion'

const originalMatchMedia = window.matchMedia

/** jsdom 没有 matchMedia:按用例注入一个只回答 reduce 查询的替身。 */
function stubReducedMotion(reduced: boolean) {
  window.matchMedia = ((query: string) => ({
    matches: reduced && query === '(prefers-reduced-motion: reduce)',
    media: query,
    onchange: null,
    addListener() {},
    removeListener() {},
    addEventListener() {},
    removeEventListener() {},
    dispatchEvent() { return false },
  })) as unknown as typeof window.matchMedia
}

afterEach(() => { window.matchMedia = originalMatchMedia })

describe('scrollBehavior', () => {
  it('默认用平滑滚动', () => {
    stubReducedMotion(false)
    expect(scrollBehavior()).toBe('smooth')
  })

  it('系统开启「减少动态效果」时退回 auto(CSS 的媒体查询管不到 JS 传入的 behavior)', () => {
    stubReducedMotion(true)
    expect(scrollBehavior()).toBe('auto')
  })
})
