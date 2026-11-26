import { useEffect, useId, useState } from 'react'
import { UnorderedListOutlined } from '@ant-design/icons'
import { useStore } from '../store'

export interface OutlineItem {
  depth: number
  text: string
  slug: string
}

/**
 * 章内大纲:列出当前 md 章节的子标题(`##`/`###`…),点击跳到对应锚点。
 * 纯展示:标题与 slug 由上层(AggregatedView)按与渲染一致的方式算好传入。少于 2 个标题不显示。
 */
export function ChapterOutline({ items, onJump }: { items: OutlineItem[]; onJump: (slug: string) => void }) {
  const t = useStore((s) => s.t)
  const [open, setOpen] = useState(true)
  const listId = useId()
  const shown = items.length >= 2
  // 面板是钉在视口右侧的浮层,展开到 CSS 上限宽度时会压住正文列。
  // 展开时给阅读区挂一个标记,由样式表在「会压到」的视口区间里让出轨道。
  useEffect(() => {
    if (!shown || !open) return
    document.documentElement.dataset.outlineOpen = '1'
    return () => { delete document.documentElement.dataset.outlineOpen }
  }, [shown, open])
  if (!shown) return null
  const minDepth = Math.min(...items.map((i) => i.depth))
  return (
    // <aside> 而不是带 aria-label 的 <div>:后者没有角色,那个名字读屏根本不会念。
    // aside 是带名字的互补地标,读屏可以直接跳进来。
    <aside className="chapter-outline" aria-label={t.chapterOutline}>
      <button
        type="button"
        className="chapter-outline-toggle"
        title={t.chapterOutline}
        aria-label={t.outline}
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        onClick={() => setOpen((o) => !o)}
      >
        <UnorderedListOutlined /> {t.outline}
      </button>
      {open && (
        <ul className="chapter-outline-list" id={listId}>
          {items.map((h, i) => (
            <li key={h.slug} style={{ paddingInlineStart: 8 + (h.depth - minDepth) * 12 }}>
              {/* 必须是真的 <button>:无 href 的 <a> 没有链接角色,也不进 Tab 顺序,
                  键盘用户永远点不到章内小节。 */}
              <button type="button" onClick={() => onJump(h.slug)}>{h.text}</button>
            </li>
          ))}
        </ul>
      )}
    </aside>
  )
}
