import { useEffect, useRef, useState } from 'react'
import { Alert, App, Button, Spin, Typography } from 'antd'
import { ArrowRightOutlined, CloseOutlined, FolderOutlined, FileTextOutlined, LockOutlined } from '@ant-design/icons'
import { api } from '../api'
import { abortable } from '../abortable'
import { useStore } from '../store'
import { supportsFsAccess, supportsFilePicker } from '../backend/fsAccess'
import { fmt, LOCALE_TAG, type UIStrings } from '../i18n'

type Recent = { id: number; name: string; kind: string }
type Phase = 'selecting' | 'reading'

function sourceErrorText(error: unknown, t: UIStrings, fallback: string): string {
  const e = error as { name?: string; body?: { error?: string } } | null
  if (e?.name === 'NotAllowedError' || e?.name === 'SecurityError') return t.localPermissionDenied
  if (e?.name === 'NotFoundError') return t.cannotOpenReauth
  if (e?.body?.error === 'no_text_files') return t.noTextFiles
  if (e?.body?.error === 'unsupported_text_file') return t.unsupportedTextFile
  return fallback
}

/**
 * 静态(浏览器)模式下选择 / 切换书库的统一入口:隐私说明 + 最近来源(可一键切换)+
 * 选择文件夹 / 文件(可编辑)+ 上传文件夹 / 文件(只读)。同时用于空状态首屏、设置面板与顶栏「打开书库」弹窗。
 */
