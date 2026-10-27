import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, waitFor } from '@testing-library/react'
import { App as AntdApp } from 'antd'
import { ChapterEditor } from '../../client/src/components/ChapterEditor'
import { api } from '../../client/src/api'
import { useStore } from '../../client/src/store'
import type { Backend } from '../../client/src/backend/types'
import type { Chapter } from '../../shared/types'

/**
 * 编辑器双栏右侧的预览。
 *
 * 预览的用处是「所见即读者所得」:用户在双栏里看到的,就该是书里呈现的样子。
 * 以前预览直接渲染源文,于是 YAML frontmatter 被当成正文渲染出来 ——
 * 标题行外多一条 --- 和一行 "title: …",和阅读视图完全对不上。
 */
const MD_WITH_FRONTMATTER = [
  '---',
  'title: 第二章 名单',
  'tags: [随笔]',
  '---',
  '',
  '## 1',
  '',
  '值班室的桌上摊着一本硬皮本子。',
].join('\n')

const CHAPTER: Chapter = {
  id: 'ch-1', path: '第二卷 深处/第002章 名单.md', volume: '第二卷 深处',
  title: '第二章 名单', ext: 'md', mtime: 1, wordCount: 12,
}

describe('章节编辑器 · 预览', () => {
  afterEach(() => {
    useStore.setState({ editText: null, editBaseMtime: 0 })
    vi.restoreAllMocks()
  })

  function renderEditor(content: string) {
    vi.spyOn(api as unknown as Required<Backend>, 'raw').mockResolvedValue({ content, mtime: 1 })
    vi.spyOn(api as unknown as Required<Backend>, 'save').mockResolvedValue({ content, mtime: 2 })
    useStore.setState({ editText: null, editBaseMtime: 0 })
    render(<AntdApp component={false}><ChapterEditor chapter={CHAPTER} /></AntdApp>)
  }

  it('frontmatter 不进正文(读者看到的就是预览)', async () => {
    renderEditor(MD_WITH_FRONTMATTER)
    await waitFor(() => expect(document.querySelector('.chapter-editor-preview')).toBeTruthy())
    const preview = document.querySelector('.chapter-editor-preview')!
    expect(preview.textContent).not.toContain('title: 第二章 名单')
    expect(preview.textContent).not.toContain('tags:')
    // 真正的正文还在
    expect(preview.textContent).toContain('值班室的桌上摊着一本硬皮本子。')
  })

  it('frontmatter 不再渲染成一条 --- 分隔线', async () => {
    renderEditor(MD_WITH_FRONTMATTER)
    await waitFor(() => expect(document.querySelector('.chapter-editor-preview')).toBeTruthy())
    expect(document.querySelectorAll('.chapter-editor-preview hr').length).toBe(0)
  })

  it('与标题重复的首行标题不再出现两次', async () => {
    renderEditor(['# 第二章 名单', '', '正文一句。'].join('\n'))
    await waitFor(() => expect(document.querySelector('.chapter-editor-preview')).toBeTruthy())
    const preview = document.querySelector('.chapter-editor-preview')!
    expect(preview.textContent).not.toContain('第二章 名单')
    expect(preview.textContent).toContain('正文一句。')
  })

  it('正文照常渲染(不是把预览清空)', async () => {
    renderEditor(MD_WITH_FRONTMATTER)
    await waitFor(() => expect(document.querySelector('.chapter-editor-preview')).toBeTruthy())
    const preview = document.querySelector('.chapter-editor-preview')!
    expect(preview.textContent).toContain('值班室的桌上摊着一本硬皮本子。')
    expect(preview.querySelector('p')).toBeTruthy()
  })
})
