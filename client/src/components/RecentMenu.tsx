import { useEffect, useRef, useState } from 'react'
import { App, Button, Empty, Popover, Spin, Typography } from 'antd'
import { ClockCircleOutlined } from '@ant-design/icons'
import { api } from '../api'
import { abortable } from '../abortable'
import { useStore } from '../store'
import { fmt, LOCALE_TAG } from '../i18n'
import type { RecentSource } from '../backend/types'
import { RecentSources } from './RecentSources'

/**
 * 顶栏「最近打开」快捷入口:列出最近来源,点选切换、× 移除。两端共用——
 * 服务端版与静态版都实现了 Backend.listRecents/openRecent/removeRecent;静态版切库后还要
 * 自己重取章节并广播 cv:reset(服务端由 WS reset 推送),故 openRecent 里按 mode 分支。
 * 当前来源按已打开的书库匹配，避免把已移除或未成功恢复的最近项目标为当前。
 */
export function RecentMenu({ quiet }: { quiet?: boolean }) {
  const { message } = App.useApp()
  const t = useStore((s) => s.t)
  const lang = useStore((s) => s.lang)
  const setChapters = useStore((s) => s.setChapters)
  const root = useStore((s) => s.root)
  const [recents, setRecents] = useState<RecentSource[]>([])
  const [open, setOpen] = useState(false)
  const [phase, setPhase] = useState<'authorizing' | 'reading' | null>(null)
  const opening = useRef<AbortController | null>(null)

  const refresh = () => { void api.listRecents?.()?.then(setRecents).catch(() => {}) }
  useEffect(() => {
    refresh()
    // 切库(WS reset / 静态重载)后刷新列表,使「当前」标记与置顶顺序跟上。
    const h = () => refresh()
    window.addEventListener('cv:reset', h)
    return () => window.removeEventListener('cv:reset', h)
  }, [])

  const openRecent = async (recent: RecentSource) => {
    if (opening.current) return
    const controller = new AbortController()
    opening.current = controller
    setPhase(api.mode === 'browser' ? 'authorizing' : 'reading')
    try {
      const opened = api.mode === 'browser'
        ? await abortable(controller.signal, async () => api.openRecent?.(recent, controller.signal, () => setPhase('reading')))
        : await api.openRecent?.(recent)
      if (!opened) throw new Error()
      if (api.mode === 'browser') {
        const chapters = await api.chapters()
        setChapters(chapters)
        window.dispatchEvent(new Event('cv:reset'))
        void message.success(fmt(api.canEdit ? t.localOpened : t.localOpenedReadOnly, {
          name: recent.name, count: chapters.length.toLocaleString(LOCALE_TAG[lang]),
        }))
      }
      refresh()
      setOpen(false)
    } catch {
      if (!controller.signal.aborted) void message.error(api.mode === 'browser' ? t.cannotOpenReauth : t.openFailed)
    } finally {
      opening.current = null
      setPhase(null)
    }
  }
  const remove = (id: number) => { void api.removeRecent?.(id)?.then(refresh).catch(() => message.error(t.actionFailed)) }

  // 后端未实现「最近」能力时不渲染(理论上两端都已实现)。
  if (!api.listRecents) return null
  // 网页版同名句柄不提供路径，只有唯一匹配时才能标记当前来源。
  const current = recents.filter((r) => r.path ? r.path === root : api.canEdit && r.name === root)

  const content = phase ? (
    <div className="mb-source-status" role="status">
      <Spin size="small" />
      <span>{phase === 'authorizing' ? t.localAuthorizing : t.localReading}</span>
      {api.mode === 'browser' ? <Button size="small" onClick={() => opening.current?.abort()}>{t.cancel}</Button> : null}
    </div>
  ) : recents.length === 0 ? (
    <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t.noRecent} style={{ margin: '8px 0' }} />
  ) : (
    <div className="mb-recent-popover">
      <RecentSources
        sources={recents}
        currentId={current.length === 1 ? current[0].id : undefined}
        onOpen={openRecent}
        onRemove={remove}
      />
    </div>
  )

  return (
    <Popover
      content={content}
      title={<Typography.Text>{t.recentSources}</Typography.Text>}
      trigger="click"
      placement="bottomRight"
      open={open}
      onOpenChange={(v) => { setOpen(v); if (v) refresh() }}
    >
      <Button type={quiet ? 'text' : undefined} icon={<ClockCircleOutlined />} aria-label={t.recentSources} title={t.recentSources} aria-expanded={open} />
    </Popover>
  )
}
