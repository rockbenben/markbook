import { describe, it, expect } from 'vitest'
import { resolveActiveChapter } from '../../client/src/components/AggregatedView'

/**
 * 显式跳转后的「当前章」。
 *
 * 跳转落点常在上一章的尾巴上(虚拟列表高度随正文载入而变),滚动侦测算出的会是上一章;
 * 于是状态栏、目录高亮、右下角的编辑/书签全指向上 一章 —— 用户看着第二章点编辑,
 * 却打开了第一章(写错文件)。所以显式跳转后以目标为准,读者翻走再交还侦测。
 */
const IDS = ['a', 'b', 'c', 'd']

describe('resolveActiveChapter', () => {
  it('没有钉住时用侦测算出的章节', () => {
    expect(resolveActiveChapter(null, 'b', IDS)).toBe('b')
  })

  it('算出的就是目标时用目标', () => {
    expect(resolveActiveChapter('c', 'c', IDS)).toBe('c')
  })

  it('算出的还是目标的前一章(跳转落点偏差)时,仍算目标', () => {
    expect(resolveActiveChapter('c', 'b', IDS)).toBe('c')
  })

  it('读者翻到别处(算出的不是目标、也不是它的前一章)时交还侦测', () => {
    expect(resolveActiveChapter('c', 'd', IDS)).toBe('d')
    expect(resolveActiveChapter('c', 'a', IDS)).toBe('a')
  })

  it('算不出章节时不硬凑', () => {
    expect(resolveActiveChapter('c', null, IDS)).toBeNull()
    expect(resolveActiveChapter(null, null, IDS)).toBeNull()
  })
})
