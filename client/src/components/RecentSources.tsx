import { useCallback, useEffect, useRef, useState } from 'react'
import { Button, Tag, Tooltip } from 'antd'
import { CloseOutlined, FileTextOutlined, FolderOutlined } from '@ant-design/icons'
import { api } from '../api'
import type { RecentSource } from '../backend/types'
import { LOCALE_TAG } from '../i18n'
import { useStore } from '../store'

export function useRecentSources() {
  const [recents, setRecents] = useState<RecentSource[]>([])
  const revision = useRef(0)
  const refresh = useCallback(() => {
    const current = ++revision.current
    void api.listRecents?.()?.then((sources) => {
      if (revision.current === current) setRecents(sources)
    }).catch(() => {})
  }, [])
  useEffect(() => {
    refresh()
    window.addEventListener('cv:reset', refresh)
    window.addEventListener('cv:recents', refresh)
    return () => {
      revision.current++
      window.removeEventListener('cv:reset', refresh)
      window.removeEventListener('cv:recents', refresh)
    }
  }, [refresh])
  return { recents, refresh }
}

interface RecentSourcesProps {
  sources: RecentSource[]
  onOpen: (source: RecentSource) => void
  onRemove: (source: RecentSource) => void
  currentId?: number
  disabled?: boolean
}

export function RecentSources({ sources, onOpen, onRemove, currentId, disabled }: RecentSourcesProps) {
  const t = useStore((s) => s.t)
  const lang = useStore((s) => s.lang)
  const dateTime = new Intl.DateTimeFormat(LOCALE_TAG[lang], { dateStyle: 'medium', timeStyle: 'short' })
  return (
    <ul className="mb-recent-list">
      {sources.map((source) => {
        const { id, name, path, kind, openedAt } = source
        // 保留末尾的路径分隔符，以便区分同名来源和标识根目录。
        const parentPath = path?.replace(/[/\\]+$/, '').slice(0, -name.length)
        const opened = openedAt === undefined ? null : new Date(openedAt)
        return (
          <li key={id}>
            <Tooltip
              title={path ?? name}
              trigger={['hover', 'focus']}
              styles={{ root: { maxWidth: 'min(420px, calc(100vw - 32px))' }, container: { overflowWrap: 'anywhere' } }}
            >
              <button type="button" className="mb-recent-link" disabled={disabled} onClick={() => onOpen(source)}>
                {kind === 'file' ? <FileTextOutlined aria-hidden /> : <FolderOutlined aria-hidden />}
                <span className="mb-recent-meta">
                  <span>{name}</span>
                  {parentPath ? <small dir="auto">{parentPath}</small> : null}
                  {opened ? <time dateTime={opened.toISOString()}>{dateTime.format(opened)}</time> : null}
                </span>
              </button>
            </Tooltip>
            {id === currentId ? <Tag color="success" style={{ marginInlineEnd: 0 }}>{t.current}</Tag> : null}
            <Button type="text" size="small" disabled={disabled} icon={<CloseOutlined />} aria-label={t.remove} onClick={() => onRemove(source)} />
          </li>
        )
      })}
    </ul>
  )
}
