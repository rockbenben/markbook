import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { App as AntdApp, ConfigProvider, Drawer, FloatButton, Layout, Spin, theme as antdTheme } from 'antd'
import zhCN from 'antd/locale/zh_CN'
import zhTW from 'antd/locale/zh_TW'
import enUS from 'antd/locale/en_US'
import { FullscreenExitOutlined } from '@ant-design/icons'
import { useStore } from './store'
import { api } from './api'
import { useChapterNav } from './useChapterNav'
import { scrollBehavior } from './motion'
import { fmt, LOCALE_TAG, type Lang } from './i18n'
import { Toolbar } from './components/Toolbar'
import { TocPanel } from './components/TocPanel'
import { AggregatedView } from './components/AggregatedView'
import { StatusBar } from './components/StatusBar'

// 编辑器(CodeMirror,体积大)按需加载:只在真正打开编辑抽屉时才拉取,缩小首屏 bundle。
const ChapterEditor = lazy(() => import('./components/ChapterEditor').then((m) => ({ default: m.ChapterEditor })))

const { Header, Sider, Content, Footer } = Layout

/**
 * 把焦点交给阅读滚动容器。抽屉关闭、跳过导航都走这里:
 * 焦点若留在已卸载的节点上,下一次 Tab 会从文档开头重来。
 * Virtuoso 的滚动容器自带 tabindex;空库时 .main 是普通 div,临时补一个 -1
 * (只可编程聚焦,不进 Tab 顺序)。
 */
function focusReader() {
  const main = document.querySelector<HTMLElement>('.main')
  if (!main) return
  if (!main.hasAttribute('tabindex')) main.setAttribute('tabindex', '-1')
  main.focus()
}

// 界面语言 → antd 内置文案包。繁体用 zh_TW(港澳台共用,词汇按台湾)。
const ANTD_LOCALE = { zh: zhCN, 'zh-TW': zhTW, en: enUS } satisfies Record<Lang, typeof enUS>

// 品牌主色:磁青(线装书书衣的靛蓝)。暗色下提亮保证对比度。
// colorTextDescription 是 antd 从文字基色按固定透明度派生的次要文字色,那个默认值在正文里
// 达不到 WCAG AA。这里按各档底色反解出「刚好过 4.5:1」的透明度逐档给出,
// 状态栏 / 提示语 / 表单 extra 全部跟随,不再靠人眼判断灰不灰。
export const BRAND_TOKEN = { colorPrimary: '#2c5a80', colorInfo: '#2c5a80', colorLink: '#2c5a80', colorTextDescription: 'rgba(0, 0, 0, 0.55)' }
export const BRAND_TOKEN_DARK = { colorPrimary: '#8fb6db', colorInfo: '#8fb6db', colorLink: '#8fb6db', colorTextDescription: 'rgba(255, 255, 255, 0.5)' }

// 「背景」预设 → antd 主题 token,覆盖全套背景色(Layout/容器/浮层)与文字色,作用于整个应用。
// 注意:client/index.html 的首帧脚本按同一条「背景 → 明暗」规则先写过一次 data-theme,
// 这里改映射时要同步改那边,否则刷新瞬间的底色会与挂载后不一致。
export const PAPER_THEME: Record<string, { token: Record<string, string>; dark: boolean }> = {
  default: { token: {}, dark: false },
  sepia: {
    token: {
      colorBgBase: '#f3ead6', colorBgLayout: '#ebe1c9', colorBgContainer: '#f6efdd',
      colorBgElevated: '#f8f2e6', colorTextBase: '#3a3326', colorBorderSecondary: '#e0d4b8',
      colorTextDescription: 'rgba(58, 51, 38, 0.72)',
    },
    dark: false,
  },
  paper: {
    token: {
      colorBgBase: '#ece5d6', colorBgLayout: '#e3dac6', colorBgContainer: '#efe9dc',
      colorBgElevated: '#f3eee2', colorTextBase: '#33312b', colorBorderSecondary: '#d9cdb4',
      colorTextDescription: 'rgba(51, 49, 43, 0.73)',
    },
    dark: false,
  },
  night: { token: { colorBgBase: '#17171a', colorBgLayout: '#141417', colorTextBase: '#cfcfcf', colorTextDescription: 'rgba(207, 207, 207, 0.57)' }, dark: true },
}

