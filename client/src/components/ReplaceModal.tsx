import { useState } from 'react'
import { App, Button, Input, List, Modal, Space, Switch, Typography } from 'antd'
import { SwapOutlined } from '@ant-design/icons'
import { api } from '../api'
import { useStore } from '../store'
import { fmt, LOCALE_TAG } from '../i18n'
import { apiErrorText } from '../i18n/errors'

type Preview = { total: number; chapters: { id: string; title: string; count: number }[] } | null

/** 全局跨章查找替换:预览命中章节,确认后全部替换(章节列表经 reset 广播自动刷新)。 */
export function ReplaceModal() {
  const t = useStore((s) => s.t)
  const lang = useStore((s) => s.lang)
  // 数字分组跟界面语言走,不写死区域:写死(或交给浏览器默认区域)会让分组习惯和界面语言脱节。
  const nf = (n: unknown) => Number(n).toLocaleString(LOCALE_TAG[lang])
  const { message, modal } = App.useApp()
  const [open, setOpen] = useState(false)
  const [find, setFind] = useState('')
  const [replace, setReplace] = useState('')
  const [useRegex, setUseRegex] = useState(false)
  const [preview, setPreview] = useState<Preview>(null)
  const [busy, setBusy] = useState(false)

  const reset = () => { setFind(''); setReplace(''); setUseRegex(false); setPreview(null); setBusy(false) }
  const close = () => { setOpen(false); reset() }

  async function doPreview() {
    if (!find) { message.warning(t.findEmpty); return }
    setBusy(true)
    try {
      const res = await api.replace({ find, replace, useRegex, dryRun: true })
      setPreview({ total: res.total, chapters: res.chapters ?? [] })
    } catch (e: any) {
      setPreview(null)
      message.error(apiErrorText(e, lang, t.previewFailed))
    } finally {
      setBusy(false)
    }
  }

  function doReplaceAll() {
    if (!find) { message.warning(t.findEmpty); return }
    modal.confirm({
      title: t.replaceConfirmTitle,
      content: t.replaceConfirmBody,
      okText: t.replaceAll,
      cancelText: t.cancel,
      okButtonProps: { danger: true },
      onOk: async () => {
        setBusy(true)
        try {
          const res = await api.replace({ find, replace, useRegex })
          message.success(fmt(t.replacedSummary, { chapters: res.replaced ?? 0, total: nf(res.total) }))
          close()
        } catch (e: any) {
          message.error(apiErrorText(e, lang, t.replaceFailed))
        } finally {
          setBusy(false)
        }
      },
    })
  }

  return (
    <>
      {/* 菜单项自带文字，不再叠一层 tooltip。 */}
      <Button icon={<SwapOutlined />} onClick={() => setOpen(true)}>{t.findReplace}</Button>
      <Modal
        title={t.findReplaceTitle}
        open={open}
        onCancel={close}
        destroyOnHidden
        footer={[
          <Button key="cancel" onClick={close}>{t.cancel}</Button>,
          <Button key="preview" onClick={doPreview} loading={busy}>{t.preview}</Button>,
          <Button key="replace" type="primary" danger onClick={doReplaceAll} disabled={busy}>{t.replaceAll}</Button>,
        ]}
      >
        <Space direction="vertical" style={{ width: '100%' }} size="middle">
          <Input
            aria-label={t.findLabel}
            placeholder={t.findLabel}
            value={find}
            onChange={(e) => { setFind(e.target.value); setPreview(null) }}
            allowClear
          />
          <Input
            aria-label={t.replaceLabel}
            placeholder={t.replaceLabel}
            value={replace}
            onChange={(e) => { setReplace(e.target.value); setPreview(null) }}
            allowClear
          />
          <Space size={4}>
            <Switch size="small" checked={useRegex} onChange={(v) => { setUseRegex(v); setPreview(null) }} aria-label={t.useRegex} />
            <span>{t.regexShort}</span>
          </Space>
          {preview ? (
            <div>
              <Typography.Text type="secondary">
                {preview.chapters.length > 0
                  ? fmt(t.matchSummary, { chapters: preview.chapters.length, total: nf(preview.total) })
                  : t.noMatches}
              </Typography.Text>
              {preview.chapters.length > 0 ? (
                <List
                  size="small"
                  style={{ maxHeight: 220, overflowY: 'auto', marginTop: 8 }}
                  dataSource={preview.chapters}
                  renderItem={(c) => (
                    <List.Item>
                      <span>{c.title}</span>
                      <Typography.Text type="secondary">{fmt(t.occurrenceCount, { count: nf(c.count) })}</Typography.Text>
                    </List.Item>
                  )}
                />
              ) : null}
            </div>
          ) : null}
        </Space>
      </Modal>
    </>
  )
}
