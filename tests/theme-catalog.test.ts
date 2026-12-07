import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';

const CATALOG_URL = new URL('../src/host/ui-theme-catalog.ts', import.meta.url);
const MANIFEST_URL = new URL('../reviews/2026-11-28-theme-component-system/catalog-worker/sources/manifest.json', import.meta.url);

const COMPONENT_IDS = new Set([
  'button', 'input', 'choice', 'navigation', 'card', 'table', 'dialog', 'feedback',
  'interview', 'checkbox', 'radio', 'switch', 'select', 'combobox', 'textarea',
  'slider', 'date-picker', 'upload', 'tabs', 'breadcrumb', 'pagination', 'menu',
  'tooltip', 'popover', 'accordion', 'drawer', 'badge', 'avatar', 'progress',
  'skeleton', 'empty-state', 'tree',
]);

const VARIANTS: Record<string, Set<string>> = {
  progress: new Set(['linear', 'ring', 'runner']),
  card: new Set(['plain', 'illustrated', 'ticket']),
  default: new Set(['primary', 'secondary', 'expressive']),
};

type CatalogModule = {
  themeSources: readonly any[];
  designThemes: readonly any[];
};

const imported = import('../src/host/ui-theme-catalog.ts')
  .then((mod) => ({ mod: mod as CatalogModule, error: null as Error | null }))
  .catch((error: Error) => ({ mod: null, error }));

async function loadCatalog(): Promise<CatalogModule> {
  const result = await imported;
  if (!result.mod) {
    assert.fail(
      `Expected ./ui-theme-catalog.ts to exist and export themeSources/designThemes, but import failed: ${result.error?.message}`,
    );
  }
  return result.mod;
}

function hexToRgb(hex: string): [number, number, number] {
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];
}

