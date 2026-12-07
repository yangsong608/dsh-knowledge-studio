import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  uiKnowledgeCategories,
  uiKnowledgeEntries,
  uiKnowledgeSources,
} from '../src/host/ui-knowledge-catalog.ts'

const COMPONENT_IDS = new Set([
  'button', 'input', 'choice', 'navigation', 'card', 'table', 'dialog', 'feedback',
  'interview', 'checkbox', 'radio', 'switch', 'select', 'combobox', 'textarea',
  'slider', 'date-picker', 'upload', 'tabs', 'breadcrumb', 'pagination', 'menu',
  'tooltip', 'popover', 'accordion', 'drawer', 'badge', 'avatar', 'progress',
  'skeleton', 'empty-state', 'tree',
])

const REQUIRED_CATEGORY_IDS = [
  'design-tokens', 'color-contrast', 'typography', 'spacing-grid', 'responsive',
  'icons', 'form-validation', 'navigation-ia', 'data-table', 'feedback-empty',
  'motion', 'accessibility', 'i18n',
]

const FIRST_PARTY_HOSTS = new Set([
  'www.w3.org', 'github.com', 'raw.githubusercontent.com', 'developer.mozilla.org',
  'carbondesignsystem.com', 'spectrum.adobe.com', 'react.fluentui.dev', 'ant.design',
  'www.radix-ui.com', 'ui.shadcn.com',
])

const stripHash = (value: string) => value.replace(/^sha256:/, '')
const normalize = (value: string) => value.normalize('NFKC').replace(/\s+/g, '')

