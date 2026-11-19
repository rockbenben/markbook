import { useEffect, useState, type ReactNode } from 'react'
import { App, Button, Empty, List, Modal, Popover, Segmented, Tooltip } from 'antd'
import {
  BookOutlined, BulbOutlined, CloseOutlined, EllipsisOutlined, FolderOpenOutlined, FullscreenOutlined, GithubOutlined,
  MenuFoldOutlined, MenuUnfoldOutlined, MoonOutlined, ReloadOutlined, SettingOutlined,
} from '@ant-design/icons'
import { useStore, type ViewMode } from '../store'
import { CJK_WORDMARK } from '../i18n'
import { api } from '../api'
import { BrandMark } from './BrandMark'
import { SearchBox } from './SearchBox'
import { ReplaceModal } from './ReplaceModal'
import { TidyModal } from './TidyModal'
import { SettingsPanel } from './SettingsPanel'
import { ReadingSettings } from './ReadingSettings'
import { ExportModal } from './ExportModal'
import { RecentMenu } from './RecentMenu'
import { SourcePicker } from './SourcePicker'

const REPO_URL = 'https://github.com/rockbenben/markbook'

function jumpTo(id: string) {
  window.dispatchEvent(new CustomEvent('cv:jump', { detail: id }))
}

function BookmarksMenu() {
  const t = useStore((s) => s.t)
  // 受控:选了书签就收起 —— 否则 280px 的浮层会压在刚跳到的正文开头上。
  // (RecentMenu 早就是受控的,这里补齐一致性。)
  const [open, setOpen] = useState(false)
  const chapters = useStore((s) => s.chapters)
  const bookmarks = useStore((s) => s.bookmarks)
  const toggleBookmark = useStore((s) => s.toggleBookmark)
  const items = bookmarks
    .map((id) => chapters.find((c) => c.id === id))
    .filter((c): c is NonNullable<typeof c> => !!c)

  const content = items.length === 0 ? (
    <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t.noBookmarks} style={{ margin: '8px 0' }} />
  ) : (
    <List
      size="small"
      className="mb-bookmarks-list"
      dataSource={items}
      renderItem={(c) => (
        <List.Item
          actions={[
            <Button
              key="rm"
              type="text"
              size="small"
              aria-label={t.removeBookmark}
              icon={<CloseOutlined />}
              onClick={() => toggleBookmark(c.id)}
            />,
          ]}
        >
          <button className="mb-bookmark-link" type="button" onClick={() => { jumpTo(c.id); setOpen(false) }}>
            <span>{c.title}</span>
            {c.volume ? <small>{c.volume}</small> : null}
          </button>
        </List.Item>
      )}
    />
  )

  return (
    <Popover content={content} title={t.bookmarks} trigger="click" placement="bottomRight" open={open} onOpenChange={setOpen}>
      <Button type="text" icon={<BookOutlined />} aria-label={t.bookmarks} title={t.bookmarks} aria-expanded={open}>
        <span className="mb-toolbar-label">{t.bookmarks}</span>
      </Button>
    </Popover>
  )
}

/**
 * 顶栏「更多」菜单。
 *
 * 低频的库级动作和偏好设置集中在同一个入口。
 */
function MoreMenu({ hasBook, extra }: { hasBook: boolean; extra: (close: () => void) => ReactNode }) {
  const t = useStore((s) => s.t)
  const [open, setOpen] = useState(false)
  const [tipOpen, setTipOpen] = useState(false)
  const close = () => setOpen(false)
  // 打开菜单时顺手把 tooltip 关掉:触屏上没有 mouseleave,tipOpen 会一直是 true,
  // 菜单一收起 tooltip 就弹回来,盖在刚打开的弹窗上。
  const openMenu = (v: boolean) => { setOpen(v); if (v) setTipOpen(false) }
  const content = (
    <div className="cv-more">
      {extra(close)}
      <div className="cv-more-rule" />
      <div className="cv-more-group" onClick={close}>
        {hasBook && api.canEdit ? <ReplaceModal /> : null}
        {hasBook && api.canEdit && api.tidy ? <TidyModal /> : null}
        {hasBook && api.canExport ? <ExportModal /> : null}
        <Button icon={<GithubOutlined />} href={REPO_URL} target="_blank" rel="noopener noreferrer">
          {t.repo}
        </Button>
      </div>
    </div>
  )
  return (
    <Popover content={content} trigger="click" placement="bottomRight" open={open} onOpenChange={openMenu}>
      {/* 展开时强制收起 tooltip,否则它会盖住菜单第一项。 */}
      <Tooltip title={t.more} open={tipOpen && !open} onOpenChange={setTipOpen}>
        <Button type="text" icon={<EllipsisOutlined />} aria-label={t.more} aria-expanded={open} />
      </Tooltip>
    </Popover>
  )
}

interface ToolbarProps {
  tocCollapsed: boolean
  onToggleToc: () => void
}

