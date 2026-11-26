import { Badge, Button, Popover, Tooltip, Typography } from 'antd'
import { EditOutlined, LeftOutlined, RightOutlined, StarFilled, StarOutlined } from '@ant-design/icons'
import { useStore } from '../store'
import { api } from '../api'
// 本文件已有局部 fmt(数字千分位),i18n 的占位符填充改名引入,避免撞名。
import { fmt as fmtI18n, LOCALE_TAG } from '../i18n'
import { estimateReadingMinutes, formatReadingTime } from '../readingTime'
import { useChapterNav } from '../useChapterNav'

export function StatusBar() {
  const t = useStore((s) => s.t)
  const lang = useStore((s) => s.lang)
  const chapters = useStore((s) => s.chapters)
  const activeId = useStore((s) => s.activeChapterId)
  const wsStatus = useStore((s) => s.wsStatus)
  const bookmarks = useStore((s) => s.bookmarks)
  const toggleBookmark = useStore((s) => s.toggleBookmark)
  const startEditing = useStore((s) => s.startEditing)
  const editing = useStore((s) => !!s.editingId)
  const { hasPrev, hasNext, goPrev, goNext } = useChapterNav()
  // 数字分组也跟着界面语言走,不写死区域。
  const fmt = (n: number) => Number(n).toLocaleString(LOCALE_TAG[lang])
  const index = activeId ? chapters.findIndex((c) => c.id === activeId) : -1
  const active = index >= 0 ? chapters[index] : undefined
  const bookmarked = !!active && bookmarks.includes(active.id)
  const bookmarkLabel = bookmarked ? t.unbookmark : t.bookmarkCurrent
  const total = chapters.reduce((n, c) => n + c.wordCount, 0)
  const readTime = formatReadingTime(estimateReadingMinutes(total), t)
  // 总进度:已读到第 (index+1) 章 / 总章数。
  const percent = chapters.length > 0 && index >= 0
    ? Math.round(((index + 1) / chapters.length) * 100)
    : 0

  // 卷内进度:当前章在所属卷中的位置(可选,轻量展示)。
  let volInfo = ''
  if (active?.volume) {
    const vol = chapters.filter((c) => c.volume === active.volume)
    const pos = vol.findIndex((c) => c.id === active.id) + 1
    if (pos > 0) volInfo = ` ${fmtI18n(t.volumePos, { pos, total: vol.length })}`
  }

  const details = (
    <div className="mb-reading-details">
      <Typography.Text type="secondary">
        {fmtI18n(t.bookSummary, { chapters: chapters.length, words: fmt(total) })}
        {readTime ? ` · ${readTime}` : ''}
        {active ? ` ${fmtI18n(t.currentChapter, { title: active.title, words: fmt(active.wordCount) })}` : ''}
        {index >= 0 ? ` ${fmtI18n(t.progressPercent, { percent })}` : ''}
        {volInfo}
      </Typography.Text>
    </div>
  )
  return (
    <>
      <progress className="mb-reading-progress" max={100} value={percent} aria-label={t.readingProgress} />
      <div className="mb-reading-bar">
        <div className="mb-reading-nav">
          <Tooltip title={t.prevChapter}>
            <Button type="text" icon={<LeftOutlined />} disabled={editing || !hasPrev} onClick={goPrev} aria-label={t.prevChapter} />
          </Tooltip>
          <Tooltip title={t.nextChapter}>
            <Button type="text" icon={<RightOutlined />} disabled={editing || !hasNext} onClick={goNext} aria-label={t.nextChapter} />
          </Tooltip>
        </div>
        <Popover trigger="click" placement="top" title={t.readingProgress} content={details}>
          <Button className="mb-reading-position" type="text" disabled={editing}>
            <span className="mb-reading-position-count">{active ? `${fmt(index + 1)} / ${fmt(chapters.length)}` : t.chapters}</span>
            {active ? <span className="mb-reading-position-title">{active.title}</span> : null}
          </Button>
        </Popover>
        {/* 静态版没有 WebSocket(浏览器后端的订阅是合成的),不显示连接指示:否则初始
            connecting 态会闪一条无意义的「连接已断开」。 */}
        {api.mode !== 'browser' && wsStatus !== 'open' ? (
          <Tooltip title={t.wsDisconnected}><span role="status" aria-label={t.wsDisconnected}><Badge status="warning" /></span></Tooltip>
        ) : null}
        <div className="mb-reading-actions">
          <Tooltip title={bookmarkLabel}>
            <Button
              type="text"
              disabled={editing || !active}
              icon={bookmarked ? <StarFilled className="mb-bookmarked" /> : <StarOutlined />}
              aria-label={bookmarkLabel}
              aria-pressed={bookmarked}
              onClick={() => { if (active) toggleBookmark(active.id) }}
            >
              <span className="mb-toolbar-label">{bookmarkLabel}</span>
            </Button>
          </Tooltip>
          {api.canEdit ? (
            <Tooltip title={t.editCurrentChapter}>
              <Button
                disabled={editing || !active}
                icon={<EditOutlined />}
                aria-label={t.editCurrentChapter}
                onClick={() => { if (active) startEditing(active.id) }}
              >
                <span className="mb-toolbar-label">{t.editChapter}</span>
              </Button>
            </Tooltip>
          ) : null}
        </div>
      </div>
    </>
  )
}
