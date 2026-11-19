import { describe, it, expect, vi } from 'vitest'
import { createElement } from 'react'
import { act, render } from '@testing-library/react'
import { AggregatedView, resolveActiveChapter } from '../../client/src/components/AggregatedView'
import { api } from '../../client/src/api'
import { useStore } from '../../client/src/store'

const observeList = vi.hoisted(() => vi.fn())
vi.mock('react-virtuoso', () => ({
  Virtuoso: (props: { initialTopMostItemIndex: number }) => {
    observeList(props.initialTopMostItemIndex)
    return null
  },
}))

/**
 * 显式跳转后的「当前章」。
 *
 * 跳转落点常在上一章的尾巴上(虚拟列表高度随正文载入而变),滚动侦测算出的会是上一章;
 * 于是状态栏的翻章/编辑/书签、目录高亮全指向上一章 —— 用户看着第二章点编辑,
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
    expect(resolveActiveChapter('a', null, IDS)).toBeNull()
    expect(resolveActiveChapter('c', null, IDS)).toBeNull()
    expect(resolveActiveChapter(null, null, IDS)).toBeNull()
  })
})

it('恢复书库完成后，无需滚动事件就同步正文和当前章', async () => {
  const key = 'cv-last-chapter:nzxho8'
  const previous = useStore.getState()
  const config = vi.spyOn(api, 'getConfig').mockResolvedValue({
    root: 'LargeReadingTest.txt', ignore: [], sortMode: 'path', titleSource: 'heading',
  })
  localStorage.setItem(key, 'c')
  useStore.setState({
    chapters: IDS.map(id => ({ id, path: id + '.txt', title: id, ext: 'txt', volume: null, mtime: 0, wordCount: 0 })),
    activeChapterId: null,
    loaded: true,
  })
  const view = render(createElement(AggregatedView, { restoring: true }))
  try {
    await act(async () => {})
    expect(config).toHaveBeenCalled()
    expect(observeList).not.toHaveBeenCalled()
    expect(useStore.getState().activeChapterId).toBeNull()
    view.rerender(createElement(AggregatedView, { restoring: false }))
    expect(observeList).toHaveBeenNthCalledWith(1, 2)
    expect(useStore.getState().activeChapterId).toBe('c')
  } finally {
    view.unmount()
    useStore.setState(previous)
    config.mockRestore()
    localStorage.removeItem(key)
  }
})