function luminance(hex: string): number {
  const channel = (value: number) => {
    const c = value / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  const [r, g, b] = hexToRgb(hex);
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
}

test('module exists and exports the fixed API', async () => {
  const mod = await loadCatalog();
  assert.ok(Array.isArray(mod.themeSources), 'themeSources must be an array');
  assert.ok(Array.isArray(mod.designThemes), 'designThemes must be an array');
  assert.ok(mod.themeSources.length >= 18, `need >=18 verified sources, got ${mod.themeSources.length}`);
  assert.ok(mod.designThemes.length >= 108, `need >=108 themes, got ${mod.designThemes.length}`);
});

test('catalog has at least 36 PC and 72 APP themes, with unique ids and names', async () => {
  const { designThemes } = await loadCatalog();
  const pc = designThemes.filter((theme) => theme.platform === 'pc');
  const app = designThemes.filter((theme) => theme.platform === 'app');
  assert.ok(pc.length >= 36, `need >=36 PC themes, got ${pc.length}`);
  assert.ok(app.length >= 72, `need >=72 APP themes, got ${app.length}`);
  assert.equal(pc.length + app.length, designThemes.length, 'every theme must have a valid platform');
  for (const theme of designThemes) {
    assert.ok(['pc', 'app'].includes(theme.platform), `invalid platform: ${theme.id}`);
  }
  const ids = designThemes.map((theme) => theme.id);
  assert.equal(new Set(ids).size, ids.length, 'theme ids must be unique');
  const names = designThemes.map((theme) => theme.name);
  assert.equal(new Set(names).size, names.length, 'theme display names must be unique');
});

test('every theme has a complete, safe token set', async () => {
  const { designThemes } = await loadCatalog();
  const colorKeys = ['canvas', 'surface', 'text', 'muted', 'accent', 'border'] as const;
  for (const theme of designThemes) {
    const { tokens } = theme;
    assert.ok(tokens && typeof tokens === 'object', `${theme.id}: missing tokens`);
    for (const key of colorKeys) {
      assert.match(tokens[key], /^#[0-9a-f]{6}$/i, `${theme.id}: token ${key} must be a 6-digit hex color`);
    }
    assert.ok(Number.isInteger(tokens.radius) && tokens.radius >= 0 && tokens.radius <= 32, `${theme.id}: radius out of range`);
    assert.ok(Number.isInteger(tokens.space) && tokens.space >= 2 && tokens.space <= 24, `${theme.id}: space out of range`);
    assert.ok(contrast(tokens.text, tokens.surface) >= 4.5, `${theme.id}: text/surface contrast below 4.5`);
    assert.ok(contrast(tokens.text, tokens.canvas) >= 4.5, `${theme.id}: text/canvas contrast below 4.5`);
    assert.ok(contrast(tokens.muted, tokens.surface) >= 3, `${theme.id}: muted/surface contrast below 3`);
    assert.ok(contrast(tokens.accent, tokens.surface) >= 3, `${theme.id}: accent/surface contrast below 3`);
  }
});

test('every theme has >=4 valid, non-duplicated components and legal variants', async () => {
  const { designThemes } = await loadCatalog();
  for (const theme of designThemes) {
    assert.ok(Array.isArray(theme.components), `${theme.id}: components must be an array`);
    assert.ok(theme.components.length >= 4, `${theme.id}: need >=4 components`);
    const seen = new Set<string>();
    for (const component of theme.components) {
      assert.ok(COMPONENT_IDS.has(component.componentId), `${theme.id}: invalid componentId ${component.componentId}`);
      assert.ok(!seen.has(component.componentId), `${theme.id}: duplicate component ${component.componentId}`);
      seen.add(component.componentId);
      const allowed = VARIANTS[component.componentId] ?? VARIANTS.default!;
      assert.ok(allowed.has(component.variantId), `${theme.id}/${component.componentId}: invalid variant ${component.variantId}`);
      assert.ok(typeof component.reason === 'string' && component.reason.trim().length >= 8, `${theme.id}/${component.componentId}: reason too short`);
    }
  }
});

test('theme copy is substantive, provenance is honest, and source links resolve', async () => {
  const { designThemes, themeSources } = await loadCatalog();
  const sourceIds = new Set(themeSources.map((source) => source.id));
  assert.equal(sourceIds.size, themeSources.length, 'source ids must be unique');
  const used = new Set<string>();
  for (const theme of designThemes) {
    assert.ok(['curated-recipe', 'native-theme'].includes(theme.provenance), `${theme.id}: invalid provenance`);
    for (const field of ['name', 'family', 'summary', 'layout', 'typography', 'shape', 'density', 'motion', 'useWhen', 'avoid'] as const) {
      assert.ok(typeof theme[field] === 'string' && theme[field].trim().length >= 2, `${theme.id}: empty ${field}`);
    }
    assert.ok(theme.summary.length >= 24, `${theme.id}: summary too short`);
    assert.ok(theme.layout.length >= 12, `${theme.id}: layout too short`);
    assert.ok(theme.typography.length >= 12, `${theme.id}: typography too short`);
    assert.ok(theme.shape.length >= 8, `${theme.id}: shape too short`);
    assert.ok(Array.isArray(theme.sourceIds) && theme.sourceIds.length >= 2, `${theme.id}: need >=2 sourceIds`);
    for (const sourceId of theme.sourceIds) {
      assert.ok(sourceIds.has(sourceId), `${theme.id}: unknown sourceId ${sourceId}`);
      used.add(sourceId);
    }
  }
  for (const source of themeSources) {
    assert.ok(used.has(source.id), `source ${source.id} is never mapped to a theme`);
  }
});

test('no duplicate visual signature and adjacent themes differ in >=2 of layout/typography/shape', async () => {
  const { designThemes } = await loadCatalog();
  const signatures = new Map<string, string>();
  for (const theme of designThemes) {
    const signature = `${theme.layout}\u0000${theme.typography}\u0000${theme.shape}`;
    assert.ok(!signatures.has(signature), `${theme.id} duplicates visual signature of ${signatures.get(signature)}`);
    signatures.set(signature, theme.id);
  }
  for (const platform of ['pc', 'app'] as const) {
    const list = designThemes.filter((theme) => theme.platform === platform);
    for (let i = 1; i < list.length; i += 1) {
      const prev = list[i - 1];
      const next = list[i];
      const differences = ['layout', 'typography', 'shape'].filter((key) => prev[key] !== next[key]).length;
      assert.ok(differences >= 2, `${prev.id} and ${next.id} differ in only ${differences} visual dimension(s)`);
    }
  }
});

test('sources have fixed commits, exact quotes, hashes and real saved text', async () => {
  const { themeSources } = await loadCatalog();
  assert.ok(themeSources.length >= 18, 'need >=18 sources');
  const manifest = JSON.parse(await readFile(MANIFEST_URL, 'utf8')) as any[];
  assert.ok(Array.isArray(manifest), 'sources/manifest.json must be an array');
  assert.equal(manifest.length, themeSources.length, 'manifest and TS source counts must match');
  const byId = new Map(manifest.map((entry) => [entry.id, entry]));
  for (const source of themeSources) {
    assert.match(source.id, /^[a-z0-9-]+$/, `bad source id ${source.id}`);
    assert.ok(typeof source.name === 'string' && source.name.length >= 2, `${source.id}: missing name`);
    assert.match(source.commit, /^[0-9a-f]{40}$/, `${source.id}: commit must be 40 lowercase hex chars`);
    assert.match(source.url, new RegExp(`^https://github\\.com/[^/]+/[^/]+/blob/${source.commit}/.+$`), `${source.id}: url must pin the commit`);
    assert.match(source.sha256, /^[0-9a-f]{64}$/, `${source.id}: sha256 must be 64 lowercase hex chars`);
    assert.match(source.fetchedAt, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/, `${source.id}: fetchedAt must be ISO UTC`);
    assert.ok(typeof source.license === 'string' && source.license.trim().length > 0, `${source.id}: license required (unknown allowed)`);
    assert.ok(typeof source.path === 'string' && source.path.length > 0, `${source.id}: path required`);
    assert.ok(typeof source.quote === 'string' && source.quote.trim().length >= 60, `${source.id}: quote too short`);
    assert.ok(!source.quote.includes('…') && !source.quote.includes('...'), `${source.id}: quote must not elide its middle`);
    const raw = await readFile(new URL(`../reviews/2026-11-28-theme-component-system/catalog-worker/sources/raw/${source.id}.md`, import.meta.url), 'utf8');
    assert.ok(raw.includes(source.quote), `${source.id}: quote is not verbatim in saved raw text`);
    assert.equal(createHash('sha256').update(raw, 'utf8').digest('hex'), source.sha256, `${source.id}: sha256 mismatch`);
    const entry = byId.get(source.id);
    assert.ok(entry, `${source.id}: missing manifest entry`);
    for (const key of ['name', 'url', 'commit', 'path', 'sha256', 'license', 'fetchedAt', 'quote'] as const) {
      assert.equal(source[key], entry[key], `${source.id}: TS ${key} differs from manifest`);
    }
    if (source.license === 'unknown') {
      assert.equal(entry.licenseFile, null, `${source.id}: unknown license must not claim a license file`);
    } else {
      assert.ok(entry.licenseFile, `${source.id}: manifest must record the verified license file`);
      const licenseText = await readFile(new URL(`../reviews/2026-11-28-theme-component-system/catalog-worker/sources/licenses/${source.id}.txt`, import.meta.url), 'utf8');
      assert.ok(licenseText.trim().length >= 50, `${source.id}: saved license text is too short`);
    }
  }
});

test('Markdown deliverables enumerate every theme and every source mapping', async () => {
  const { designThemes, themeSources } = await loadCatalog();
  const pcDoc = await readFile(new URL('../reviews/2026-11-28-theme-component-system/catalog-worker/THEMES-PC.md', import.meta.url), 'utf8');
  const appDoc = await readFile(new URL('../reviews/2026-11-28-theme-component-system/catalog-worker/THEMES-APP.md', import.meta.url), 'utf8');
  const sourceDoc = await readFile(new URL('../reviews/2026-11-28-theme-component-system/catalog-worker/SOURCE-MAP.md', import.meta.url), 'utf8');
  const pcCount = (pcDoc.match(/^\d+\. /gm) ?? []).length;
  const appCount = (appDoc.match(/^\d+\. /gm) ?? []).length;
  assert.equal(pcCount, designThemes.filter((theme) => theme.platform === 'pc').length, 'THEMES-PC.md must list every PC theme');
  assert.equal(appCount, designThemes.filter((theme) => theme.platform === 'app').length, 'THEMES-APP.md must list every APP theme');
  for (const theme of designThemes) {
    assert.match(pcDoc + appDoc, new RegExp(theme.id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), `missing theme ${theme.id}`);
  }
  for (const source of themeSources) {
    assert.ok(sourceDoc.includes(source.id), `SOURCE-MAP.md missing ${source.id}`);
    assert.ok(sourceDoc.includes(source.url), `SOURCE-MAP.md missing pinned URL for ${source.id}`);
  }
});
