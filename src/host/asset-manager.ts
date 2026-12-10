import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import { fail } from '../shared/errors.ts'
import type { Application } from './application.ts'
import type { ComponentVariant } from './component-library-v2.ts'
import type { DesignGuideline } from './design-guidelines.ts'
import type { DesignParadigm } from './design-paradigms.ts'
import type { DesignSystemAsset } from './design-systems.ts'
import type { VisualEffectAsset } from './visual-effects.ts'

export interface AssetBackupBundle {
  bundleVersion: 1
  createdAt: string
  label: string
  customThemes: DesignSystemAsset[]
  customComponents: ComponentVariant[]
  customVisualEffects: VisualEffectAsset[]
  guidelinesStore: { overrides: Record<string, Partial<DesignGuideline>>; custom: DesignGuideline[] }
  customParadigms: DesignParadigm[]
}

export class AssetManager {
  private readonly app: Application

  constructor(app: Application) {
    this.app = app
  }

  private backupDir(): string {
    const dir = this.app.kb.layout.path('kb/backups')
    mkdirSync(dir, { recursive: true })
    return dir
  }

  private guidelinesPath(): string {
    const dir = this.app.kb.layout.path('kb/design-systems')
    mkdirSync(dir, { recursive: true })
    return join(dir, 'guidelines.json')
  }

  private readGuidelinesStore(): { overrides: Record<string, Partial<DesignGuideline>>; custom: DesignGuideline[] } {
    const p = this.guidelinesPath()
    if (!existsSync(p)) return { overrides: {}, custom: [] }
    try {
      const parsed = JSON.parse(readFileSync(p, 'utf8'))
      return {
        overrides: parsed?.overrides && typeof parsed.overrides === 'object' ? parsed.overrides : {},
        custom: Array.isArray(parsed?.custom) ? parsed.custom : [],
      }
    } catch {
      return { overrides: {}, custom: [] }
    }
  }

  private readCustomThemes(): DesignSystemAsset[] {
    const rows = this.app.kb.state.db.prepare('SELECT asset_json FROM design_systems ORDER BY updated_at DESC').all() as Array<{ asset_json: string }>
    return rows.map(r => JSON.parse(r.asset_json) as DesignSystemAsset)
  }

  buildBundle(label = '手动备份', kinds?: string[]): AssetBackupBundle {
    const pick = (k: string) => !kinds?.length || kinds.includes(k)
    return {
      bundleVersion: 1,
      createdAt: new Date().toISOString(),
      label,
      customThemes: pick('theme') ? this.readCustomThemes() : [],
      customComponents: pick('component') ? this.app.componentLibrary.readCustom() : [],
      customVisualEffects: pick('visual-effect') ? this.app.visualEffects.readCustom() : [],
      guidelinesStore: pick('guideline') ? this.readGuidelinesStore() : { overrides: {}, custom: [] },
      customParadigms: pick('paradigm') ? this.app.designParadigms.readCustom() : [],
    }
  }

  backup(label = '手动备份'): { filename: string; createdAt: string; counts: Record<string, number> } {
    const bundle = this.buildBundle(label)
    const stamp = bundle.createdAt.replace(/[:.]/g, '-')
    const filename = `assets-backup-${stamp}.json`
    writeFileSync(join(this.backupDir(), filename), JSON.stringify(bundle, null, 2), 'utf8')
    return {
      filename,
      createdAt: bundle.createdAt,
      counts: {
        themes: bundle.customThemes.length,
        components: bundle.customComponents.length,
        visualEffects: bundle.customVisualEffects.length,
        guidelines: bundle.guidelinesStore.custom.length,
        paradigms: bundle.customParadigms.length,
      },
    }
  }

  listBackups(): { backups: Array<{ filename: string; createdAt: string; label: string; counts: Record<string, number> }> } {
    const dir = this.backupDir()
    const files = readdirSync(dir).filter(f => f.startsWith('assets-backup-') && f.endsWith('.json')).sort().reverse()
    const backups = files.slice(0, 30).map(filename => {
      try {
        const b = JSON.parse(readFileSync(join(dir, filename), 'utf8')) as AssetBackupBundle
        return {
          filename,
          createdAt: b.createdAt || '',
          label: b.label || '快照备份',
          counts: {
            themes: b.customThemes?.length || 0,
            components: b.customComponents?.length || 0,
            visualEffects: b.customVisualEffects?.length || 0,
            guidelines: b.guidelinesStore?.custom?.length || 0,
            paradigms: b.customParadigms?.length || 0,
          },
        }
      } catch {
        return { filename, createdAt: '', label: '损坏的备份', counts: {} as Record<string, number> }
      }
    })
    return { backups }
  }