test('UI knowledge catalog exposes a complete, source-backed data contract', () => {
  assert.ok(Array.isArray(uiKnowledgeCategories))
  assert.ok(Array.isArray(uiKnowledgeSources))
  assert.ok(Array.isArray(uiKnowledgeEntries))

  assert.ok(uiKnowledgeCategories.length >= 12, '至少 12 个分类')
  const categoryIds = new Set<string>()
  for (const category of uiKnowledgeCategories) {
    assert.match(category.id, /^[a-z][a-z0-9-]+$/)
    assert.ok(category.name.trim().length >= 2)
    assert.ok(category.description.trim().length >= 24)
    assert.equal(categoryIds.has(category.id), false, `重复分类 ${category.id}`)
    categoryIds.add(category.id)
  }
  for (const id of REQUIRED_CATEGORY_IDS) assert.ok(categoryIds.has(id), `缺少分类 ${id}`)

  assert.ok(uiKnowledgeSources.length >= 12, '至少 12 个一手来源')
  const sourceIds = new Set<string>()
  for (const source of uiKnowledgeSources) {
    assert.match(source.id, /^[a-z][a-z0-9-]+$/)
    assert.equal(sourceIds.has(source.id), false, `重复来源 ${source.id}`)
    sourceIds.add(source.id)
    assert.ok(source.title.trim().length >= 4)
    assert.ok(source.version.trim().length >= 8)
    assert.match(source.fetchedAt, /^\d{4}-\d{2}-\d{2}$/)
    assert.match(source.url, /^https:\/\//)
    const url = new URL(source.url)
    assert.ok(FIRST_PARTY_HOSTS.has(url.hostname), `非允许的一手来源 ${url.hostname}`)
    if (url.hostname === 'github.com') {
      assert.match(url.pathname, /\/blob\/[0-9a-f]{40}\//, 'GitHub 链接必须固定到 40 位 commit')
      assert.match(source.version, /[0-9a-f]{40}/, 'GitHub 来源版本必须包含 commit')
    } else {
      assert.match(source.version, new RegExp(`^${source.fetchedAt.replaceAll('-', '')}(?:\\+sha256:[0-9a-f]{64}|\\+[0-9a-f]{64})$`), '网页来源版本必须为抓取日期+内容 hash')
    }
    assert.ok(source.text.length >= 500, `来源 ${source.id} 正文过短`)
    assert.ok(source.text.includes(source.url), `来源 ${source.id} 正文缺少规范网址上下文`)
    assert.ok(source.text.includes(source.fetchedAt), `来源 ${source.id} 正文缺少抓取日期上下文`)
    assert.ok(source.text.includes('抓取'), `来源 ${source.id} 必须明确标记抓取`)
  }

  assert.ok(uiKnowledgeEntries.length >= 48, '至少 48 条知识')
  const entryIds = new Set<string>()
  const titles = new Set<string>()
  const claims = new Set<string>()
  const quotes = new Set<string>()
  const perCategory = new Map<string, number>()
  for (const entry of uiKnowledgeEntries) {
    assert.match(entry.id, /^ui-[a-z0-9-]+$/)
    assert.equal(entryIds.has(entry.id), false, `重复条目 ${entry.id}`)
    entryIds.add(entry.id)
    assert.ok(categoryIds.has(entry.category), `${entry.id} 分类无效`)
    assert.ok(sourceIds.has(entry.sourceId), `${entry.id} 来源无效`)
    assert.ok(entry.title.trim().length >= 6, `${entry.id} 标题过短`)
    assert.ok(entry.claim.trim().length >= 20, `${entry.id} 结论过短`)
    assert.ok(entry.conditions.trim().length >= 18, `${entry.id} 缺少适用条件`)
    assert.ok(entry.counterexample.trim().length >= 18, `${entry.id} 缺少反例`)
    assert.ok(entry.quote.trim().length >= 20, `${entry.id} 引文过短`)
    assert.ok(entry.tags.length >= 2 && entry.tags.every(tag => tag.trim().length >= 2), `${entry.id} 标签不足`)
    assert.ok(entry.componentIds.length >= 1, `${entry.id} 缺少组件关联`)
    for (const componentId of entry.componentIds) assert.ok(COMPONENT_IDS.has(componentId), `${entry.id} 含非法组件 ${componentId}`)

    const title = normalize(entry.title)
    const claim = normalize(entry.claim)
    const quote = normalize(entry.quote)
    assert.equal(titles.has(title), false, `标题重复 ${entry.title}`)
    assert.equal(claims.has(claim), false, `结论重复 ${entry.claim}`)
    assert.equal(quotes.has(quote), false, `引文重复 ${entry.quote}`)
    titles.add(title)
    claims.add(claim)
    quotes.add(quote)

    const source = uiKnowledgeSources.find(candidate => candidate.id === entry.sourceId)
    assert.ok(source)
    assert.ok(source.text.includes(entry.quote), `${entry.id} 引文不在来源正文中：${entry.quote}`)
    assert.equal(entry.quote.includes('…'), false, `${entry.id} 引文不能含省略号`)
    assert.equal(entry.quote.includes('...'), false, `${entry.id} 引文不能含省略号`)
    perCategory.set(entry.category, (perCategory.get(entry.category) ?? 0) + 1)
  }

  for (const id of categoryIds) assert.ok((perCategory.get(id) ?? 0) >= 3, `分类 ${id} 少于 3 条知识`)
  const related = new Set(uiKnowledgeEntries.flatMap(entry => entry.componentIds))
  for (const id of COMPONENT_IDS) assert.ok(related.has(id), `组件 ${id} 缺少来源知识关联`)

  const manifestPath = join(process.cwd(), 'reviews/ui-knowledge/sources.json')
  assert.ok(existsSync(manifestPath), '缺少抓取记录 reviews/ui-knowledge/sources.json')
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as { sources: Array<{ id: string; url: string; fetchedAt: string; version: string; contentHash: string; rawFile: string; quoteCount: number }> }
  assert.equal(manifest.sources.length, uiKnowledgeSources.length)
  for (const source of uiKnowledgeSources) {
    const record = manifest.sources.find(candidate => candidate.id === source.id)
    assert.ok(record, `抓取记录缺少 ${source.id}`)
    assert.equal(record.url, source.url)
    assert.equal(record.fetchedAt, source.fetchedAt)
    assert.equal(record.version, source.version)
    assert.equal(record.contentHash, stripHash(source.version.split('+').at(-1)!))
    assert.ok(record.quoteCount >= 1)
    assert.ok(existsSync(join(process.cwd(), 'reviews/ui-knowledge', record.rawFile)), `缺少原文 ${record.rawFile}`)
  }
  assert.ok(existsSync(join(process.cwd(), 'reviews/ui-knowledge/red.log')), '缺少先失败的真实契约测试日志 red.log')
})
