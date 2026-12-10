import type { Application } from '../application.ts'
import type { DesignSystemAsset } from '../design-systems.ts'

export interface AssembledReference {
  id: string
  revision: number
  title: string
  domain: string
  pinned: boolean
  summary: string
}

export interface AppliedAssetsTrace {
  paradigm?: { id: string; name: string; enTerm: string } | null
  alwaysOnGuidelines: Array<{ id: string; title: string }>
  componentsAndEffects: Array<{ id: string; name: string; kind: 'component' | 'visual-effect' }>
  referencesCount: number
}

export interface AssembledContext {
  promptContext: string
  referencesUsed: AssembledReference[]
  designSystem: DesignSystemAsset | null
  alwaysOnGuidelineIds: string[]
  appliedAssets: AppliedAssetsTrace
}

export async function assembleGenerationContext(
  app: Application,
  input: {
    goal: string
    role?: 'pm' | 'ui' | 'fe'
    project?: string
    domain?: string
    pinnedCardIds?: string[]
    designSystemId?: string
    componentVariantIds?: string[]
    paradigmId?: string
    requirementMatrix?: any[]
    k?: number
  },
): Promise<AssembledContext> {
  const hybrid = await app.kb.index.hybridQuery({
    intent: input.goal,
    project: input.project,
    domain: input.domain,
    k: input.k ?? 8,
    budget: 14000,
    pinnedRefIds: input.pinnedCardIds ?? [],
    provider: app.router.embeddingProvider(),
  })

  const designSystem = input.designSystemId
    ? app.designSystems.get(input.designSystemId, input.project)
    : null

  const referencesUsed: AssembledReference[] = hybrid.hits.map((h: any) => ({
    id: h.ref.id,
    revision: h.ref.revision,
    title: h.title,
    domain: h.domain ?? 'ui',
    pinned: Boolean(h.pinned),
    summary: h.intent,
  }))

  const sections: string[] = []

  // L0: Designated Design Paradigm / Skill (highest-priority methodology)
  const paradigmRes = app.designParadigms.getPromptBlock(input.paradigmId)
  if (paradigmRes.block) {
    sections.push(paradigmRes.block)
  }

  // L1: Always-On Professional Design Principles (role-scoped: visual guidelines do not pollute PM)
  const alwaysOn = app.designGuidelines.getAlwaysOnPromptBlock(input.role)
  if (alwaysOn.block) {
    sections.push(alwaysOn.block)
  }
  const alwaysOnSet = new Set(alwaysOn.ids)
  const alwaysOnDetails = app.designGuidelines.list().filter(g => alwaysOnSet.has(g.id)).map(g => ({ id: g.id, title: g.title }))
  const usedCompsAndFx: Array<{ id: string; name: string; kind: 'component' | 'visual-effect' }> = []

  // Optional pre-selected creative component variants & frontend visual effects (with real HTML/CSS/JS skeleton)
  if (Array.isArray(input.componentVariantIds) && input.componentVariantIds.length > 0) {
    const blocks: string[] = []
    for (const id of input.componentVariantIds) {
      const v = app.componentLibrary.get(id)
      if (v) {
        usedCompsAndFx.push({ id: v.id, name: v.name, kind: 'component' })
        blocks.push([
          `### 组件：${v.name}${v.enTerm ? ` (${v.enTerm})` : ''} (typeId=${v.typeId}, ${v.themeMode === 'adaptive' ? '自适应任意主题' : v.designSystemId})`,
          `- 融合指令：${v.adaptInstruction}`,
          `- 参考 HTML：\n\`\`\`html\n${v.code.html}\n\`\`\``,
          `- 参考 CSS：\n\`\`\`css\n${v.code.css}\n\`\`\``,
          v.code.js ? `- 参考 JS：\n\`\`\`js\n${v.code.js}\n\`\`\`` : '',
        ].filter(Boolean).join('\n'))
        continue
      }
      const fx = app.visualEffects.get(id)
      if (fx) {
        usedCompsAndFx.push({ id: fx.id, name: fx.name, kind: 'visual-effect' })
        blocks.push([
          `### 前沿视觉效果：${fx.name} (${fx.enTerm})`,
          `- 融合规范：${fx.promptSpec}`,
          `- 参考 HTML：\n\`\`\`html\n${fx.code.html}\n\`\`\``,
          `- 参考 CSS：\n\`\`\`css\n${fx.code.css}\n\`\`\``,
          fx.code.js ? `- 参考 JS：\n\`\`\`js\n${fx.code.js}\n\`\`\`` : '',
        ].filter(Boolean).join('\n'))
      }
    }
    if (blocks.length) {
      sections.push(`## 用户指定融入的创意组件与视觉效果（必须高保真还原其结构与动效，并适配当前主题 --ds-* 变量）\n\n${blocks.join('\n\n')}`)
    }
  }

  if (designSystem) {
    sections.push([
      `## 选定设计系统：${designSystem.name} (${designSystem.platform})`,
      `来源：${designSystem.sourceRef}`,
      `设计语言：${designSystem.promptFragment}`,
      `设计令牌（CSS Tokens）：\n\`\`\`json\n${JSON.stringify(designSystem.tokens, null, 2)}\n\`\`\``,
      designSystem.layoutGuidelines.length ? `布局规范：\n${designSystem.layoutGuidelines.map(g => `- ${g}`).join('\n')}` : '',
      designSystem.typographyGuidelines.length ? `排版规范：\n${designSystem.typographyGuidelines.map(g => `- ${g}`).join('\n')}` : '',
      designSystem.components.length ? `核心组件规范：\n${designSystem.components.map(c => `- **${c.name}**（${c.usage}）：${c.anatomy}；状态：${c.states.join('/')}；样式提示：\`${c.tailwindHint}\``).join('\n')}` : '',
    ].filter(Boolean).join('\n\n'))
  }

  if (hybrid.hits.length > 0) {
    const kbBlocks = hybrid.hits.map((h: any, idx: number) => [
      `### [知识 ${idx + 1}] ${h.title}${h.pinned ? '（用户显式指定）' : '（混合语义召回）'}`,
      `- 适用意图：${h.intent}`,
      Array.isArray(h.tags) && h.tags.length ? `- 标签：${h.tags.join('、')}` : '',
      `- 详细内容：\n${String(h.body ?? '').slice(0, 2200)}`,
    ].filter(Boolean).join('\n'))
    sections.push(`## 参考知识库依据（共 ${hybrid.hits.length} 条）\n\n${kbBlocks.join('\n\n')}`)
  }

  if (Array.isArray(input.requirementMatrix) && input.requirementMatrix.length > 0) {
    const reqLines = input.requirementMatrix.map((r: any, idx: number) =>
      `${idx + 1}. **${r.title || r.id || '需求'}**（${r.priority || 'P1'}）：${r.description || r.summary || ''} ${r.acceptance ? `｜验收：${r.acceptance}` : ''}`,
    )
    sections.push(`## 已确认需求矩阵（标准模式）\n\n${reqLines.join('\n')}`)
  }

  return {
    promptContext: sections.join('\n\n---\n\n'),
    referencesUsed,
    designSystem,
    alwaysOnGuidelineIds: alwaysOn.ids,
    appliedAssets: {
      paradigm: paradigmRes.paradigm ? { id: paradigmRes.paradigm.id, name: paradigmRes.paradigm.name, enTerm: paradigmRes.paradigm.enTerm } : null,
      alwaysOnGuidelines: alwaysOnDetails,
      componentsAndEffects: usedCompsAndFx,
      referencesCount: referencesUsed.length,
    },
  }
}
