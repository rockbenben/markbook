import { describe, it, expect } from 'vitest'
import { tokenize, SearchIndex, hitDetail } from '../../core/search'

describe('tokenize', () => {
  it('把中文多词短语切成至少两个词', () => {
    const toks = tokenize('正文内容')
    expect(toks.length).toBeGreaterThanOrEqual(2)
    expect(toks).toContain('正文')
    expect(toks).toContain('内容')
  })
  it('过滤标点与空白,保留中英文数字词', () => {
    const toks = tokenize('春天来了,柳树发芽。Hello World 123')
    expect(toks).toContain('柳树')
    expect(toks).toContain('hello') // 转小写
    expect(toks).toContain('123')
    expect(toks).not.toContain(',')
    expect(toks).not.toContain('。')
    expect(toks).not.toContain(' ')
  })
})

describe('SearchIndex', () => {
  it('多词多章:某词仅在一章出现则只返回该章;在多章出现则返回多章', () => {
    const idx = new SearchIndex()
    idx.add('1', '第一章', '春天来了 柳树发芽')
    idx.add('2', '第二章', '夏天很热 柳树成荫')
    idx.add('3', '第三章', '秋天落叶 梧桐萧瑟')
    expect(idx.search('梧桐')).toEqual(['3'])
    expect(idx.search('柳树').sort()).toEqual(['1', '2'])
  })

  it('多词必须同时命中:缺一个词就不返回该章', () => {
    const idx = new SearchIndex()
    idx.add('both', '第一章', '春天来了 柳树发芽')
    idx.add('one', '第二章', '春天来了 桃花开')
    expect(idx.search('柳树 桃花')).toEqual([])
    expect(idx.search('春天 柳树')).toEqual(['both'])
  })

  it('多词查询里包含语料没有的普通词时,不因其它常见词而返回假命中', () => {
    const idx = new SearchIndex()
    idx.add('1', '第一章', '沈舟和顾晚出了青石镇')
    expect(idx.search('顾晚 火车')).toEqual([])
    expect(idx.search('不存在的词语xyz')).toEqual([])
  })

  it('排序:标题命中的章节排在仅正文命中之前', () => {
    const idx = new SearchIndex()
    idx.add('body', '第一章', '这里有 柳树 一次')
    idx.add('title', '柳树之歌', '正文没有那个词')
    const res = idx.search('柳树')
    expect(res).toContain('body')
    expect(res).toContain('title')
    expect(res.indexOf('title')).toBeLessThan(res.indexOf('body'))
  })

  it('前缀匹配:检索拉丁词前缀可命中', () => {
    const idx = new SearchIndex()
    idx.add('h', '问候', 'hello world')
    expect(idx.search('hel')).toContain('h')
  })

  it('remove 后该 id 不再返回', () => {
    const idx = new SearchIndex()
    idx.add('1', '第一章', '柳树发芽')
    idx.add('2', '第二章', '柳树成荫')
    idx.remove('1')
    expect(idx.search('柳树')).toEqual(['2'])
  })

  it('clear 后无任何结果', () => {
    const idx = new SearchIndex()
    idx.add('1', '第一章', '柳树发芽')
    idx.clear()
    expect(idx.search('柳树')).toEqual([])
  })

  it('空/纯空白查询返回 []', () => {
    const idx = new SearchIndex()
    idx.add('1', '第一章', '柳树发芽')
    expect(idx.search('')).toEqual([])
    expect(idx.search('   ')).toEqual([])
  })
})

describe('hitDetail', () => {
  it('返回首个命中的片段、行号与总命中次数', () => {
    const content = '春天来了\n柳树发芽 柳树成荫\n夏天柳树'
    const d = hitDetail(content, '柳树')
    expect(d).not.toBeNull()
    expect(d!.line).toBe(2) // 首个命中在第 2 行
    expect(d!.snippet).toContain('柳树')
    expect(d!.count).toBe(3) // 共出现三次
  })
  it('未命中返回 null', () => {
    expect(hitDetail('春天来了', '柳树')).toBeNull()
  })
  it('多词缺一个词时返回 null,不拿另一个词的次数冒充命中', () => {
    expect(hitDetail('春天来了 柳树发芽', '柳树 桃花')).toBeNull()
  })
  it('多词都出现时统计所有词的总次数', () => {
    const d = hitDetail('春天 柳树 春天 桃花', '春天 桃花')
    expect(d).not.toBeNull()
    expect(d!.count).toBe(3)
  })

  // 中文分词器会把「灯芯」拆成 灯|芯、「老陈」拆成 老|陈。按拆开的词数,
  // 报出来的「N 处 / 行 N / 片段」跟正文里实际高亮的那几处对不上 ——
  // 高亮是按整条查询标的,下拉这一行说的就该是点进去会看到的东西。
  it('整条查询出现在正文里时,处数/行号/片段按整条查询算(与高亮一致)', () => {
    const content = [
      '# 第五章 灯火',
      '',
      '海雾…老陈站在灯火上，把灯芯往下拧了半格。',
      '',
      '灯火在玻璃罩里缩了缩。',
    ].join('\n')
    const d = hitDetail(content, '灯芯')
    expect(d).not.toBeNull()
    expect(d!.count).toBe(1) // 整条查询只出现一次(按拆开的词数会算成 5)
    expect(d!.line).toBe(3) // 整条查询所在的行(按拆开的词会是第 1 行)
    expect(d!.snippet).toContain('灯芯')
  })
  it('人名等被拆开的两字词同样按整条查询算', () => {
    const d = hitDetail('老陈站在灯塔上。\n老陈没有动。', '老陈')
    expect(d).not.toBeNull()
    expect(d!.count).toBe(2)
    expect(d!.line).toBe(1)
    expect(d!.snippet).toContain('老陈')
  })
  it('整条查询不存在时回落到分词统计(正文里只有同字的别的词)', () => {
    const d = hitDetail('老王和陈小各自忙各自的。', '老陈')
    expect(d).not.toBeNull()
    expect(d!.count).toBe(2) // 老 1 次 + 陈 1 次
    expect(d!.snippet).toContain('老')
  })
})
