import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, waitFor } from '@testing-library/react'
import { App as AntdApp } from 'antd'
import { ChapterEditor } from '../../client/src/components/ChapterEditor'
import { api } from '../../client/src/api'
import { useStore } from '../../client/src/store'
import type { Backend } from '../../client/src/backend/types'
import type { Chapter } from '../../shared/types'

/**
 * 编辑器未保存草稿的页面级保护。
 *
 * 抽屉关闭有确认弹窗,但刷新 / 关标签页 / 浏览器崩溃会绕过它 —— 草稿只在内存里,
 * 悄无声息就没了。脏的时候挂 beforeunload,让浏览器自己问一句。
 */
const CHAPTER: Chapter = {
  id: 'ch-1', path: 'a.md', volume: null, title: '第一章', ext: 'md', mtime: 1, wordCount: 10,
}
const ORIGINAL = '# 第一章\n\n正文。'

/** 触发一次 beforeunload,返回是否被拦下。 */
function fireBeforeUnload(): boolean {
  const e = new Event('beforeunload', { cancelable: true })
  window.dispatchEvent(e)
  return e.defaultPrevented
}

describe('章节编辑器 · 页面关闭保护', () => {
  afterEach(() => {
    useStore.setState({ editText: null, editBaseMtime: 0 })
    vi.restoreAllMocks()
  })

  it('草稿未保存时拦一下;与已保存内容一致时不拦', async () => {
    vi.spyOn(api as unknown as Required<Backend>, 'raw').mockResolvedValue({ content: ORIGINAL, mtime: 1 })
    render(<AntdApp component={false}><ChapterEditor chapter={CHAPTER} /></AntdApp>)

    // 等正文载入完(快照就位)
    await waitFor(() => expect(useStore.getState().editText).toBe(ORIGINAL))
    expect(fireBeforeUnload(), '刚载入、内容与磁盘一致,不该拦').toBe(false)

    // 改了但没保存
    useStore.getState().setEditText('# 第一章\n\n改了但没存。')
    await waitFor(() => expect(fireBeforeUnload(), '有未保存草稿时应当拦一下').toBe(true))

    // 改回与已保存内容一致 → 不再拦
    useStore.getState().setEditText(ORIGINAL)
    await waitFor(() => expect(fireBeforeUnload(), '没有未保存内容时不该拦').toBe(false))
  })
})