export function Toolbar({ tocCollapsed, onToggleToc }: ToolbarProps) {
  const t = useStore((s) => s.t)
  const cjkWordmark = CJK_WORDMARK[useStore((s) => s.lang)]
  const hasBook = useStore((s) => s.chapters.length > 0)
  const globalView = useStore((s) => s.globalView)
  const setGlobalView = useStore((s) => s.setGlobalView)
  const theme = useStore((s) => s.theme)
  const toggleTheme = useStore((s) => s.toggleTheme)
  // 非「默认」阅读背景下明暗由背景决定(见 App 的 isDark),手动主题切换无效:禁用并在菜单里说明。
  const themeLocked = useStore((s) => s.reading.paper !== 'default')
  const setChapters = useStore((s) => s.setChapters)
  const refreshContent = useStore((s) => s.refreshContent)
  const toggleImmersive = useStore((s) => s.toggleImmersive)
  const { message } = App.useApp()
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [sourceOpen, setSourceOpen] = useState(false)
  const [sourceBusy, setSourceBusy] = useState(false)

  const openSource = () => {
    if (api.mode === 'browser') setSourceOpen(true)
    else setSettingsOpen(true)
  }
  useEffect(() => {
    const open = () => setSettingsOpen(true)
    window.addEventListener('cv:open-settings', open)
    return () => window.removeEventListener('cv:open-settings', open)
  }, [])

  const doRefresh = async () => {
    try {
      await api.reload?.()
      refreshContent()
      setChapters(await api.chapters())
    } catch {
      message.error(t.actionFailed)
    }
  }
  const themeLabel = theme === 'light' ? t.toDark : t.toLight

  return (
    <div className={hasBook ? 'mb-toolbar mb-toolbar-reading' : 'mb-toolbar'}>
      <span className={cjkWordmark ? 'mb-brand' : 'mb-brand mb-brand-latin'} title={t.appName}>
        <BrandMark size={30} />
        {cjkWordmark ? <span className="mb-brand-cn">文集</span> : null}
        <span className="mb-brand-en">MarkBook</span>
      </span>
      {hasBook ? (
        <>
          <Button className="mb-toolbar-source" icon={<FolderOpenOutlined />} onClick={openSource} aria-label={t.openSource}>
            {t.openSource}
          </Button>
          <Tooltip title={tocCollapsed ? t.showToc : t.hideToc}>
            <Button
              type="text"
              icon={tocCollapsed ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />}
              onClick={onToggleToc}
              aria-label={t.toc}
              aria-expanded={!tocCollapsed}
            >
              <span className="mb-toolbar-label">{t.toc}</span>
            </Button>
          </Tooltip>
          <SearchBox />
          <div className="mb-toolbar-tools">
            <ReadingSettings />
            <BookmarksMenu />
            <div className="mb-toolbar-recents"><RecentMenu quiet /></div>
          </div>
        </>
      ) : (
        <>
          <Button className="mb-toolbar-settings" type="text" icon={<SettingOutlined />} onClick={() => setSettingsOpen(true)} aria-label={t.settings}>
            {t.settings}
          </Button>
          {api.mode === 'server' ? <RecentMenu quiet /> : null}
        </>
      )}
      <MoreMenu hasBook={hasBook} extra={(close) => (
        <>
          {hasBook ? (
            <>
              <Button className="mb-more-source" icon={<FolderOpenOutlined />} onClick={() => { close(); openSource() }}>
                {t.openSource}
              </Button>
              <div className="cv-more-seg">
                <Segmented<ViewMode> options={[
                  { label: t.viewRender, value: 'render' },
                  { label: t.viewSource, value: 'source' },
                ]} value={globalView} onChange={setGlobalView} />
              </div>
              <Button icon={<FullscreenOutlined />} onClick={() => { close(); toggleImmersive() }}>{t.immersive}</Button>
              <Button icon={<ReloadOutlined />} onClick={() => { close(); void doRefresh() }}>{t.refresh}</Button>
              <Button icon={<SettingOutlined />} onClick={() => { close(); setSettingsOpen(true) }}>{t.settings}</Button>
            </>
          ) : null}
          <Button
            icon={theme === 'light' ? <MoonOutlined /> : <BulbOutlined />}
            disabled={themeLocked}
            onClick={toggleTheme}
            title={themeLocked ? t.themeLockedHint : undefined}
          >
            {themeLabel}
          </Button>
          {themeLocked ? <small className="mb-theme-hint">{t.themeLockedHint}</small> : null}
        </>
      )} />
      {settingsOpen ? <SettingsPanel onClose={() => setSettingsOpen(false)} /> : null}
      <Modal
        title={t.openSource}
        open={sourceOpen}
        onCancel={() => setSourceOpen(false)}
        closable={!sourceBusy}
        keyboard={!sourceBusy}
        mask={{ closable: !sourceBusy }}
        footer={null}
        destroyOnHidden
      >
        <SourcePicker compact onOpened={() => setSourceOpen(false)} onBusyChange={setSourceBusy} />
      </Modal>
    </div>
  )
}
