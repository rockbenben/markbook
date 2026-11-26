import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { ChapterOutline } from '../../client/src/components/ChapterOutline'

const items = [
  { depth: 2, text: '引言', slug: 'intro' },
  { depth: 3, text: '背景', slug: 'bg' },
]

describe('ChapterOutline', () => {
  it('列出标题,点击触发 onJump(slug)', () => {
    const onJump = vi.fn()
    render(<ChapterOutline items={items} onJump={onJump} />)
    expect(screen.getByText('引言')).toBeTruthy()
    fireEvent.click(screen.getByText('背景'))
    expect(onJump).toHaveBeenCalledWith('bg')
  })

  it('条目标题是按钮(键盘可达),面板与折叠态对读屏可辨', () => {
    render(<ChapterOutline items={items} onJump={() => {}} />)
    // 带名字的互补地标:aria-label 挂在 aside 上才读得出来。
    expect(screen.getByRole('complementary', { name: '章内大纲' })).toBeTruthy()
    const toggle = screen.getByRole('button', { name: '大纲' })
    expect(toggle.getAttribute('aria-expanded')).toBe('true')
    const list = screen.getByRole('list')
    expect(toggle.getAttribute('aria-controls')).toBe(list.id)
    // 无 href 的 <a> 不在 Tab 顺序里,必须是真的 button。
    expect(screen.getByRole('button', { name: '背景' }).tagName).toBe('BUTTON')
    fireEvent.click(toggle)
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
    expect(screen.queryByRole('list')).toBeNull()
  })

  it('少于 2 个标题不渲染', () => {
    const { container } = render(
      <ChapterOutline items={[{ depth: 2, text: 'x', slug: 'x' }]} onJump={() => {}} />,
    )
    expect(container.firstChild).toBeNull()
  })
})
