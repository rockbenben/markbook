import { describe, it, expect } from 'vitest'
import { EditorState } from '@codemirror/state'
import { EditorView, keymap } from '@codemirror/view'
import { undo, redo, historyField } from '@codemirror/commands'
import { editorExtensions } from '../../client/src/components/ChapterEditor'

/**
 * 章节编辑器的撤销。
 *
 * 这一节保存时直接写回用户源文件,撤销不是"锦上添花",是"改错了还能回来"的底线。
 * CodeMirror 的 undo 命令依赖 history() 扩展提供的历史栈;扩展缺席时命令静默空转,
 * 按 Ctrl+Z 一点反应都没有,编辑器就变成了不能撤销的编辑器。
 */
describe('章节编辑器 · 撤销', () => {
  it('状态里有历史栈(缺了它 undo 命令只会空转)', () => {
    const state = EditorState.create({ doc: 'abc', extensions: editorExtensions() })
    expect(state.field(historyField, false)).toBeTruthy()
  })

  it('绑了 Ctrl+Z / Ctrl+Y 快捷键(光有历史栈,没键位也等于没有)', () => {
    const state = EditorState.create({ doc: 'abc', extensions: editorExtensions() })
    const keys = state.facet(keymap).flat().map((b) => b.key)
    expect(keys, '没绑上 Ctrl+Z').toContain('Mod-z')
    expect(keys, '没绑上 Ctrl+Y / Ctrl+Shift+Z').toContain('Mod-y')
  })

  it('改一个字之后能撤销回去,也能重做回来', () => {
    const view = new EditorView({
      state: EditorState.create({ doc: 'abc', extensions: editorExtensions() }),
      parent: document.body,
    })
    try {
      view.dispatch({ changes: { from: 3, insert: 'd' } })
      expect(view.state.doc.toString()).toBe('abcd')

      expect(undo({ state: view.state, dispatch: (tr) => view.dispatch(tr) }), 'Ctrl+Z 没有撤销成功').toBe(true)
      expect(view.state.doc.toString()).toBe('abc')

      expect(redo({ state: view.state, dispatch: (tr) => view.dispatch(tr) }), 'Ctrl+Shift+Z 没有重做成功').toBe(true)
      expect(view.state.doc.toString()).toBe('abcd')
    } finally {
      view.destroy()
    }
  })
})
