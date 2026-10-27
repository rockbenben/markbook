import { Index } from 'flexsearch'
import type { SearchHit } from '../shared/types'

const segmenter = new Intl.Segmenter('zh', { granularity: 'word' })

/** 把文本切成检索词:中文按词、英文数字按词,过滤空白/标点。 */
export function tokenize(text: string): string[] {
  const out: string[] = []
  for (const seg of segmenter.segment(text)) {
    if (seg.isWordLike) out.push(seg.segment.toLowerCase())
  }
  return out
}

/**
 * 把已分词文本拼成 FlexSearch 可索引的字符串。FlexSearch 用 `tokenize: 'forward'`
 * 做前缀匹配,自定义 `encode`(按空格切分)让它不再二次切词/改写,直接吃我们用
 * Intl.Segmenter 切好的、以空格分隔的词序列(中文才能正确按词检索)。
 */
function indexable(text: string): string {
  return tokenize(text).join(' ')
}

/**
 * 基于 FlexSearch 的章节全文索引。标题与正文分两个索引,标题命中权重更高
 * (排序时排在仅正文命中之前)。
 */
export class SearchIndex {
  private titleIdx = this.newIndex()
  private bodyIdx = this.newIndex()

  private newIndex(): Index {
    return new Index({ tokenize: 'forward', encode: (text) => text.split(' ').filter(Boolean) })
  }

  add(id: string, title: string, content: string): void {
    // FlexSearch 的 add 在 id 已存在时会更新,这里显式 update 语义靠先 remove 保证幂等。
    this.titleIdx.remove(id)
    this.bodyIdx.remove(id)
    this.titleIdx.add(id, indexable(title))
    this.bodyIdx.add(id, indexable(content))
  }

  remove(id: string): void {
    this.titleIdx.remove(id)
    this.bodyIdx.remove(id)
  }

  clear(): void {
    this.titleIdx = this.newIndex()
    this.bodyIdx = this.newIndex()
  }

  /** 返回按相关度排序的章节 id:标题命中优先,其余按正文命中。 */
  search(query: string, limit = 50): string[] {
    const terms = tokenize(query)
    if (terms.length === 0) return []
    // 每个词都必须在这章(标题或正文)里出现。旧实现把各词结果并集,查询里
    // 只要有一个常见词(例如「的」)就会把大量无关章节带出来,用户会以为搜索
    // 命中了整句。先分别取回每个词的结果,再取交集。
    const titleHitsByTerm = terms.map((t) => this.titleIdx.search(t) as string[])
    const bodyHitsByTerm = terms.map((t) => this.bodyIdx.search(t) as string[])
    const perTerm = terms.map((_, i) => new Set([...titleHitsByTerm[i], ...bodyHitsByTerm[i]]))
    if (perTerm.some((s) => s.size === 0)) return []

    // 排序仍保持「标题命中优先,正文命中其后」:按标题/正文分组去重后,
    // 只保留同时出现在每个词结果里的章节。
    const ranked: string[] = []
    const seen = new Set<string>()
    for (const ids of [...titleHitsByTerm, ...bodyHitsByTerm]) {
      for (const id of ids) {
        if (seen.has(id) || !perTerm.every((s) => s.has(id))) continue
        seen.add(id)
        ranked.push(id)
      }
    }
    return ranked.slice(0, limit)
  }
}

export interface HitDetail { snippet: string; line: number; count: number }

/** 由首个命中的字符位置算出「行号 + 片段」:命中行内,命中点前后各取 20 字。 */
function detailAt(content: string, first: number, len: number, count: number): HitDetail {
  // 行号:首个命中前的换行数 + 1。
  const line = content.slice(0, first).split('\n').length
  const lineStart = content.lastIndexOf('\n', first - 1) + 1
  const lineEnd = content.indexOf('\n', first)
  const lineText = content.slice(lineStart, lineEnd === -1 ? content.length : lineEnd)
  const offInLine = first - lineStart
  const start = Math.max(0, offInLine - 20)
  const snippet = lineText.slice(start, offInLine + len + 20)
  return { snippet, line, count }
}

/**
 * 给定章节正文与查询,计算命中详情:命中总次数(所有查询词出现次数之和)、
 * 首个命中所在行号、以及围绕首个命中的片段。未命中返回 null。
 * 与 SearchIndex.search 一样要求每个词都出现;缺一个词就不算命中,
 * 否则会出现「搜索结果显示 14 处、点进去却只标出另一个词」的错位。
 */
export function hitDetail(content: string, query: string): HitDetail | null {
  const terms = tokenize(query)
  if (terms.length === 0) return null
  const lower = content.toLowerCase()

  // 整条查询(不含空白)先按字面找一遍:中文分词器会把「灯芯」拆成 灯|芯、
  // 「老陈」拆成 老|陈,逐词数出来的「N 处 / 行 N / 片段」跟正文里实际高亮的
  // 那几处对不上 —— 高亮是按整条查询标的(见 client/src/highlight.ts 的
  // findMatchRanges),下拉这一行说的就该是点进去会看到的东西。
  // 只有整条查不到时才回落到分词:那说明正文里只有同字的别的词。
  const whole = query.trim().toLowerCase()
  if (whole && !/\s/.test(whole)) {
    let count = 0
    let first = -1
    let from = 0
    for (;;) {
      const i = lower.indexOf(whole, from)
      if (i === -1) break
      if (first === -1) first = i
      count++
      from = i + whole.length
    }
    if (count > 0) return detailAt(content, first, whole.length, count)
  }

  // 统计总命中次数(所有词的出现次数累加),同时记录每个词是否出现。
  // 找首个命中的字符位置(所有词中最靠前的)。
  let count = 0
  let first = Infinity
  let firstLen = 0
  for (const t of terms) {
    let occurrences = 0
    let from = 0
    for (;;) {
      const i = lower.indexOf(t, from)
      if (i === -1) break
      occurrences++
      count++
      from = i + t.length
    }
    if (occurrences === 0) return null
    const i = lower.indexOf(t)
    if (i < first) { first = i; firstLen = t.length }
  }

  return detailAt(content, first, firstLen, count)
}
