import { describe, it, expect } from 'vitest'
import { apiErrorText, errorText } from '../../client/src/i18n/errors'

/**
 * 服务端错误提示的界面语言。
 *
 * 服务端回的 `message` 是中文硬编码。界面语言切到 English / 繁體中文后,
 * 出错时弹出来仍是那句中文 —— 出错恰恰是最需要把话说明白的时候,
 * 英文用户看到一句中文,既不知道发生了什么,也不知道该改哪里。
 *
 * 这里钉住:按错误码取当前界面语言自己的说法;服务端原文不作为回退
 * (否则中英混排照样发生)。
 */
describe('服务端错误提示 · 跟随界面语言', () => {
  it('英文界面给出英文说明,不是服务端的中文原文', () => {
    const e = { body: { error: 'invalid_root', message: '路径不存在，或不是文件夹/文件' } }
    const msg = apiErrorText(e, 'en', 'Apply failed')
    expect(msg).not.toMatch(/[一-鿿]/)
    expect(msg).toContain('does not exist')
  })

  it('繁体界面给出繁体说明', () => {
    const e = { body: { error: 'invalid_root', message: '路径不存在，或不是文件夹/文件' } }
    const msg = apiErrorText(e, 'zh-TW', '套用失敗')
    expect(msg).toContain('路徑')
    expect(msg).not.toContain('路径')
  })

  it('简体中文界面给出简体说明', () => {
    const e = { body: { error: 'invalid_root', message: '路径不存在，或不是文件夹/文件' } }
    expect(apiErrorText(e, 'zh', '应用失败')).toBe('路径不存在，或不是文件夹/文件')
  })

  it('码表里没有的错误码回退到调用方给的界面语言文案(不是服务端原文)', () => {
    const e = { body: { error: 'brand_new_code', message: '某个新错误' } }
    expect(apiErrorText(e, 'en', 'Apply failed')).toBe('Apply failed')
  })

  it('没有 body 时也回退到界面语言文案', () => {
    expect(apiErrorText(new Error('boom'), 'en', 'Apply failed')).toBe('Apply failed')
    expect(apiErrorText(null, 'zh', '应用失败')).toBe('应用失败')
  })

  it('补充细节接在文案后面(正则表达式的具体报错不丢)', () => {
    const e = { body: { error: 'invalid_regex', detail: 'Unterminated character class' } }
    expect(apiErrorText(e, 'en', 'Preview failed')).toBe('Invalid regular expression: Unterminated character class')
    expect(apiErrorText(e, 'zh', '预览失败')).toBe('正则表达式无效：Unterminated character class')
  })

  it('每个界面语言对同一个错误码都有一句自己的话(没有漏译)', () => {
    const codes = ['invalid_root', 'forbidden', 'empty_title', 'chapter_not_found', 'tidy_failed', 'replace_failed', 'browse_unavailable']
    for (const code of codes) {
      for (const lang of ['zh', 'zh-TW', 'en'] as const) {
        const s = errorText(code, lang, 'fallback')
        expect(s, `${lang}/${code}`).not.toBe('fallback')
        expect(s.length, `${lang}/${code}`).toBeGreaterThan(0)
      }
    }
  })

  it('静态版不支持目录浏览:给出「静态模式不支持」而不是笼统的「浏览失败」', () => {
    const e = { body: { error: 'browse_unavailable', message: '静态模式下无法浏览服务端目录' } }
    expect(apiErrorText(e, 'en', 'Could not browse')).toContain('static mode')
    expect(apiErrorText(e, 'en', 'Could not browse')).not.toBe('Could not browse')
    expect(apiErrorText(e, 'zh', '浏览失败')).toBe('静态模式下无法浏览服务端目录')
  })
})