  importBundle(bundle: Partial<AssetBackupBundle>, mode: 'merge' | 'replace' = 'merge'): {
    imported: Record<string, number>
    safetyBackup: string
  } {
    if (!bundle || typeof bundle !== 'object') fail('INVALID_ARGUMENTS', { message: '无效的资产包 JSON。' })
    const safety = this.backup(`导入前自动备份 (${mode})`)

    if (mode === 'replace') {
      this.app.kb.state.db.prepare('DELETE FROM design_systems').run()
      this.app.componentLibrary.writeCustom([])
      this.app.visualEffects.writeCustom([])
      writeFileSync(this.guidelinesPath(), JSON.stringify({ overrides: {}, custom: [] }, null, 2), 'utf8')
      this.app.designParadigms.writeCustom([])
    }

    let tCount = 0, cCount = 0, fxCount = 0, gCount = 0, pCount = 0

    for (const t of bundle.customThemes || []) {
      if (!t?.name) continue
      this.app.designSystems.save(t)
      tCount++
    }
    for (const c of bundle.customComponents || []) {
      if (!c?.name || !c?.adaptInstruction) continue
      this.app.componentLibrary.save(c)
      cCount++
    }
    for (const fx of bundle.customVisualEffects || []) {
      if (!fx?.name || !fx?.promptSpec) continue
      this.app.visualEffects.save(fx)
      fxCount++
    }
    if (bundle.guidelinesStore) {
      const cur = this.readGuidelinesStore()
      const mergedOverrides = mode === 'replace'
        ? (bundle.guidelinesStore.overrides || {})
        : { ...cur.overrides, ...(bundle.guidelinesStore.overrides || {}) }
      const existingCustom = mode === 'replace' ? [] : cur.custom
      const incoming = Array.isArray(bundle.guidelinesStore.custom) ? bundle.guidelinesStore.custom : []
      const byId = new Map<string, DesignGuideline>()
      for (const g of existingCustom) byId.set(g.id, g)
      for (const g of incoming) { if (g?.id && g?.title) { byId.set(g.id, g); gCount++ } }
      writeFileSync(this.guidelinesPath(), JSON.stringify({ overrides: mergedOverrides, custom: [...byId.values()] }, null, 2), 'utf8')
    }
    for (const p of bundle.customParadigms || []) {
      if (!p?.name || !p?.skillBody) continue
      this.app.designParadigms.save(p)
      pCount++
    }

    return {
      imported: { themes: tCount, components: cCount, visualEffects: fxCount, guidelines: gCount, paradigms: pCount },
      safetyBackup: safety.filename,
    }
  }

  restore(filename: string): { restored: boolean; imported: Record<string, number>; safetyBackup: string } {
    const clean = basename(String(filename ?? '').trim())
    const full = join(this.backupDir(), clean)
    if (!clean.startsWith('assets-backup-') || !existsSync(full)) {
      fail('NOT_FOUND', { message: `未找到备份文件 ${clean}` })
    }
    const bundle = JSON.parse(readFileSync(full, 'utf8')) as AssetBackupBundle
    const res = this.importBundle(bundle, 'replace')
    return { restored: true, ...res }
  }

  clearCustom(options: { kinds?: string[]; resetAlwaysOn?: boolean } = {}): {
    cleared: string[]
    safetyBackup: string
  } {
    const safety = this.backup('清空自定义资产前自动备份')
    const kinds = options.kinds?.length ? options.kinds : ['theme', 'component', 'visual-effect', 'guideline', 'paradigm']
    const cleared: string[] = []

    if (kinds.includes('theme')) {
      this.app.kb.state.db.prepare('DELETE FROM design_systems').run()
      cleared.push('theme')
    }
    if (kinds.includes('component')) {
      this.app.componentLibrary.writeCustom([])
      cleared.push('component')
    }
    if (kinds.includes('visual-effect')) {
      this.app.visualEffects.writeCustom([])
      cleared.push('visual-effect')
    }
    if (kinds.includes('guideline')) {
      const cur = this.readGuidelinesStore()
      writeFileSync(
        this.guidelinesPath(),
        JSON.stringify({ overrides: options.resetAlwaysOn ? {} : cur.overrides, custom: [] }, null, 2),
        'utf8',
      )
      cleared.push('guideline')
    }
    if (kinds.includes('paradigm')) {
      this.app.designParadigms.writeCustom([])
      cleared.push('paradigm')
    }

    return { cleared, safetyBackup: safety.filename }
  }

  async call(action: string, args: any = {}): Promise<any> {
    if (action === 'studio.assetsAdmin.backup') return this.backup(String(args.label || '手动备份'))
    if (action === 'studio.assetsAdmin.listBackups') return this.listBackups()
    if (action === 'studio.assetsAdmin.restore') return this.restore(String(args.filename ?? ''))
    if (action === 'studio.assetsAdmin.export') return { bundle: this.buildBundle('导出资产包', args.kinds) }
    if (action === 'studio.assetsAdmin.import') return this.importBundle(args.bundle, args.mode === 'replace' ? 'replace' : 'merge')
    if (action === 'studio.assetsAdmin.clearCustom') return this.clearCustom(args)
    fail('INVALID_ACTION')
  }
}
