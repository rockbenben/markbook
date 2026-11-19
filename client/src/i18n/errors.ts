import type { Lang } from './index'

/**
 * API 错误码 → 界面文案。
 *
 * 服务端回的 `message` 是中文硬编码。界面语言切到 English / 繁體中文后,
 * 出错时弹出来仍是那句中文:用户看不懂发生了什么,英文界面尤其莫名其妙 ——
 * 出错恰恰是最需要把话说明白的时候。
 *
 * 所以按**错误码**取当前界面语言自己的说法;码表里没有的码回落到调用方给的
 * 界面语言兜底句(不显示服务端原文,否则中英混排照旧)。
 *
 * 服务端 routes.ts 与静态版 backend 的 `error` 字段共用这套码表,但不追求逐条对齐:
 * 表里没列的码(unauthorized、no_chapters、bad_format…)一律走上面的兜底句。
 */
const ERRORS: Record<Lang, Record<string, string>> = {
  zh: {
    invalid_root: '路径不存在，或不是文件夹/文件',
    invalid_root_field: '根目录必须是文本路径',
    invalid_sort_mode: '排序方式无效',
    invalid_title_source: '标题来源无效',
    invalid_ignore: '忽略规则必须是字符串数组',
    invalid_order: '顺序必须是字符串数组',
    forbidden: '该位置不在允许的范围内',
    cannot_read: '无法读取该目录',
    empty_find: '查找内容不能为空',
    invalid_regex: '正则表达式无效',
    replace_failed: '替换失败',
    tidy_failed: '整理失败',
    empty_title: '标题不能为空',
    chapter_not_found: '章节不存在',
    conflict: '磁盘版本已变更，保存被拒绝',
    browse_unavailable: '静态模式下无法浏览服务端目录',
  },
  'zh-TW': {
    invalid_root: '路徑不存在，或不是資料夾/檔案',
    invalid_root_field: '根目錄必須是文字路徑',
    invalid_sort_mode: '排序方式無效',
    invalid_title_source: '標題來源無效',
    invalid_ignore: '忽略規則必須是字串陣列',
    invalid_order: '順序必須是字串陣列',
    forbidden: '該位置不在允許的範圍內',
    cannot_read: '無法讀取該目錄',
    empty_find: '尋找內容不能為空',
    invalid_regex: '正規表示式無效',
    replace_failed: '取代失敗',
    tidy_failed: '整理失敗',
    empty_title: '標題不能為空',
    chapter_not_found: '章節不存在',
    conflict: '磁碟版本已變更，儲存遭拒',
    browse_unavailable: '靜態模式下無法瀏覽伺服器目錄',
  },
  en: {
    invalid_root: 'That path does not exist, or it is not a folder or file',
    invalid_root_field: 'The root folder must be a text path',
    invalid_sort_mode: 'Invalid chapter order',
    invalid_title_source: 'Invalid chapter title source',
    invalid_ignore: 'Ignore rules must be an array of strings',
    invalid_order: 'Order must be an array of strings',
    forbidden: 'That location is outside the allowed range',
    cannot_read: 'Cannot read that folder',
    empty_find: 'The search text cannot be empty',
    invalid_regex: 'Invalid regular expression',
    replace_failed: 'Replace failed',
    tidy_failed: 'Tidy failed',
    empty_title: 'The title cannot be empty',
    chapter_not_found: 'Chapter not found',
    conflict: 'The version on disk changed; the save was rejected',
    browse_unavailable: "You can't browse the server's folders in static mode",
  },
}

/**
 * 取错误码对应的界面文案。
 *
 * @param code    服务端返回的 `error` 字段(错误码)
 * @param lang    当前界面语言
 * @param fallback 码表里没有该码时用的兜底句(应当是界面语言自己的说法)
 * @param detail  可选的补充细节(如正则表达式的具体报错),接在文案后面
 */
export function errorText(code: string | undefined, lang: Lang, fallback: string, detail?: string): string {
  const hit = code ? ERRORS[lang]?.[code] : undefined
  const base = hit ?? fallback
  if (!detail) return base
  return base + (lang === 'en' ? ': ' : '：') + detail
}

/** API 失败时服务端回的 body 形状(见 server/routes.ts)。 */
export interface ApiErrorBody {
  error?: string
  message?: string
  detail?: string
}

/**
 * 从 API 失败里取出「界面语言」的说明句。
 *
 * 刻意**不**回落到服务端的 message:那是中文硬编码,落到英文界面上就是中英混排。
 * 兜底用调用方给的界面语言文案。
 */
export function apiErrorText(e: unknown, lang: Lang, fallback: string): string {
  const body = (e as { body?: ApiErrorBody } | null | undefined)?.body
  return errorText(body?.error, lang, fallback, body?.detail)
}
