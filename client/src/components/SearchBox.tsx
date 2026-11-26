import { useEffect, useRef, useState } from 'react'
import { AutoComplete, Input, Typography } from 'antd'
import type { AutoCompleteProps } from 'antd'
import { SearchOutlined } from '@ant-design/icons'
import { api } from '../api'
import { clearHighlight } from '../highlight'
import { useStore } from '../store'
import { fmt, LOCALE_TAG } from '../i18n'
import type { SearchHit } from '../../../shared/types'

export function SearchBox() {
  const t = useStore((s) => s.t)
  const lang = useStore((s) => s.lang)
  const [q, setQ] = useState('')
  const [options, setOptions] = useState<AutoCompleteProps['options']>([])
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const latest = useRef('')
  /** 当前高亮对应的查询词:用来判断高亮是否已经过期(该随查询一起作废)。 */
  const highlighted = useRef('')
  /**
   * 原生 input 元素:选中结果后要把框里的词整段选中(再输入即替换)。
   * 用 onFocus 捕获而不是给 Input 挂 ref —— antd 的 AutoComplete 内部会读子元素的
   * `.ref`,React 19 下那是个弃用警告(控制台会冒一条与本项目无关的红字)。
   */
  const inputElRef = useRef<HTMLInputElement | null>(null)
  const searchRef = useRef<HTMLElement | null>(null)
  const [shortcut, setShortcut] = useState('Ctrl K')

  useEffect(() => () => { if (timer.current) clearTimeout(timer.current) }, [])
  useEffect(() => {
    const mac = /Mac|iPhone|iPad/.test(navigator.platform)
    if (mac) setShortcut('⌘ K')
    const focusSearch = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== 'k' || !(mac ? event.metaKey : event.ctrlKey) || event.altKey || event.shiftKey) return
      if (event.target instanceof Element && event.target.closest('[role="dialog"], .cm-editor')) return
      const input = searchRef.current?.querySelector('input')
      if (!input) return
      event.preventDefault()
      input.focus()
      input.select()
    }
    window.addEventListener('keydown', focusSearch)
    return () => window.removeEventListener('keydown', focusSearch)
  }, [])

  function toOption(h: SearchHit) {
    return {
      value: h.id,
      label: (
        <div>
          <Typography.Text strong>{h.title}</Typography.Text>{' '}
          <Typography.Text type="secondary">
            · {fmt(t.occurrenceCount, { count: Number(h.count).toLocaleString(LOCALE_TAG[lang]) })} · {fmt(t.lineLabel, { line: h.line })}
          </Typography.Text>
          <div style={{ color: 'var(--muted)', fontSize: 12 }}>…{h.snippet}…</div>
        </div>
      ),
    }
  }

  function run(value: string) {
    setQ(value)
    latest.current = value
    // 查询词变了 → 上一轮的高亮作废。否则旧词的黄底会一直留在全书,
    // 而输入框里已经是新词,用户既不知道在标什么,也没法让它消失。
    if (highlighted.current && highlighted.current !== value) {
      highlighted.current = ''
      clearHighlight()
      // 已经清掉的是「已经落地」的高亮;正文那边可能还排着一次没落地的重试
      // (章节正文异步载入,高亮要等它挂载)。一并取消掉,否则那次重试落地时
      // 会照着旧词再标一遍 —— 满篇黄底标着一个输入框里已经不存在的词。
      window.dispatchEvent(new CustomEvent('cv:highlight', { detail: { id: '', q: '' } }))
    }
    if (timer.current) clearTimeout(timer.current)
    if (!value.trim()) { setOptions([]); return }
    timer.current = setTimeout(async () => {
      try {
        const res = await api.search(value)
        // 丢弃过期响应:输入已变更则忽略
        if (latest.current !== value) return
        // 有响应但无命中:给一条禁用占位项,避免下拉静默空白让人误以为还在加载。
        if (res.length === 0) {
          setOptions([{ value: '__empty__', label: t.noSearchResults, disabled: true }])
          return
        }
        setOptions(res.map(toOption))
      } catch {
        if (latest.current !== value) return
        // 搜索失败:给出一条禁用项,避免下拉静默空白(也不抛未捕获 rejection)。
        setOptions([{ value: '__error__', label: t.searchFailed, disabled: true }])
      }
    }, 250)
  }

  function onSelect(id: string) {
    if (id === '__error__' || id === '__empty__') return // 禁用占位项(失败 / 无结果),不跳转
    // 选中章节不在当前列表时,cv:jump 监听器会自行 no-op(此处仍照常派发,保持简单)。
    window.dispatchEvent(new CustomEvent('cv:jump', { detail: id }))
    // 跳转后在该章内高亮查询词并滚到首个命中(AggregatedView 监听)。带上目标章 id 与查询词。
    if (q.trim()) {
      highlighted.current = q
      window.dispatchEvent(new CustomEvent('cv:highlight', { detail: { id, q } }))
    }
    // 查询词与结果列表都留着:高亮还在,输入框却空着,用户会不知道满篇的黄底标的是哪个词,
    // 也没法点 × 让它消失。留着词,再点一下输入框还能看到同一批结果,想取消高亮点 × 即可。
    //
    // 留着词也有个代价:下一次输入会接在词尾(灯芯 → 灯芯塔),搜的词就变了样。
    // 所以选完把框里的词整段选中 —— 再敲字就是新词,不用先手动清空。
    selectQueryText()
  }

  /** 把输入框里的词整段选中:再输入即替换(留着词是为了看得见高亮标的是哪个词)。 */
  function selectQueryText() {
    // 等一拍:选中动作之后 antd 可能还要回写一次输入框的值,过早 select 会被顶掉。
    setTimeout(() => {
      // 优先用聚焦时记下的那个元素;若它已被换掉(重新挂载),退回到当前聚焦的输入框。
      const active = document.activeElement
      const el = inputElRef.current?.isConnected
        ? inputElRef.current
        : active instanceof HTMLInputElement ? active : null
      if (!el) return
      el.focus()
      el.select()
    }, 0)
  }

  return (
    // <search> 是搜索地标:读屏可以直接跳到它,而 div 不会。
    <search ref={searchRef} className="mb-toolbar-search">
      <AutoComplete
        value={q}
        options={options}
        onSearch={run}
        onSelect={onSelect}
        popupMatchSelectWidth={false}
        styles={{ popup: { root: { width: 'min(460px, calc(100vw - 24px))' } } }}
      >
        <Input
          prefix={<SearchOutlined />}
          suffix={q ? undefined : <kbd aria-hidden>{shortcut}</kbd>}
          placeholder={t.searchFullText}
          allowClear
          aria-label={t.searchFullText}
          aria-keyshortcuts={shortcut === 'Ctrl K' ? 'Control+K' : 'Meta+K'}
          onFocus={(e) => { inputElRef.current = e.target as HTMLInputElement }}
        />
      </AutoComplete>
    </search>
  )
}