export default function App() {
  const chapters = useStore((s) => s.chapters)
  const activeId = useStore((s) => s.activeChapterId)
  const editingId = useStore((s) => s.editingId)
  const setChapters = useStore((s) => s.setChapters)
  const setWsStatus = useStore((s) => s.setWsStatus)
  const apply = useStore((s) => s.apply)
  const theme = useStore((s) => s.theme)
  const reading = useStore((s) => s.reading)
  const lang = useStore((s) => s.lang)
  const t = useStore((s) => s.t)
  const immersive = useStore((s) => s.immersive)
  const toggleImmersive = useStore((s) => s.toggleImmersive)
  const editingChapter = chapters.find((c) => c.id === editingId)
  const hasBook = chapters.length > 0
  const { goPrev, goNext, goFirst, goLast } = useChapterNav()

  // TOC 侧栏折叠态:lifted 到此,既由响应式断点自动驱动(窄屏折叠),也可由工具栏
  // 的「目录」按钮手动切换。进入沉浸态时记住先前状态,退出时恢复。
  // 初值取自媒体查询——媒体查询的 change 只在断点「跨越」时触发,窄屏首次加载不会
  // 回调,故首屏折叠态须由此初始化,并辅以 matchMedia 监听处理后续 resize。
  const NARROW_QUERY = '(max-width: 991.98px)'
  const isNarrowViewport = () => typeof window !== 'undefined' && window.matchMedia(NARROW_QUERY).matches
  const [tocCollapsed, setTocCollapsed] = useState(isNarrowViewport)
  // 窄屏不能把 272px 目录塞进 flex 布局(正文只剩几十像素,一字一行),
  // 此时目录改成覆盖式抽屉;用独立状态驱动,不能复用「折叠」判断。
  const [narrow, setNarrow] = useState(isNarrowViewport)
  const [restoring, setRestoring] = useState(api.mode === 'browser' && !!api.restore)
  const restoreTask = useRef<Promise<boolean> | null>(null)
  const tocBeforeImmersive = useRef(false)
  // 跟随窄/宽断点跨越自动折叠/展开(沉浸态下不干预,退出时由下方 effect 恢复)。
  useEffect(() => {
    const mq = window.matchMedia(NARROW_QUERY)
    const onChange = (e: MediaQueryListEvent) => {
      setNarrow(e.matches)
      if (!immersive) setTocCollapsed(e.matches)
    }
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [immersive])
  // 沉浸态切换的「进入快照 / 退出恢复」。须跳过首次挂载,否则会用初值(false)覆盖
  // 上面按媒体查询算出的首屏折叠态。
  const immersiveFirstRun = useRef(true)
  useEffect(() => {
    if (immersiveFirstRun.current) { immersiveFirstRun.current = false; return }
    if (immersive) {
      tocBeforeImmersive.current = tocCollapsed
    } else {
      // 快照可能是宽屏时拍的:沉浸期间视口变窄(转屏 / 分屏 / 拖窗)时照抄快照,会把 272px 目录
      // 压回窄屏、正文只剩一条窄缝,而且不会自愈 —— 媒体查询只在「跨越」断点时回调。窄屏一律收起。
      const narrow = typeof window !== 'undefined' && window.matchMedia(NARROW_QUERY).matches
      setTocCollapsed(tocBeforeImmersive.current || narrow)
    }
    // 仅在 immersive 翻转时运行;tocCollapsed 故意不入依赖(进入时快照、退出时恢复)。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [immersive])

  // 全局快捷键:j/k 上下章,Esc 退出沉浸,Space/Shift+Space 翻页,Home/End 首/末章。
  // 在输入框/文本域/可编辑区/CodeMirror 中,或处于编辑态时,跳过(翻页同样跳过输入框)。
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      const t = e.target instanceof Element ? e.target : null
      const inField = !!t?.closest('input, textarea, select, [contenteditable], .cm-editor')
      if (e.defaultPrevented || t?.closest('[role="dialog"]')) return
      switch (e.key) {
        case 'Escape':
          // 仅在沉浸态且未处于编辑/输入时退出沉浸,避免抢占编辑器/抽屉的 Esc。
          if (immersive && !editingId && !inField) { e.preventDefault(); toggleImmersive() }
          return
        case 'j':
          if (inField || editingId) return
          e.preventDefault(); goNext(); return
        case 'k':
          if (inField || editingId) return
          e.preventDefault(); goPrev(); return
        case 'Home':
          if (inField || editingId) return
          e.preventDefault(); goFirst(); return
        case 'End':
          if (inField || editingId) return
          e.preventDefault(); goLast(); return
        case ' ': {
          if (inField || t?.closest('button, a, [role="button"], [role="menuitem"], [role="switch"], [role="radio"], [role="slider"]')) return
          const scroller = document.querySelector<HTMLElement>('.main')
          if (!scroller) return
          e.preventDefault()
          const amount = Math.round(scroller.clientHeight * 0.9) * (e.shiftKey ? -1 : 1)
          scroller.scrollBy({ top: amount, behavior: scrollBehavior() })
          return
        }
        default:
          return
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [editingId, goPrev, goNext, goFirst, goLast, immersive, toggleImmersive])

  // 「背景」作用于整个应用:喂进 antd 主题基色,工具栏/TOC/内容/抽屉/弹层全部跟随。
  const paper = PAPER_THEME[reading.paper] ?? PAPER_THEME.default
  const isDark = reading.paper === 'default' ? theme === 'dark' : paper.dark
  const algorithm = isDark ? antdTheme.darkAlgorithm : antdTheme.defaultAlgorithm

  useEffect(() => { api.chapters().then(setChapters).catch(() => {}) }, [setChapters])
  // 同步排序配置:取后端 config 的 sortMode + root,载入该库手动顺序;切库 / 重连(reset)时重做。
  useEffect(() => {
    const sync = () => {
      api.getConfig()
        .then((cfg) => useStore.getState().applySortConfig(cfg.root, cfg.sortMode))
        .catch(() => {})
    }
    sync()
    window.addEventListener('cv:reset', sync)
    return () => window.removeEventListener('cv:reset', sync)
  }, [])
  // 刷新/重开后由本浏览器恢复上次来源:静态模式重新打开授权过的句柄或只读上传快照;
  // 服务端模式把本浏览器记住的 root/排序/标题来源重新下发给服务端(服务端不持久化配置)。
  // restoreTask 缓存这次恢复:StrictMode 下 effect 会跑两次,恢复只发起一次。
  // 静态模式的载入不经过 reset 广播,故恢复成功后补派发一次,让最近来源 / 阅读位置命名空间跟随。
  useEffect(() => {
    if (!api.restore) return
    let alive = true
    restoreTask.current ??= api.restore()
    void restoreTask.current.then(async (ok) => {
      if (!ok || !alive) return
      const chapters = await api.chapters()
      if (!alive) return
      setChapters(chapters)
      if (api.mode === 'browser') window.dispatchEvent(new Event('cv:reset'))
    }).catch(() => {}).finally(() => { if (alive) setRestoring(false) })
    return () => { alive = false }
  }, [setChapters])
  // WS:连接快照已在服务端自愈;客户端再加一层(belt-and-suspenders):
  // 每次 (重)连成功都重取 chapters 并 dispatch 一个合成 reset,断线期间错过的增量自此补齐。
  // 同时把连接状态喂进 store 驱动 UI 指示器。reset 幂等,两侧都触发也无害。
  useEffect(() => api.subscribe({
    onMessage: apply,
    onStatus: setWsStatus,
    onOpen: () => { api.chapters().then((chapters) => apply({ type: 'reset', chapters })).catch(() => {}) },
  }), [apply, setWsStatus])
  // 手写 CSS 用 data-theme 区分明暗、data-paper 区分纸张,都跟随生效后的主题。
  useEffect(() => {
    document.documentElement.dataset.theme = isDark ? 'dark' : 'light'
    document.documentElement.dataset.paper = reading.paper
  }, [isDark, reading.paper])
  // <html lang>:影响屏幕阅读器发音、CJK 断行与简/繁字体回退,index.html 里写死的 zh-CN 不够。
  useEffect(() => { document.documentElement.lang = LOCALE_TAG[lang] }, [lang])

  // a11y:编辑器(Drawer)关闭时把焦点还给阅读区,避免焦点遗留在已卸载的抽屉内。
  // 焦点目标是阅读滚动容器(.main),临时赋 tabindex=-1 使其可编程聚焦。
  const wasEditing = useRef(false)
  useEffect(() => {
    if (wasEditing.current && !editingId) focusReader()
    wasEditing.current = !!editingId
  }, [editingId])

  // SPA 标题:多标签阅读时,浏览器标签页 / 读屏的窗口列表得能分辨这是哪一章。
  const activeTitle = chapters.find((c) => c.id === activeId)?.title ?? null
  useEffect(() => {
    document.title = activeTitle ? `${activeTitle} · ${t.appName}` : t.appName
  }, [activeTitle, t.appName])

  // 窄屏目录是抽屉:选中章节后关掉,把正文让回来。桌面侧栏保持常驻。
  const jumpFromToc = (id: string) => {
    window.dispatchEvent(new CustomEvent('cv:jump', { detail: id }))
    if (narrow) setTocCollapsed(true)
  }

  return (
    <ConfigProvider
      // antd 内置文案(分页/空态/弹窗按钮)此前没接 locale,一直是英文;现在跟界面语言走
      locale={ANTD_LOCALE[lang]}
      theme={{
        algorithm,
        token: { ...(isDark ? BRAND_TOKEN_DARK : BRAND_TOKEN), ...paper.token },
        components: {
          // Header/Footer 跟随主题背景,而非 antd 默认的深色页头。
          Layout: { headerBg: 'transparent', footerBg: 'transparent' },
        },
      }}
    >
      <AntdApp component={false}>
        <Layout className="mb-shell">
          <a className="mb-skip" href="#mb-main" onClick={(e) => { e.preventDefault(); focusReader() }}>
            {t.skipToContent}
          </a>
          {!immersive ? (
            <Header className="mb-header" inert={restoring}>
              <Toolbar tocCollapsed={tocCollapsed} onToggleToc={() => setTocCollapsed((v) => !v)} />
            </Header>
          ) : null}
          <Layout hasSider className="mb-workspace">
            {!immersive && hasBook ? (
              narrow ? (
                <Drawer
                  placement="left"
                  size="min(320px, 92vw)"
                  open={!tocCollapsed}
                  onClose={() => setTocCollapsed(true)}
                  title={t.toc}
                  styles={{ body: { padding: 0 } }}
                >
                  <TocPanel chapters={chapters} activeId={activeId} onJump={jumpFromToc} hideTitle />
                </Drawer>
              ) : (
                <Sider
                  width={272}
                  theme={isDark ? 'dark' : 'light'}
                  collapsedWidth={0}
                  collapsed={tocCollapsed}
                  trigger={null}
                  className="mb-sidebar"
                  inert={tocCollapsed}
                >
                  <TocPanel chapters={chapters} activeId={activeId} onJump={jumpFromToc} />
                </Sider>
              )
            ) : null}
            <Layout className="mb-reader">
              <Content className="mb-reader-content" id="mb-main">
                <AggregatedView restoring={restoring} />
                <Drawer
                  open={!!editingId}
                  onClose={() => window.dispatchEvent(new Event('cv:request-close-editor'))}
                  getContainer={false}
                  rootStyle={{ position: 'absolute' }}
                  placement="right"
                  size="100%"
                  title={editingChapter ? fmt(t.editChapterNamed, { title: editingChapter.title }) : t.editChapter}
                  destroyOnHidden
                >
                  {editingChapter ? (
                    <Suspense fallback={
                      <div style={{ display: 'grid', placeItems: 'center', height: '100%' }}>
                        <Spin description={t.loadingEditor} size="large" />
                      </div>
                    }>
                      <ChapterEditor chapter={editingChapter} />
                    </Suspense>
                  ) : null}
                </Drawer>
              </Content>
              {!immersive && hasBook ? (
                <Footer className="mb-reader-footer">
                  <StatusBar />
                </Footer>
              ) : null}
            </Layout>
          </Layout>
        </Layout>
        {immersive ? (
          <FloatButton
            aria-label={t.exitImmersive}
            icon={<FullscreenExitOutlined />}
            tooltip={t.exitImmersive}
            /* 钉在右上角:必须把 antd 默认的 bottom(insetBlockEnd:48)清掉,
               否则 top+bottom 同时生效会把浮钮纵向拉伸成一长条。 */
            style={{ right: 24, top: 24, bottom: 'auto' }}
            onClick={toggleImmersive}
          />
        ) : null}
      </AntdApp>
    </ConfigProvider>
  )
}
