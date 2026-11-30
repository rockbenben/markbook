import { useEffect, useRef, useState } from 'react'
import { App, Button, Empty, List, Popover, Spin, Tag, Typography } from 'antd'
import { ClockCircleOutlined, FolderOutlined, FileTextOutlined, CloseOutlined } from '@ant-design/icons'
import { api } from '../api'
import { abortable } from '../abortable'
import { useStore } from '../store'
import { fmt, LOCALE_TAG } from '../i18n'

type Recent = { id: number; name: string; kind: string }

/**
 * 顶栏「最近打开」快捷入口:列出最近来源,点选切换、× 移除。两端共用——
 * 服务端版与静态版都实现了 Backend.listRecents/openRecent/removeRecent;静态版切库后还要
 * 自己重取章节并广播 cv:reset(服务端由 WS reset 推送),故 openRecent 里按 mode 分支。
 * 最近列表为 MRU,队首即当前来源(切库时置顶),故首项标记「当前」。
 */
export function RecentMenu({ quiet }: { quiet?: boolean }) {
  const { message } = App.useApp()
  const t = useStore((s) => s.t)
  const lang = useStore((s) => s.lang)
  const setChapters = useStore((s) => s.setChapters)
  const [recents, setRecents] = useState<Recent[]>([])
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const opening = useRef<AbortController | null>(null)

  const refresh = () => { void api.listRecents?.()?.then(setRecents).catch(() => {}) }
  useEffect(() => {
    refresh()
    // 切库(WS reset / 静态重载)后刷新列表,使「当前」标记与置顶顺序跟上。
    const h = () => refresh()
    window.addEventListener('cv:reset', h)
    return () => window.removeEventListener('cv:reset', h)
  }, [])

  const openRecent = async (recent: Recent) => {
    if (opening.current) return
    const controller = new AbortController()
    opening.current = controller
    setBusy(true)
    try {
      const opened = api.mode === 'browser'
        ? await abortable(controller.signal, async () => api.openRecent?.(recent.id, controller.signal))
        : await api.openRecent?.(recent.id)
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
      setBusy(false)
    }
  }
  const remove = (id: number) => { void api.removeRecent?.(id)?.then(refresh).catch(() => message.error(t.actionFailed)) }

  // 后端未实现「最近」能力时不渲染(理论上两端都已实现)。
  if (!api.listRecents) return null

  const content = busy ? (
    <div className="mb-source-status" role="status">
      <Spin size="small" />
      <span>{t.localReading}</span>
      {api.mode === 'browser' ? <Button size="small" onClick={() => opening.current?.abort()}>{t.cancel}</Button> : null}
    </div>
  ) : recents.length === 0 ? (
    <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t.noRecent} style={{ margin: '8px 0' }} />
  ) : (
    <List
      size="small"
      style={{ width: 280, maxHeight: 360, overflowY: 'auto' }}
      dataSource={recents}
      renderItem={(r, i) => (
        <List.Item
          style={{ cursor: 'pointer', paddingInline: 4 }}
          onClick={() => openRecent(r)}
          actions={[
            <Button
              key="rm"
              type="text"
              size="small"
              aria-label={t.remove}
              icon={<CloseOutlined />}
              onClick={(e) => { e.stopPropagation(); remove(r.id) }}
            />,
          ]}
        >
          <List.Item.Meta
            avatar={r.kind === 'file' ? <FileTextOutlined /> : <FolderOutlined />}
            // 整行 onClick 只有鼠标能到;名字包一层真按钮,键盘与读屏才有「打开这个来源」的入口。
            title={(
              <button
                type="button"
                className="mb-recent-title"
                onClick={(e) => { e.stopPropagation(); void openRecent(r) }}
              >
                {r.name}
              </button>
            )}
            description={i === 0 ? <Tag color="success" style={{ marginInlineEnd: 0 }}>{t.current}</Tag> : undefined}
          />
        </List.Item>
      )}
    />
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