export function SourcePicker({ onOpened, onBusyChange, compact }: {
  onOpened?: () => void
  onBusyChange?: (busy: boolean) => void
  compact?: boolean
}) {
  const { message } = App.useApp()
  const t = useStore((s) => s.t)
  const lang = useStore((s) => s.lang)
  const setChapters = useStore((s) => s.setChapters)
  const [recents, setRecents] = useState<Recent[]>([])
  const [phase, setPhase] = useState<Phase | null>(null)
  const [cancelled, setCancelled] = useState(false)
  const busy = phase !== null
  const [error, setError] = useState<string | null>(null)
  const fsAccess = supportsFsAccess()
  const filePicker = supportsFilePicker()
  const uploadFolderRef = useRef<HTMLInputElement>(null)
  const uploadFileRef = useRef<HTMLInputElement>(null)
  const opening = useRef<AbortController | null>(null)

  const refreshRecents = () => { void api.listRecents?.()?.then(setRecents).catch(() => {}) }
  useEffect(() => {
    refreshRecents()
    const folder = uploadFolderRef.current
    const file = uploadFileRef.current
    // 系统文件选择框被取消时不触发 change:单独听 cancel,否则状态行给不出「已取消」。
    const onCancel = () => { setError(null); setCancelled(true) }
    folder?.setAttribute('webkitdirectory', '')
    folder?.addEventListener('cancel', onCancel)
    file?.addEventListener('cancel', onCancel)
    return () => {
      folder?.removeEventListener('cancel', onCancel)
      file?.removeEventListener('cancel', onCancel)
    }
  }, [])

  /** 打开来源的统一流程:fn 返回 null = 用户取消(不报错);成功后重取章节、广播 reset 并提示。 */
  async function run(fn: (signal: AbortSignal) => Promise<string | null>, errMsg: string, initialPhase: Phase = 'reading') {
    if (opening.current) return
    const controller = new AbortController()
    opening.current = controller
    onBusyChange?.(true)
    setPhase(initialPhase)
    setError(null)
    setCancelled(false)
    try {
      const name = await abortable(controller.signal, () => fn(controller.signal))
      if (name === null) { setCancelled(true); return }
      const chapters = await api.chapters()
      setChapters(chapters)
      window.dispatchEvent(new Event('cv:reset'))
      void message.success(fmt(api.canEdit ? t.localOpened : t.localOpenedReadOnly, {
        name, count: chapters.length.toLocaleString(LOCALE_TAG[lang]),
      }))
      if (onOpened) onOpened()
      else refreshRecents()
    } catch (error) {
      if (controller.signal.aborted) setCancelled(true)
      else setError(sourceErrorText(error, t, errMsg))
    } finally {
      opening.current = null
      setPhase(null)
      onBusyChange?.(false)
    }
  }

  const reading = () => setPhase('reading')
  const pickFolder = () => run(async (signal) => (await api.pickRoot?.(reading, signal))?.root ?? null, t.readFolderFailed, 'selecting')
  const pickFile = () => run(async (signal) => (await api.pickFile?.(reading, signal))?.root ?? null, t.readFileFailed, 'selecting')
  const onFolderUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files ? Array.from(e.target.files) : []
    e.target.value = ''
    if (files.length) void run(async (signal) => (await api.loadFiles?.(files, signal))?.root ?? null, t.readFolderFailed)
  }
  const onFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (f) void run(async (signal) => (await api.loadSingleFile?.(f, signal))?.root ?? null, t.readFileFailed)
  }
  const openRecent = (r: Recent) => run(async (signal) => {
    if (!await api.openRecent?.(r.id, signal)) throw new Error()
    return r.name
  }, t.cannotOpenReauth)
  const removeRecent = (id: number) => { void api.removeRecent?.(id)?.then(refreshRecents).catch(() => setError(t.actionFailed)) }
  const openSample = () => run(async () => { await api.loadSample?.(); return t.sampleTitle }, t.loadSampleFailed)

  return (
    <div className="mb-source">
      {compact ? <Typography.Text type="secondary">{t.localSourceHint}</Typography.Text> : null}
      <div className="mb-source-actions">
        <Button
          type="primary"
          size={compact ? 'middle' : 'large'}
          icon={<FolderOutlined />}
          onClick={fsAccess ? pickFolder : () => uploadFolderRef.current?.click()}
          disabled={busy}
          aria-label={t.openFolder}
        >
          {t.openFolder}
        </Button>
        <Button
          size={compact ? 'middle' : 'large'}
          icon={<FileTextOutlined />}
          onClick={filePicker ? pickFile : () => uploadFileRef.current?.click()}
          disabled={busy}
          aria-label={t.openSingleFile}
        >
          {t.openSingleFile}
        </Button>
        {!fsAccess ? <input ref={uploadFolderRef} type="file" multiple hidden style={{ display: 'none' }} onChange={onFolderUpload} /> : null}
        {!filePicker ? <input ref={uploadFileRef} type="file" accept=".md,.txt" hidden style={{ display: 'none' }} onChange={onFileUpload} /> : null}
      </div>
      {!fsAccess && !filePicker ? <Typography.Text type="secondary">{t.readOnlyHint}</Typography.Text> : null}
      {phase || cancelled ? (
        <div className="mb-source-status" role="status">
          {busy ? <Spin size="small" /> : null}
          <span>{phase === 'reading' ? t.localReading : phase === 'selecting' ? t.localSelecting : t.localCancelled}</span>
          {phase === 'reading' ? <Button size="small" onClick={() => opening.current?.abort()}>{t.cancel}</Button> : null}
        </div>
      ) : null}
      {error ? <Alert type="error" showIcon message={error} /> : null}
      {api.loadSample && !compact ? (
        <Button type="link" className="mb-source-sample" onClick={openSample} loading={busy} icon={<ArrowRightOutlined />} iconPlacement="end">
          {t.trySample}
        </Button>
      ) : null}

      {recents.length > 0 ? (
        <section className="mb-source-recent">
          <h2>{t.recentSources}</h2>
          <ul>
            {recents.map((r) => (
              <li key={r.id}>
                <button type="button" className="mb-recent-link" disabled={busy} onClick={() => openRecent(r)} title={r.name}>
                  {r.kind === 'file' ? <FileTextOutlined /> : <FolderOutlined />}
                  <span>{r.name}</span>
                </button>
                <Button type="text" size="small" disabled={busy} icon={<CloseOutlined />} aria-label={t.remove} onClick={() => removeRecent(r.id)} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {compact ? null : (
        <div className="mb-trust" title={t.trustNote}><LockOutlined /> {t.localOnlyBadge}</div>
      )}
    </div>
  )
}
