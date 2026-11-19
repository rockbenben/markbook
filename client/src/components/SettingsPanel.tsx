import { lazy, Suspense, useEffect, useState } from 'react'
import { Alert, App, Form, Input, Modal, Select, Spin, Typography } from 'antd'
import { api } from '../api'
import { useStore } from '../store'
import { LANGS, LANG_LABELS } from '../i18n'
import { apiErrorText } from '../i18n/errors'
import { SourcePicker } from './SourcePicker'
import type { AppConfig, SortMode } from '../../../shared/types'

// 目录浏览要拉 antd Tree(含 @rc-component/tree 一串依赖),只在服务端模式打开设置时才需要 ——
// 首屏不该为它付费。
const DirectoryBrowser = lazy(() => import('./DirectoryBrowser').then((m) => ({ default: m.DirectoryBrowser })))

interface FormValues {
  root: string
  sortMode: SortMode
  titleSource: AppConfig['titleSource']
}

/** 节标题:分节本身承载「这一节归谁管」的信息,不是装饰。 */
function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="mb-set-sec">
      <h3 className="mb-set-title">{title}</h3>
      {hint ? <Typography.Text type="secondary" className="mb-set-hint">{hint}</Typography.Text> : null}
      {children}
    </section>
  )
}

export function SettingsPanel({ onClose }: { onClose: () => void }) {
  const { message } = App.useApp()
  const [form] = Form.useForm<FormValues>()
  const t = useStore((s) => s.t)
  const lang = useStore((s) => s.lang)
  const setLang = useStore((s) => s.setLang)
  const setChapters = useStore((s) => s.setChapters)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [sourceBusy, setSourceBusy] = useState(false)
  const [configState, setConfigState] = useState<'loading' | 'ready' | 'failed'>('loading')
  const [initialRoot, setInitialRoot] = useState<string | undefined>()
  // 浏览器(静态)模式:来源选择交给 SourcePicker;服务端模式用目录树。
  const browser = api.mode === 'browser'

  useEffect(() => {
    let alive = true
    void (async () => {
      try {
        const cfg = await api.getConfig()
        if (!alive) return
        form.setFieldsValue({ root: cfg.root, sortMode: cfg.sortMode, titleSource: cfg.titleSource })
        setInitialRoot(cfg.root)
        setConfigState('ready')
      } catch {
        if (alive) setConfigState('failed')
      }
    })()
    return () => { alive = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function apply() {
    if (configState !== 'ready' || busy || sourceBusy) return
    setBusy(true); setError(null)
    try {
      // 浏览器模式的来源已由 SourcePicker 载入,这里只落库排序 / 标题来源;
      // 服务端模式还要校验并提交根目录,章节列表随后由 WS reset 广播刷新。
      const v = browser ? form.getFieldsValue() : await form.validateFields()
      const cfg = await api.setConfig({
        ...(browser ? {} : { root: v.root }),
        sortMode: v.sortMode,
        titleSource: v.titleSource,
      })
      useStore.getState().applySortConfig(cfg.root, cfg.sortMode)
      if (browser) setChapters(await api.chapters())
      void message.success(t.settingsSaved)
      onClose()
    } catch (e) {
      if ((e as { errorFields?: unknown } | null)?.errorFields) return
      // 服务端的错误说明是中文硬编码;按错误码取界面语言自己的说法,英文界面不再中英混排。
      const msg = apiErrorText(e, lang, t.applyFailed)
      setError(msg)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open
      title={t.settings}
      okText={t.apply}
      cancelText={t.close}
      confirmLoading={busy}
      okButtonProps={{ disabled: configState !== 'ready' || sourceBusy }}
      cancelButtonProps={{ disabled: busy || sourceBusy }}
      closable={!busy && !sourceBusy}
      keyboard={!busy && !sourceBusy}
      onOk={apply}
      onCancel={onClose}
      mask={{ closable: !busy && !sourceBusy }}
      width={520}
      /* 内容长过视口时在体内滚,页脚(取消 / 应用)始终钉得住。
         以前整页不滚、弹窗 917px 高于 901px 视口,「应用」整条落在屏外。 */
      styles={{ body: { maxHeight: 'calc(100vh - 240px)', overflowY: 'auto', paddingBlockEnd: 4 } }}
    >
      <Section title={t.interfaceSection} hint={t.appliesImmediately}>
        <label className="mb-set-row">
          <span>{t.language}</span>
          <Select
            value={lang}
            onChange={setLang}
            aria-label={t.language}
            disabled={busy || sourceBusy}
            style={{ width: 180 }}
            options={LANGS.map((l) => ({ value: l, label: LANG_LABELS[l] }))}
          />
        </label>
      </Section>

      <div className="mb-stitch-h" aria-hidden />

      {browser ? (
        <>
          <Section title={t.librarySource}>
            <SourcePicker onBusyChange={setSourceBusy} compact />
          </Section>
          <div className="mb-stitch-h" aria-hidden />
        </>
      ) : null}
      <Section title={browser ? t.folderPreferences : t.librarySection} hint={browser ? t.folderPreferencesHint : t.appliesOnApply}>
        {configState === 'loading' || busy ? (
          <div className="mb-source-status" role="status">
            <Spin size="small" />
            {busy ? (browser ? t.saving : t.localReading) : t.loading}
          </div>
        ) : null}
        {configState === 'failed' ? <Alert type="error" showIcon message={t.settingsLoadFailed} /> : null}
        <Form form={form} layout="vertical" disabled={configState !== 'ready' || busy || sourceBusy}>
          {!browser ? (
            <>
              <Form.Item label={t.rootDir} name="root" rules={[{ required: true, message: t.rootDirRequired }]}>
                <Input placeholder={t.rootDirPlaceholder} />
              </Form.Item>
              <Form.Item label={t.browseDirs}>
                <Suspense fallback={<Spin size="small" />}>
                  <DirectoryBrowser
                    initialPath={initialRoot}
                    onSelect={(root) => form.setFieldsValue({ root })}
                  />
                </Suspense>
              </Form.Item>
            </>
          ) : null}

          <Form.Item label={t.chapterOrder} name="sortMode" extra={t.chapterOrderHint}>
            <Select
              options={[
                { value: 'path', label: t.orderByFilename },
                { value: 'global', label: t.orderByTitle },
                { value: 'volume', label: t.orderByVolume },
                { value: 'manual', label: t.orderManual },
              ]}
            />
          </Form.Item>

          <Form.Item label={t.titleSource} name="titleSource" extra={t.titleSourceHint}>
            <Select
              options={[
                { value: 'heading', label: t.titleFromHeading },
                { value: 'filename', label: t.titleFromFilename },
              ]}
            />
          </Form.Item>

          {error ? <Alert type="error" showIcon message={error} /> : null}
        </Form>
      </Section>
    </Modal>
  )
}
