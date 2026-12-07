/**
 * component-recipes.ts
 *
 * Pure, dependency-free component expression recipes (32 components × 3
 * structurally different interactive implementations) for PC and APP.
 * Copy this file into src/host and call the exported API. The generated
 * document is self-contained and safe for:
 *
 *   <iframe sandbox="allow-scripts allow-forms" src="...">
 *
 * It never fetches, never navigates the host, never uses top/parent or
 * storage, and only renders inline original SVG artwork.
 */

export type RecipePlatform = 'pc' | 'app';

export interface ComponentRecipe {
  componentId: string;
  id: string;
  name: string;
  description: string;
  structure: string;
  useWhen: string;
  platforms: RecipePlatform[];
}

type TokenInput = Partial<{
  canvas: string;
  surface: string;
  text: string;
  muted: string;
  accent: string;
  border: string;
  radius: number;
  space: number;
}>;

type TokenSet = Required<{
  canvas: string;
  surface: string;
  text: string;
  muted: string;
  accent: string;
  border: string;
  radius: number;
  space: number;
}>;

const DEFAULT_TOKENS: TokenSet = Object.freeze({
  canvas: '#f2f0ea',
  surface: '#fffdf8',
  text: '#20221f',
  muted: '#6e7168',
  accent: '#1f6a52',
  border: '#d8d3c6',
  radius: 12,
  space: 8,
});

const TOKEN_KEYS = new Set([
  'canvas', 'surface', 'text', 'muted', 'accent', 'border', 'radius', 'space',
]);
const COLOR_PATTERN = /^#(?:[0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i;

function validateTokens(input: TokenInput | undefined | null): TokenSet {
  if (input === undefined) return { ...DEFAULT_TOKENS };
  if (input === null || typeof input !== 'object' || Array.isArray(input)) {
    throw new TypeError('tokens 必须是对象或省略');
  }
  const unknown = Object.keys(input).filter((key) => !TOKEN_KEYS.has(key));
  if (unknown.length) throw new TypeError(`tokens 包含未知键：${unknown.join(', ')}`);
  const next = { ...DEFAULT_TOKENS };
  for (const key of ['canvas', 'surface', 'text', 'muted', 'accent', 'border'] as const) {
    const value = input[key];
    if (value === undefined) continue;
    if (typeof value !== 'string' || !COLOR_PATTERN.test(value)) {
      throw new TypeError(`token ${key} 必须是 3/6/8 位十六进制颜色，拒绝可注入样式`);
    }
    next[key] = value;
  }
  for (const key of ['radius', 'space'] as const) {
    const value = input[key];
    if (value === undefined) continue;
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 64) {
      throw new TypeError(`token ${key} 必须是 0 到 64 之间的数值`);
    }
    next[key] = value;
  }
  return next;
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

interface RenderContext {
  platform: RecipePlatform;
  tokens: TokenSet;
}

interface VariantSpec {
  id: string;
  name: string;
  description: string;
  structure: string;
  useWhen: string;
  css: string;
  html: (context: RenderContext) => string;
  js: string;
}

interface ComponentSpec {
  id: string;
  label: string;
  variants: VariantSpec[];
}

const COMPONENTS: Record<string, ComponentSpec> = Object.create(null) as Record<string, ComponentSpec>;

function defineComponent(spec: ComponentSpec): void {
  if (!spec.id || COMPONENTS[spec.id]) throw new Error(`组件重复或缺失：${spec.id}`);
  if (spec.variants.length !== 3) throw new Error(`${spec.id} 必须恰好三个表达`);
  const ids = new Set(spec.variants.map((variant) => variant.id));
  if (ids.size !== 3) throw new Error(`${spec.id} 变体 id 重复`);
  COMPONENTS[spec.id] = spec;
}

const icons: Record<string, string> = {
  arrowRight: '<path d="M4 12h15m-5-5 5 5-5 5"/>',
  chevronDown: '<path d="m6 9 6 6 6-6"/>',
  chevronRight: '<path d="m9 6 6 6-6 6"/>',
  chevronLeft: '<path d="m15 6-6 6 6 6"/>',
  check: '<path d="m5 12.5 4.2 4.2L19 7"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>',
  filter: '<path d="M4 6h16M7 12h10M10 18h4"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  more: '<circle cx="5" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="19" cy="12" r="1.4"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5m0-8.2v.2"/>',
  calendar: '<rect x="4" y="5.5" width="16" height="14.5" rx="2"/><path d="M4 10h16M8 3.5v4M16 3.5v4"/>',
  upload: '<path d="M12 16V4m-5 5 5-5 5 5"/><path d="M5 15v3.5h14V15"/>',
  file: '<path d="M7 3.5h7l4 4V21H7z"/><path d="M14 3.5V8h4"/>',
  folder: '<path d="M3.5 6.5h6l2 2h9v11h-17z"/>',
  inbox: '<path d="M4 4.5h16v15H4z"/><path d="M4 14h4l1.5 2.5h5L16 14h4"/>',
  user: '<circle cx="12" cy="8.5" r="3.5"/><path d="M5 20c.8-4 3.2-6 7-6s6.2 2 7 6"/>',
  bell: '<path d="M6 17h12l-1.5-2.5V10a4.5 4.5 0 0 0-9 0v4.5z"/><path d="M10 20h4"/>',
  play: '<path d="m9 6 9 6-9 6z"/>',
  refresh: '<path d="M19 8.5A7.5 7.5 0 1 0 19.5 14"/><path d="M19 4v5h-5"/>',
  external: '<path d="M14 4h6v6M20 4l-9 9"/><path d="M18 14v6H4V6h6"/>',
  sliders: '<path d="M5 4v16M12 4v16M19 4v16"/><circle cx="5" cy="9" r="2"/><circle cx="12" cy="15" r="2"/><circle cx="19" cy="8" r="2"/>',
  grid: '<rect x="4" y="4" width="7" height="7" rx="1"/><rect x="13" y="4" width="7" height="7" rx="1"/><rect x="4" y="13" width="7" height="7" rx="1"/><rect x="13" y="13" width="7" height="7" rx="1"/>',
  list: '<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="5" cy="6" r="1"/><circle cx="5" cy="12" r="1"/><circle cx="5" cy="18" r="1"/>',
  lock: '<rect x="5" y="10" width="14" height="10" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
  eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
  link: '<path d="M10 14a4 4 0 0 1 0-6l2-2a4 4 0 0 1 6 6l-1.5 1.5"/><path d="M14 10a4 4 0 0 1 0 6l-2 2a4 4 0 0 1-6-6l1.5-1.5"/>',
  camera: '<rect x="3.5" y="7" width="17" height="12.5" rx="2"/><circle cx="12" cy="13" r="3.5"/><path d="m8 7 1.5-2.5h5L16 7"/>',
  trash: '<path d="M5 7h14M9 7V4.5h6V7m-8 0 1 13h8l1-13"/>',
  star: '<path d="m12 4 2.4 5 5.6.8-4 3.9.9 5.5-4.9-2.6-4.9 2.6.9-5.5-4-3.9 5.6-.8z"/>',
  send: '<path d="M4 12 20 5l-6 15-3-6z"/><path d="M11 14l9-9"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5.5l3.5 2"/>',
  code: '<path d="m8 7-5 5 5 5M16 7l5 5-5 5M13 4l-2 16"/>',
};

function icon(name: keyof typeof icons, className = 'icon'): string {
  return `<svg class="${className}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${icons[name]}</svg>`;
}

function avatarSvg(seed: number, label: string, className = 'avatar-art'): string {
  const palettes = [
    { bg: '#dbe7dc', skin: '#e9c7a7', hair: '#4a3a2d', shirt: 'var(--accent)' },
    { bg: '#eadfd0', skin: '#d8ab86', hair: '#22262a', shirt: '#8a5a44' },
    { bg: '#dde3eb', skin: '#f0cfb2', hair: '#7a5230', shirt: '#405b70' },
    { bg: '#e9e2d2', skin: '#c99570', hair: '#2f2a26', shirt: '#6f7350' },
    { bg: '#e4dfea', skin: '#e6bd9d', hair: '#5b4335', shirt: '#64526f' },
  ];
  const palette = palettes[Math.abs(seed) % palettes.length]!;
  const hair =
    seed % 3 === 0
      ? `<path d="M17 22c0-8 6-12 11-12s11 4 11 12c-3-4-6-6-11-6s-8 2-11 6z" fill="${palette.hair}"/>`
      : seed % 3 === 1
        ? `<path d="M17 23c1-9 5-13 11-13s10 4 11 13c-2-3-4-5-6-6-2 3-7 4-10 3-2 1-4 2-6 3z" fill="${palette.hair}"/>`
        : `<path d="M17 21c1-8 5-11 11-11s10 3 11 11c-4-2-7-4-11-4s-7 2-11 4z" fill="${palette.hair}"/>`;
  return `<svg class="${className}" viewBox="0 0 56 56" role="img" aria-label="${escapeHtml(label)}" xmlns="http://www.w3.org/2000/svg">
<rect width="56" height="56" rx="18" fill="${palette.bg}"/>
<circle cx="28" cy="23" r="10.5" fill="${palette.skin}"/>
${hair}
<path d="M10 56c1.5-12 8.5-19 18-19s16.5 7 18 19z" fill="${palette.shirt}" opacity=".92"/>
<circle cx="24" cy="23" r="1.2" fill="#2a2520"/><circle cx="32" cy="23" r="1.2" fill="#2a2520"/>
<path d="M25 28c2 1.5 4 1.5 6 0" fill="none" stroke="#7a5140" stroke-width="1.2" stroke-linecap="round"/>
</svg>`;
}

function barcodeSvg(): string {
  const pattern = [2, 1, 1, 3, 1, 2, 1, 1, 4, 1, 2, 2, 1, 3, 1, 1, 2, 1, 3, 1, 1, 2, 4, 1, 2, 1, 1, 3];
  let x = 6;
  let bars = '';
  pattern.forEach((width, index) => {
    bars += `<rect x="${x}" y="4" width="${width}" height="${index % 7 === 0 ? 30 : 38}" fill="currentColor"/>`;
    x += width + (index % 3 === 0 ? 3 : 2);
  });
  return `<svg data-barcode class="barcode" viewBox="0 0 150 48" role="img" aria-label="示例条码图形" xmlns="http://www.w3.org/2000/svg">${bars}<path d="M4 44h142" fill="none" stroke="currentColor" stroke-width="1" opacity=".45"/><text x="6" y="40" font-family="ui-monospace, monospace" font-size="6" fill="currentColor">SAMPLE 000 000</text></svg>`;
}

function artLayeredCards(): string {
  return `<svg class="art art--cards" viewBox="0 0 520 300" role="img" aria-label="层叠卡片与轨道圆点的原创插图" xmlns="http://www.w3.org/2000/svg">
<rect width="520" height="300" rx="24" fill="var(--accent)" opacity=".1"/>
<circle cx="418" cy="70" r="34" fill="var(--accent)" opacity=".2"/>
<circle cx="454" cy="116" r="9" fill="var(--accent)" opacity=".45"/>
<path d="M60 232c58-34 104-50 164-30s96 18 154-12 82-22 116-6" fill="none" stroke="var(--accent)" stroke-width="2" opacity=".35"/>
<g transform="translate(112 76) rotate(-7)">
  <rect width="196" height="142" rx="14" fill="var(--surface)" stroke="var(--border)"/>
  <rect x="18" y="20" width="72" height="8" rx="4" fill="var(--accent)" opacity=".5"/>
  <rect x="18" y="40" width="142" height="7" rx="3.5" fill="var(--text)" opacity=".18"/>
  <rect x="18" y="56" width="116" height="7" rx="3.5" fill="var(--text)" opacity=".14"/>
  <rect x="18" y="86" width="76" height="38" rx="8" fill="var(--accent)" opacity=".16"/>
</g>
<g transform="translate(210 100) rotate(5)">
  <rect width="206" height="146" rx="14" fill="var(--surface)" stroke="var(--border)"/>
  <circle cx="36" cy="34" r="15" fill="var(--accent)" opacity=".2"/>
  <path d="M28 34l5 5 10-11" fill="none" stroke="var(--accent)" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
  <rect x="62" y="24" width="92" height="8" rx="4" fill="var(--text)" opacity=".28"/>
  <rect x="62" y="40" width="66" height="6" rx="3" fill="var(--muted)" opacity=".35"/>
  <rect x="22" y="76" width="160" height="7" rx="3.5" fill="var(--text)" opacity=".13"/>
  <rect x="22" y="92" width="128" height="7" rx="3.5" fill="var(--text)" opacity=".13"/>
  <rect x="22" y="118" width="58" height="14" rx="7" fill="var(--accent)" opacity=".75"/>
</g>
<path d="M76 250h46M96 238v24" stroke="var(--accent)" stroke-width="2" opacity=".3"/>
</svg>`;
}

function artSearchEmpty(): string {
  return `<svg class="art art--empty" viewBox="0 0 360 220" role="img" aria-label="放大镜与空结果页的原创插图" xmlns="http://www.w3.org/2000/svg">
<rect width="360" height="220" rx="22" fill="var(--accent)" opacity=".07"/>
<rect x="82" y="44" width="176" height="132" rx="14" fill="var(--surface)" stroke="var(--border)"/>
<rect x="102" y="66" width="74" height="7" rx="3.5" fill="var(--text)" opacity=".22"/>
<rect x="102" y="82" width="132" height="6" rx="3" fill="var(--text)" opacity=".12"/>
<rect x="102" y="98" width="112" height="6" rx="3" fill="var(--text)" opacity=".12"/>
<circle cx="202" cy="118" r="30" fill="var(--accent)" opacity=".12" stroke="var(--accent)" stroke-width="3"/>
<path d="m224 140 24 24" stroke="var(--accent)" stroke-width="6" stroke-linecap="round"/>
<path d="M190 118h24" stroke="var(--accent)" stroke-width="3" stroke-linecap="round"/>
<circle cx="296" cy="62" r="12" fill="var(--accent)" opacity=".24"/>
<circle cx="66" cy="168" r="7" fill="var(--accent)" opacity=".35"/>
</svg>`;
}

function artFirstUse(): string {
  return `<svg class="art art--create" viewBox="0 0 360 220" role="img" aria-label="空白画布与加号的原创插图" xmlns="http://www.w3.org/2000/svg">
<rect width="360" height="220" rx="22" fill="var(--accent)" opacity=".07"/>
<path d="M64 164c42-26 82-34 124-16s70 22 108 2" fill="none" stroke="var(--accent)" stroke-width="2" opacity=".32"/>
<rect x="112" y="38" width="140" height="126" rx="16" fill="var(--surface)" stroke="var(--border)"/>
<path d="M132 64h100M132 82h64" stroke="var(--text)" stroke-width="7" stroke-linecap="round" opacity=".16"/>
<circle cx="182" cy="126" r="27" fill="var(--accent)" opacity=".14"/>
<path d="M182 113v26M169 126h26" stroke="var(--accent)" stroke-width="3" stroke-linecap="round"/>
<g fill="var(--accent)" opacity=".3"><circle cx="292" cy="72" r="8"/><circle cx="80" cy="82" r="5"/><rect x="278" y="152" width="20" height="20" rx="5"/></g>
</svg>`;
}

function artFilterEmpty(): string {
  return `<svg class="art art--filter" viewBox="0 0 360 220" role="img" aria-label="漏斗与空白结果卡的原创插图" xmlns="http://www.w3.org/2000/svg">
<rect width="360" height="220" rx="22" fill="var(--accent)" opacity=".07"/>
<path d="M96 56h168l-58 70v50l-52 22v-72z" fill="var(--surface)" stroke="var(--border)" stroke-width="2"/>
<path d="M122 78h116" stroke="var(--accent)" stroke-width="3" stroke-linecap="round" opacity=".6"/>
<path d="M138 96h84" stroke="var(--text)" stroke-width="3" stroke-linecap="round" opacity=".18"/>
<circle cx="284" cy="156" r="25" fill="var(--accent)" opacity=".14"/>
<path d="m272 168 24-24" stroke="var(--accent)" stroke-width="3" stroke-linecap="round"/>
<circle cx="282" cy="64" r="8" fill="var(--accent)" opacity=".3"/>
</svg>`;
}

function artUpload(): string {
  return `<svg class="art art--upload" viewBox="0 0 360 180" role="img" aria-label="纸张飞入托盘的原创插图" xmlns="http://www.w3.org/2000/svg">
<rect width="360" height="180" rx="22" fill="var(--accent)" opacity=".07"/>
<path d="M96 150h168" stroke="var(--border)" stroke-width="3" stroke-linecap="round"/>
<path d="M140 146V72l40-26 40 26v74" fill="var(--surface)" stroke="var(--border)" stroke-width="2"/>
<path d="M164 82h32M164 98h32" stroke="var(--text)" stroke-width="4" stroke-linecap="round" opacity=".16"/>
<circle cx="180" cy="126" r="18" fill="var(--accent)" opacity=".16"/>
<path d="M180 134v-16m-7 7 7-7 7 7" stroke="var(--accent)" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
<g fill="var(--accent)" opacity=".28"><circle cx="94" cy="60" r="7"/><circle cx="270" cy="90" r="10"/><circle cx="292" cy="52" r="4"/></g>
</svg>`;
}

function miniRunnerSvg(): string {
  return `<svg class="mini-runner-art" viewBox="0 0 48 48" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">
<circle cx="30" cy="9" r="4.5" fill="currentColor"/>
<path d="M28 15 21 24l7 6-2 11M27 18l8 4 6-2M23 29l-9 6" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>
<path d="M21 24 12 20M29 41l8 3" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round"/>
</svg>`;
}

const BASE_CSS = `
:root{
  --font: ui-sans-serif, -apple-system, BlinkMacSystemFont, "PingFang SC", "Noto Sans SC", "Segoe UI", sans-serif;
  --mono: ui-monospace, "SFMono-Regular", Menlo, Consolas, monospace;
  --shadow: 0 32px 80px -48px rgba(25, 32, 26, .42);
  --focus: 2px solid var(--accent);
  color-scheme: light;
}
*{box-sizing:border-box}
html,body{margin:0;min-width:0}
html{background:var(--canvas)}
body{
  min-height:100vh;
  overflow-x:hidden;
  font-family:var(--font);
  font-size:16px;
  line-height:1.55;
  color:var(--text);
  background:
    radial-gradient(1100px 500px at 85% -10%, color-mix(in srgb, var(--accent) 8%, transparent), transparent 68%),
    linear-gradient(180deg, color-mix(in srgb, var(--accent) 4%, var(--canvas)), var(--canvas) 420px);
  -webkit-font-smoothing:antialiased;
}
button,input,select,textarea{font:inherit;color:inherit}
button{cursor:pointer}
[hidden]{display:none !important}
::selection{background:color-mix(in srgb, var(--accent) 28%, transparent)}
.stage{
  width:min(100%, 980px);
  margin:0 auto;
  padding:clamp(14px, 2.4vw, 30px);
  display:grid;
  gap:clamp(12px, 2vw, 20px);
  min-width:0;
}
.stage-head{display:flex;align-items:end;justify-content:space-between;gap:18px;flex-wrap:wrap;min-width:0}
.stage-title{display:grid;gap:4px;min-width:0}
.kicker{
  margin:0;
  font-family:var(--mono);
  font-size:.68rem;
  letter-spacing:.12em;
  text-transform:uppercase;
  color:var(--muted);
}
.stage h1{margin:0;font-size:clamp(1.05rem, 1.9vw, 1.3rem);line-height:1.25;font-weight:650;letter-spacing:-.015em}
.stage h1 span{color:var(--muted);font-weight:450}
.stage-desc{margin:0;max-width:62ch;color:var(--muted);font-size:.82rem;line-height:1.55}
.stage-meta{display:flex;gap:6px;align-items:center;flex-wrap:wrap;padding-bottom:2px}
.meta-chip{
  display:inline-flex;align-items:center;gap:5px;
  border:1px solid var(--border);border-radius:999px;
  padding:4px 9px;background:color-mix(in srgb, var(--surface) 75%, transparent);
  font-family:var(--mono);font-size:.64rem;letter-spacing:.06em;color:var(--muted);
}
.demo{
  min-width:0;
  padding:clamp(16px, 2.8vw, 32px);
  border:1px solid var(--border);
  border-radius:calc(var(--radius) + 8px);
  background:var(--surface);
  box-shadow:var(--shadow);
  display:grid;
  align-content:center;
  gap:var(--space);
}
.recipe-note{
  margin:0;
  padding-top:12px;
  border-top:1px solid var(--border);
  display:grid;gap:3px;
  max-width:76ch;
  color:var(--muted);
  font-size:.74rem;
  line-height:1.55;
}
.recipe-note h2{
  margin:0 0 2px;
  font-size:.7rem;letter-spacing:.12em;text-transform:uppercase;
  font-family:var(--mono);font-weight:600;color:var(--text);
}
.recipe-note p{margin:0}
.recipe-note strong{color:var(--text);font-weight:600}
.sr-only{
  position:absolute !important;width:1px;height:1px;padding:0;margin:-1px;
  overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;border:0;
}
.btn{
  appearance:none;
  display:inline-flex;align-items:center;justify-content:center;gap:7px;
  min-height:40px;padding:0 14px;
  border:1px solid var(--border);border-radius:calc(var(--radius) * .72);
  background:var(--surface);color:var(--text);
  font-size:.86rem;font-weight:550;line-height:1.1;
  transition:background-color .16s ease,border-color .16s ease,transform .12s ease,box-shadow .16s ease;
  white-space:nowrap;
}
.btn:hover{background:color-mix(in srgb, var(--accent) 8%, var(--surface));border-color:color-mix(in srgb, var(--accent) 32%, var(--border))}
.btn:active{transform:translateY(1px)}
.btn--solid{background:var(--accent);border-color:transparent;color:#fff}
.btn--solid:hover{background:color-mix(in srgb, var(--accent) 86%, #000);border-color:transparent}
.btn--quiet{background:transparent}
.btn--sm{min-height:34px;padding:0 10px;font-size:.8rem}
.btn[aria-pressed="true"]{background:color-mix(in srgb, var(--accent) 14%, var(--surface));border-color:var(--accent);color:var(--accent)}
.btn:disabled{opacity:.48;cursor:not-allowed;transform:none}
.icon{width:18px;height:18px;flex:none;display:block}
.icon--sm{width:15px;height:15px}
.row{display:flex;align-items:center;gap:calc(var(--space) * 1.5);flex-wrap:wrap;min-width:0}
.stack{display:grid;gap:calc(var(--space) * 1.5);min-width:0}
.field{display:grid;gap:6px;min-width:0}
.label{font-size:.82rem;font-weight:600;line-height:1.35}
.hint{margin:0;color:var(--muted);font-size:.74rem;line-height:1.45}
.input,.select,.textarea{
  width:100%;min-width:0;
  min-height:42px;
  padding:9px 12px;
  border:1px solid var(--border);
  border-radius:calc(var(--radius) * .62);
  background:color-mix(in srgb, var(--surface) 92%, var(--canvas));
  color:var(--text);
  font-size:.9rem;
  line-height:1.35;
}
.textarea{min-height:94px;resize:vertical}
.input::placeholder,.textarea::placeholder{color:color-mix(in srgb, var(--muted) 80%, transparent)}
.input:hover,.select:hover,.textarea:hover{border-color:color-mix(in srgb, var(--accent) 28%, var(--border))}
.status{
  display:inline-flex;align-items:center;gap:6px;
  margin:0;color:var(--muted);font-size:.78rem;line-height:1.4;
}
.status::before{content:"";width:6px;height:6px;border-radius:999px;background:var(--accent);flex:none}
.status--plain::before{display:none}
.chip{
  display:inline-flex;align-items:center;gap:6px;
  min-height:30px;padding:3px 9px;
  border:1px solid var(--border);border-radius:999px;
  background:var(--surface);font-size:.75rem;color:var(--text);
}
.mono{font-family:var(--mono)}
.menu-item{
  display:flex;align-items:center;gap:7px;width:100%;padding:7px 8px;border:0;border-radius:6px;
  background:transparent;color:var(--text);font-size:.78rem;text-align:left;
}
.menu-item:hover,.menu-item:focus-visible{background:color-mix(in srgb,var(--accent) 9%,var(--surface));outline:none}
.menu-item .icon{color:var(--muted)}
.menu-item[data-danger="true"]{color:#9c3d2e}
.menu-sep{height:1px;background:var(--border);margin:3px 2px;padding:0}
.crumb-sep{color:color-mix(in srgb,var(--muted) 65%,transparent);font-size:.7rem;padding:0 2px;user-select:none}
.dialog-trigger-row{display:grid;gap:10px;justify-items:start;max-width:560px}
.drawer{border:1px solid var(--border);background:var(--surface);color:var(--text);padding:0;box-shadow:0 30px 80px -30px rgba(20,26,20,.5)}
.drawer:not([open]){display:none}
.drawer::backdrop{background:rgba(28,32,28,.38)}
.drawer-close{display:grid;place-items:center;width:30px;height:30px;border:0;border-radius:7px;background:transparent;color:var(--muted)}
.drawer-close:hover{background:color-mix(in srgb,var(--accent) 8%,var(--surface));color:var(--text)}
:where(button,[href],input,select,textarea,summary,[tabindex]):focus-visible{
  outline:var(--focus);outline-offset:2px;
}
svg{max-width:100%}
.art{display:block;width:100%;height:auto}
@media (max-width: 640px){
  .stage{gap:12px}
  .stage-desc{font-size:.78rem}
  .demo{border-radius:calc(var(--radius) + 2px)}
}
@media (max-width: 380px){
  .stage{padding:12px}
  .demo{padding:14px}
  .btn{padding:0 11px}
}
[data-platform="app"] .btn{min-height:48px;padding:0 16px;font-size:.92rem}
[data-platform="app"] .btn--sm{min-height:40px;padding:0 12px;font-size:.84rem}
[data-platform="app"] .input,[data-platform="app"] .select,[data-platform="app"] .textarea{min-height:48px;font-size:16px}
[data-platform="app"] .demo{padding:clamp(16px, 4.5vw, 24px)}
@media (prefers-reduced-motion: reduce){
  *,*::before,*::after{animation-duration:.001ms !important;animation-iteration-count:1 !important;transition-duration:.001ms !important;scroll-behavior:auto !important}
}
`;

function renderDocument(component: ComponentSpec, variant: VariantSpec, context: RenderContext): string {
  const { platform, tokens } = context;
  const title = `${component.label} · ${variant.name} · ${platform === 'pc' ? 'PC' : 'APP'}`;
  const body = variant.html(context);
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<title>${escapeHtml(title)}</title>
<style>
:root{
  --canvas:${tokens.canvas};
  --surface:${tokens.surface};
  --text:${tokens.text};
  --muted:${tokens.muted};
  --accent:${tokens.accent};
  --border:${tokens.border};
  --radius:${tokens.radius}px;
  --space:${tokens.space}px;
}
${BASE_CSS}
${variant.css}
</style>
</head>
<body data-platform="${platform}">
<main class="stage" data-component="${component.id}" data-recipe="${variant.id}" data-platform="${platform}">
  <header class="stage-head">
    <div class="stage-title">
      <p class="kicker">${escapeHtml(component.label)} / ${escapeHtml(variant.name)}</p>
      <h1>${escapeHtml(component.label)} <span>${escapeHtml(variant.name)}</span></h1>
      <p class="stage-desc">${escapeHtml(variant.description)}</p>
    </div>
    <div class="stage-meta" aria-label="示例与平台信息">
      <span class="meta-chip">${platform === 'pc' ? 'PC · 鼠标键盘' : 'APP · 触控优先'}</span>
      <span class="meta-chip">可操作示例</span>
    </div>
  </header>
  <section class="demo" data-recipe-body aria-label="${escapeHtml(component.label)}：${escapeHtml(variant.name)}示例">
${body}
  </section>
  <p class="sr-only" data-live role="status" aria-live="polite"></p>
  <footer class="recipe-note" id="recipe-notes">
    <h2>示例说明</h2>
    <p><strong>结构</strong> ${escapeHtml(variant.structure)}</p>
    <p><strong>适用</strong> ${escapeHtml(variant.useWhen)}</p>
    <p>本页为离线可操作示例，不读取账户、网络或存储；展示文案均为抽象示例。</p>
  </footer>
</main>
<script>
(() => {
  'use strict';
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
  const announce = (message) => {
    const live = $('[data-live]');
    if (!live) return;
    live.textContent = '';
    live.textContent = message;
  };
${variant.js}
})();
</script>
</body>
</html>`;
}

export function renderComponentRecipe(
  componentId: string,
  recipeId: string,
  platform: RecipePlatform,
  tokens?: TokenInput,
): string {
  if (typeof componentId !== 'string' || !componentId) throw new Error(`Unknown component: ${String(componentId)}`);
  const component = COMPONENTS[componentId];
  if (!component) throw new Error(`Unknown component: ${componentId}`);
  if (typeof recipeId !== 'string' || !recipeId) throw new Error(`Unknown recipe: ${String(recipeId)}`);
  const variant = component.variants.find((entry) => entry.id === recipeId);
  if (!variant) throw new Error(`Unknown recipe: ${componentId}/${recipeId}`);
  if (platform !== 'pc' && platform !== 'app') {
    throw new Error(`Unknown platform: ${String(platform)}；仅支持 pc 或 app`);
  }
  const safeTokens = validateTokens(tokens);
  return renderDocument(component, variant, { platform, tokens: safeTokens });
}

/* ------------------------------------------------------------------ *
 * button
 * ------------------------------------------------------------------ */
defineComponent({
  id: 'button',
  label: '按钮',
  variants: [
    {
      id: 'primary',
      name: '文字操作',
      description: '只用文字层级组织主次操作，以真实点击计数和撤销反馈收束动作。',
      structure: '横向文字按钮组 + 独立状态行；主操作实心，次操作描边，不使用图标。',
      useWhen: '表单末尾、需要一眼看清主次动作且空间紧凑的 PC 场景。',
      css: `
.btn-text-demo{display:grid;gap:14px;justify-items:start;max-width:560px}
.btn-text-demo .btn-solid-wide{min-width:128px}
.btn-text-demo .btn-row{border-bottom:1px dashed var(--border);padding-bottom:14px;width:100%}
.btn-text-demo .action-count{font-family:var(--mono);color:var(--accent);font-weight:600}
`,
      html: () => `<div class="btn-text-demo">
  <p class="hint">主操作保存当前草稿，次操作撤回示例状态；确认后按 Enter 或空格即可触发。</p>
  <div class="row btn-row">
    <button type="button" class="btn btn--solid btn-solid-wide" data-btn-save>保存草稿</button>
    <button type="button" class="btn" data-btn-undo>撤回变更</button>
  </div>
  <p class="status" data-btn-status role="status">尚未保存，示例草稿保持原样。</p>
  <p class="hint">已触发保存 <span class="action-count" data-btn-count>0</span> 次 · 本页不写入任何存储。</p>
</div>`,
      js: `
const status = $('[data-btn-status]');
const count = $('[data-btn-count]');
let saves = 0;
$('[data-btn-save]').addEventListener('click', () => {
  saves += 1;
  count.textContent = String(saves);
  status.textContent = '已保存示例草稿 · 第 ' + saves + ' 次（仅当前页面状态）';
  announce(status.textContent);
});
$('[data-btn-undo]').addEventListener('click', () => {
  saves = 0;
  count.textContent = '0';
  status.textContent = '已撤回示例状态；没有写入任何持久数据。';
  announce(status.textContent);
});
`,
    },
    {
      id: 'secondary',
      name: '图标文字',
      description: '把图标、动作标题和结果尾标排成三行动作清单，收藏与收录可独立切换。',
      structure: '纵向图标文字行 + 尾部状态 + 可展开详情区；行本身是按钮，细节由相邻面板承载。',
      useWhen: '资源详情页、需要可扫读的动作清单并兼顾触控命中面积的 PC/APP 场景。',
      css: `
.icon-action-list{display:grid;gap:8px;max-width:560px}
.icon-action{
  display:grid;grid-template-columns:auto 1fr auto;align-items:center;gap:12px;
  width:100%;min-height:58px;padding:9px 12px;text-align:left;
  border:1px solid var(--border);border-radius:calc(var(--radius) * .8);
  background:var(--surface);color:var(--text);
  transition:border-color .15s ease,background .15s ease;
}
.icon-action:hover{border-color:color-mix(in srgb,var(--accent) 36%,var(--border));background:color-mix(in srgb,var(--accent) 4%,var(--surface))}
.icon-action .action-glyph{
  display:grid;place-items:center;width:34px;height:34px;flex:none;
  border-radius:10px;background:color-mix(in srgb,var(--accent) 10%,var(--surface));color:var(--accent);
}
.icon-action .action-copy{display:grid;gap:1px;min-width:0}
.icon-action strong{font-size:.87rem;font-weight:620;line-height:1.3}
.icon-action small{color:var(--muted);font-size:.72rem;line-height:1.35}
.icon-action .action-tail{
  font-family:var(--mono);font-size:.66rem;color:var(--muted);
  border:1px solid var(--border);border-radius:999px;padding:3px 7px;white-space:nowrap;
}
.icon-action[aria-pressed="true"] .action-tail{color:var(--accent);border-color:color-mix(in srgb,var(--accent) 40%,var(--border))}
.icon-detail{
  margin-top:2px;padding:12px 14px;border-left:2px solid var(--accent);
  background:color-mix(in srgb,var(--accent) 5%,var(--surface));
  border-radius:0 10px 10px 0;font-size:.78rem;color:var(--muted);
}
@media (max-width: 420px){.icon-action{grid-template-columns:auto 1fr;min-height:64px}.icon-action .action-tail{grid-column:2;justify-self:start}}
`,
      html: () => `<div class="stack">
  <div class="icon-action-list" aria-label="资源操作示例">
    <button type="button" class="icon-action" data-btn-fav aria-pressed="false" aria-describedby="icon-action-hint">
      <span class="action-glyph" aria-hidden="true">${icon('star')}</span>
      <span class="action-copy"><strong>收藏此示例</strong><small>标记后再次点击取消</small></span>
      <span class="action-tail" data-fav-tail>未收藏</span>
    </button>
    <button type="button" class="icon-action" data-btn-list aria-pressed="false">
      <span class="action-glyph" aria-hidden="true">${icon('plus')}</span>
      <span class="action-copy"><strong>加入示例清单</strong><small>清单只存在于当前页面</small></span>
      <span class="action-tail" data-list-tail>未加入</span>
    </button>
    <button type="button" class="icon-action" data-btn-detail aria-expanded="false" aria-controls="icon-detail-panel">
      <span class="action-glyph" aria-hidden="true">${icon('info')}</span>
      <span class="action-copy"><strong>查看动作详情</strong><small>展开下方说明，不跳转页面</small></span>
      <span class="action-tail" data-detail-tail>展开</span>
    </button>
  </div>
  <div class="icon-detail" id="icon-detail-panel" data-icon-detail hidden>这是示例动作的补充说明：三个动作各自维护独立状态，键盘与触控都能切换。</div>
  <p class="status" data-icon-status role="status">选择任意动作查看反馈。</p>
  <p class="hint" id="icon-action-hint">所有动作都不写入存储，也不会离开本页。</p>
</div>`,
      js: `
const status = $('[data-icon-status]');
const fav = $('[data-btn-fav]');
const list = $('[data-btn-list]');
const detail = $('[data-btn-detail]');
const detailPanel = $('[data-icon-detail]');
fav.addEventListener('click', () => {
  const on = fav.getAttribute('aria-pressed') !== 'true';
  fav.setAttribute('aria-pressed', String(on));
  $('[data-fav-tail]').textContent = on ? '已收藏' : '未收藏';
  status.textContent = on ? '已收藏此示例。' : '已取消收藏。';
  announce(status.textContent);
});
list.addEventListener('click', () => {
  const on = list.getAttribute('aria-pressed') !== 'true';
  list.setAttribute('aria-pressed', String(on));
  $('[data-list-tail]').textContent = on ? '已加入' : '未加入';
  status.textContent = on ? '示例已加入当前页面清单。' : '示例已从当前页面清单移除。';
  announce(status.textContent);
});
detail.addEventListener('click', () => {
  const open = detail.getAttribute('aria-expanded') !== 'true';
  detail.setAttribute('aria-expanded', String(open));
  detailPanel.hidden = !open;
  $('[data-detail-tail]').textContent = open ? '收起' : '展开';
  status.textContent = open ? '动作详情已展开。' : '动作详情已收起。';
  announce(status.textContent);
});
`,
    },
    {
      id: 'expressive',
      name: '分段动作',
      description: '三个密度动作组成分段控制，切换后立即改写下方示例列表的行距与信息密度。',
      structure: '分段按钮轨道 + 密度预览列表；aria-pressed 表达选中动作，预览区承载结果。',
      useWhen: '视图密度、列表排布等即时切换操作，适合窄屏横向拨动与 PC 快速点击。',
      css: `
.density-shell{display:grid;gap:14px;max-width:620px}
.segmented{
  display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:3px;
  padding:3px;border:1px solid var(--border);border-radius:999px;
  background:color-mix(in srgb,var(--canvas) 62%,var(--surface));
}
.segmented button{
  appearance:none;border:0;border-radius:999px;min-height:38px;padding:0 10px;
  background:transparent;color:var(--muted);font-size:.8rem;font-weight:600;
}
.segmented button[aria-pressed="true"]{background:var(--surface);color:var(--text);box-shadow:0 4px 14px -8px rgba(20,30,22,.45)}
.segmented button:hover{color:var(--text)}
.density-preview{
  border:1px solid var(--border);border-radius:calc(var(--radius) * .8);
  overflow:hidden;background:color-mix(in srgb,var(--canvas) 30%,var(--surface));
}
.density-row{
  display:grid;grid-template-columns:84px 1fr auto;align-items:center;gap:10px;
  padding:12px 14px;border-bottom:1px solid color-mix(in srgb,var(--border) 65%,transparent);
  font-size:.8rem;
}
.density-row:last-child{border-bottom:0}
.density-row span:first-child{font-weight:620}
.density-row span:nth-child(2){color:var(--muted);font-size:.74rem}
.density-row .bar{width:34px;height:5px;border-radius:999px;background:color-mix(in srgb,var(--accent) 35%,var(--border))}
.density-preview[data-density="compact"] .density-row{padding-block:7px;font-size:.74rem}
.density-preview[data-density="compact"] .density-row span:nth-child(2){display:none}
.density-preview[data-density="comfortable"] .density-row{padding-block:12px}
.density-preview[data-density="spacious"] .density-row{padding-block:18px}
.density-preview[data-density="spacious"] .density-row .bar{height:8px}
@media (max-width: 380px){.density-row{grid-template-columns:72px 1fr}.density-row .bar{display:none}}
`,
      html: () => `<div class="density-shell">
  <div>
    <p class="label" id="density-label">示例列表密度</p>
    <p class="hint" style="margin:2px 0 8px">选择一个分段动作，结果预览会立即变化。</p>
    <div class="segmented" role="group" aria-labelledby="density-label">
      <button type="button" data-segment="compact" aria-pressed="false">紧凑</button>
      <button type="button" data-segment="comfortable" aria-pressed="true">舒适</button>
      <button type="button" data-segment="spacious" aria-pressed="false">宽松</button>
    </div>
  </div>
  <div class="density-preview" data-density-preview data-density="comfortable" aria-label="密度结果预览">
    <div class="density-row"><span>示例条目一</span><span>说明文字保持可读</span><span class="bar" aria-hidden="true"></span></div>
    <div class="density-row"><span>示例条目二</span><span>行距随分段动作变化</span><span class="bar" aria-hidden="true"></span></div>
    <div class="density-row"><span>示例条目三</span><span>不修改任何持久设置</span><span class="bar" aria-hidden="true"></span></div>
  </div>
  <p class="status" data-seg-status role="status">当前密度：舒适。</p>
</div>`,
      js: `
const status = $('[data-seg-status]');
const preview = $('[data-density-preview]');
const labels = { compact: '紧凑', comfortable: '舒适', spacious: '宽松' };
$$('[data-segment]').forEach((button) => {
  button.addEventListener('click', () => {
    const value = button.getAttribute('data-segment');
    $$('[data-segment]').forEach((entry) => entry.setAttribute('aria-pressed', String(entry === button)));
    preview.setAttribute('data-density', value);
    status.textContent = '当前密度：' + labels[value] + '。预览已即时更新。';
    announce(status.textContent);
  });
});
`,
    },
  ],
});

/* ------------------------------------------------------------------ *
 * input
 * ------------------------------------------------------------------ */
defineComponent({
  id: 'input',
  label: '输入框',
  variants: [
    {
      id: 'primary',
      name: '单行字段',
      description: '带前缀标识的单行输入与提交按钮并排，提交后只在页内确认。',
      structure: '标签 + 前缀输入容器 + 提交按钮 + 状态行；表单阻止真实网络提交。',
      useWhen: '短标识、短名称等单值录入，需要直接提交并立刻看到确认的 PC 场景。',
      css: `
.input-form{display:grid;gap:12px;max-width:560px}
.input-prefix{
  display:flex;align-items:center;min-width:0;
  border:1px solid var(--border);border-radius:calc(var(--radius) * .62);
  background:color-mix(in srgb,var(--surface) 92%,var(--canvas));overflow:hidden;
}
.input-prefix:focus-within{outline:var(--focus);outline-offset:2px;border-color:transparent}
.input-prefix span{
  padding:0 10px;color:var(--muted);font-family:var(--mono);font-size:.82rem;
  align-self:stretch;display:flex;align-items:center;background:color-mix(in srgb,var(--canvas) 50%,var(--surface));
  border-right:1px solid var(--border);
}
.input-prefix .input{border:0;background:transparent;border-radius:0;min-height:44px}
.input-prefix .input:focus-visible{outline:none}
.input-form .submit-line{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
`,
      html: () => `<form class="input-form" data-input-form novalidate>
  <div class="field">
    <label class="label" for="input-primary">示例标识</label>
    <div class="input-prefix">
      <span aria-hidden="true">@</span>
      <input class="input" id="input-primary" name="sample-id" data-input-primary type="text" autocomplete="off" spellcheck="false" placeholder="输入示例标识" aria-describedby="input-primary-hint">
    </div>
    <p class="hint" id="input-primary-hint">仅接受当前页面内的演示值，提交不会发出网络请求。</p>
  </div>
  <div class="submit-line">
    <button class="btn btn--solid" type="submit">提交示例</button>
    <p class="status" data-input-status role="status">尚未提交。</p>
  </div>
</form>`,
      js: `
const form = $('[data-input-form]');
const input = $('[data-input-primary]');
const status = $('[data-input-status]');
form.addEventListener('submit', (event) => {
  event.preventDefault();
  const value = input.value.trim();
  if (!value) {
    status.textContent = '请先填写示例标识。';
    input.setAttribute('aria-invalid', 'true');
    input.focus();
    return;
  }
  input.removeAttribute('aria-invalid');
  status.textContent = '已接收示例值：' + value + '（仅当前页面，未发送）。';
  announce(status.textContent);
});
input.addEventListener('input', () => {
  if (input.getAttribute('aria-invalid') === 'true' && input.value.trim()) {
    input.removeAttribute('aria-invalid');
    status.textContent = '输入已更新，等待提交。';
  }
});
`,
    },
    {
      id: 'secondary',
      name: '计数输入',
      description: '输入框右侧实时统计字符数，并以细进度条提示剩余额度，支持一键清空。',
      structure: '计数头 + 输入与清空按钮组合 + 额度进度条；计数提示通过 aria-live 更新。',
      useWhen: '昵称、标题等有长度限制的字段，PC 与 APP 都需要清楚剩余空间。',
      css: `
.counter-shell{display:grid;gap:10px;max-width:520px}
.counter-head{display:flex;justify-content:space-between;align-items:end;gap:12px}
.counter-head output{font-family:var(--mono);font-size:.72rem;color:var(--muted)}
.counter-box{
  display:flex;align-items:center;gap:4px;min-width:0;
  border:1px solid var(--border);border-radius:calc(var(--radius) * .62);
  background:color-mix(in srgb,var(--surface) 92%,var(--canvas));padding-right:4px;
}
.counter-box:focus-within{outline:var(--focus);outline-offset:2px;border-color:transparent}
.counter-box .input{border:0;background:transparent;min-height:44px}
.counter-box .input:focus-visible{outline:none}
.counter-clear{
  display:grid;place-items:center;width:32px;height:32px;flex:none;
  border:0;border-radius:8px;background:transparent;color:var(--muted);
}
.counter-clear:hover{background:color-mix(in srgb,var(--accent) 9%,var(--surface));color:var(--text)}
.counter-meter{height:4px;border-radius:999px;background:color-mix(in srgb,var(--border) 75%,transparent);overflow:hidden}
.counter-meter span{display:block;height:100%;width:0;background:var(--accent);border-radius:inherit;transition:width .15s ease}
.counter-meter[data-full="true"] span{background:#a45a32}
`,
      html: () => `<div class="counter-shell">
  <div class="counter-head">
    <label class="label" for="input-counter">示例名称</label>
    <output for="input-counter" data-counter-output aria-live="polite">0 / 24</output>
  </div>
  <div class="counter-box">
    <input class="input" id="input-counter" data-counter-input type="text" maxlength="24" autocomplete="off" placeholder="输入最多 24 个字符" aria-describedby="counter-hint">
    <button class="counter-clear" type="button" data-counter-clear aria-label="清空示例名称">${icon('close', 'icon icon--sm')}</button>
  </div>
  <div class="counter-meter" data-counter-meter aria-hidden="true"><span></span></div>
  <p class="hint" id="counter-hint">计数在输入时更新；清空按钮只在有内容时可操作。</p>
</div>`,
      js: `
const input = $('[data-counter-input]');
const output = $('[data-counter-output]');
const meter = $('[data-counter-meter]');
const clear = $('[data-counter-clear]');
const max = 24;
const update = () => {
  const length = input.value.length;
  output.textContent = length + ' / ' + max;
  meter.querySelector('span').style.width = Math.min(100, (length / max) * 100) + '%';
  meter.setAttribute('data-full', String(length >= max));
  clear.disabled = length === 0;
};
clear.disabled = true;
input.addEventListener('input', update);
clear.addEventListener('click', () => {
  input.value = '';
  update();
  input.focus();
  announce('示例名称已清空。');
});
update();
`,
    },
    {
      id: 'expressive',
      name: '浮动标签',
      description: '标签在空输入时压在字段内，聚焦或填写后上浮，提交后保留可读结果。',
      structure: '字段组 + 浮层标签输入 + 内联确认；使用 placeholder-shown 驱动标签位置。',
      useWhen: '希望减少视觉标签占用、同时让 PC 与触控用户都看清字段状态的表单。',
      css: `
.float-form{display:grid;gap:14px;max-width:520px}
.float-set{border:1px solid var(--border);border-radius:calc(var(--radius) * .9);padding:18px 16px 16px;margin:0;min-width:0}
.float-set legend{padding:0 6px;font-size:.78rem;font-weight:650;color:var(--muted)}
.float-field{position:relative;display:grid;gap:6px}
.float-field .input{height:52px;padding:18px 12px 6px}
.float-field label{
  position:absolute;left:12px;top:15px;padding:0 2px;
  color:var(--muted);font-size:.85rem;pointer-events:none;
  background:var(--surface);transition:transform .14s ease,font-size .14s ease,color .14s ease;
  transform-origin:left top;
}
.float-field .input:focus + label,
.float-field .input:not(:placeholder-shown) + label{
  transform:translateY(-23px) scale(.78);color:var(--accent);font-weight:600;
}
.float-field .input:not(:placeholder-shown){border-color:color-mix(in srgb,var(--accent) 32%,var(--border))}
.float-submit{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
`,
      html: () => `<form class="float-form" data-float-form novalidate>
  <fieldset class="float-set">
    <legend>添加示例成员</legend>
    <div class="stack">
      <div class="float-field">
        <input class="input" id="input-float" data-float-input type="text" placeholder=" " autocomplete="off" aria-describedby="float-hint">
        <label for="input-float">显示名称</label>
      </div>
      <p class="hint" id="float-hint">标签会在输入或聚焦后上浮；提交不会发送到服务器。</p>
      <div class="float-submit">
        <button class="btn btn--solid" type="submit">确认添加</button>
        <p class="status" data-float-status role="status">等待填写。</p>
      </div>
    </div>
  </fieldset>
</form>`,
      js: `
const form = $('[data-float-form]');
const input = $('[data-float-input]');
const status = $('[data-float-status]');
form.addEventListener('submit', (event) => {
  event.preventDefault();
  const value = input.value.trim();
  if (!value) {
    status.textContent = '请填写显示名称后再添加。';
    input.focus();
    return;
  }
  status.textContent = '已添加示例成员：' + value + '（仅当前页面）。';
  announce(status.textContent);
});
input.addEventListener('input', () => {
  if (input.value.trim()) status.textContent = '内容已输入，标签已上浮。';
});
`,
    },
  ],
});

/* ------------------------------------------------------------------ *
 * choice
 * ------------------------------------------------------------------ */
defineComponent({
  id: 'choice',
  label: '选择',
  variants: [
    {
      id: 'primary',
      name: '单选卡栈',
      description: '用整行可点的单选卡承载互斥选项，右侧勾选标记与说明形成清晰比较。',
      structure: 'fieldset + 原生 radio 卡片栈 + 选择摘要；无自定义键位拦截。',
      useWhen: '两到四个互斥方式需要并列解释，PC 表单与触屏列表都能直接使用。',
      css: `
.choice-stack{border:0;padding:0;margin:0;display:grid;gap:8px;max-width:580px;min-width:0}
.choice-stack legend{padding:0;margin-bottom:8px;font-size:.86rem;font-weight:650}
.choice-option{
  display:grid;grid-template-columns:auto 1fr auto;align-items:center;gap:12px;
  padding:12px 14px;border:1px solid var(--border);border-radius:calc(var(--radius) * .7);
  background:var(--surface);cursor:pointer;min-width:0;
  transition:border-color .14s ease,background .14s ease;
}
.choice-option:hover{border-color:color-mix(in srgb,var(--accent) 34%,var(--border))}
.choice-option:has(input:checked){border-color:var(--accent);background:color-mix(in srgb,var(--accent) 6%,var(--surface))}
.choice-option input{width:18px;height:18px;accent-color:var(--accent);margin:0;flex:none}
.choice-option .choice-copy{display:grid;gap:2px;min-width:0}
.choice-option strong{font-size:.86rem;font-weight:620}
.choice-option small{font-size:.74rem;color:var(--muted);line-height:1.4}
.choice-option .choice-tick{
  display:grid;place-items:center;width:24px;height:24px;border-radius:999px;
  border:1px solid var(--border);color:transparent;background:var(--surface);
}
.choice-option:has(input:checked) .choice-tick{background:var(--accent);border-color:var(--accent);color:#fff}
@media (max-width: 420px){.choice-option{grid-template-columns:auto 1fr}.choice-option .choice-tick{display:none}}
`,
      html: () => `<fieldset class="choice-stack" data-choice-primary>
  <legend>选择一种示例处理方式</legend>
  <label class="choice-option">
    <input type="radio" name="sample-choice" value="即时预览" checked>
    <span class="choice-copy"><strong>即时预览</strong><small>选择后立即在页内呈现结果，不离开当前视图。</small></span>
    <span class="choice-tick" aria-hidden="true">${icon('check', 'icon icon--sm')}</span>
  </label>
  <label class="choice-option">
    <input type="radio" name="sample-choice" value="分步确认">
    <span class="choice-copy"><strong>分步确认</strong><small>先核对信息，再执行下一步，适合更谨慎的操作。</small></span>
    <span class="choice-tick" aria-hidden="true">${icon('check', 'icon icon--sm')}</span>
  </label>
  <label class="choice-option">
    <input type="radio" name="sample-choice" value="稍后处理">
    <span class="choice-copy"><strong>稍后处理</strong><small>保留当前选择，先浏览其他内容。</small></span>
    <span class="choice-tick" aria-hidden="true">${icon('check', 'icon icon--sm')}</span>
  </label>
</fieldset>
<p class="status" data-choice-status role="status">当前选择：即时预览。</p>`,
      js: `
const status = $('[data-choice-status]');
$$('[data-choice-primary] input[name="sample-choice"]').forEach((input) => {
  input.addEventListener('change', () => {
    if (!input.checked) return;
    status.textContent = '当前选择：' + input.value + '。';
    announce(status.textContent);
  });
});
`,
    },
    {
      id: 'secondary',
      name: '横向选项条',
      description: '三个带图形符号的方形选项并排，点击后整块高亮并更新选择摘要。',
      structure: '三列 radio 图块 + 底部摘要；radio 视觉隐藏但保留原生键盘行为，图形由内联 SVG 提供。',
      useWhen: '选项较少、需要快速扫读和横向比较的 APP 触控面板或 PC 紧凑表单。',
      css: `
.choice-tiles{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;max-width:620px}
.choice-tile{
  position:relative;display:grid;gap:8px;align-content:start;
  min-width:0;padding:13px 12px;border:1px solid var(--border);border-radius:calc(var(--radius) * .8);
  background:var(--surface);cursor:pointer;transition:border-color .14s ease,background .14s ease;
}
.choice-tile:hover{border-color:color-mix(in srgb,var(--accent) 32%,var(--border))}
.choice-tile:has(input:checked){border-color:var(--accent);background:color-mix(in srgb,var(--accent) 8%,var(--surface))}
.choice-tile:has(input:focus-visible){outline:var(--focus);outline-offset:2px}
.choice-tile input{position:absolute;opacity:0;width:1px;height:1px;pointer-events:none}
.choice-tile .choice-glyph{display:grid;place-items:center;width:34px;height:34px;border-radius:10px;background:color-mix(in srgb,var(--accent) 10%,var(--surface));color:var(--accent)}
.choice-tile strong{font-size:.82rem;line-height:1.3;font-weight:620}
.choice-tile small{font-size:.7rem;color:var(--muted);line-height:1.35}
.choice-tile .tile-state{font-family:var(--mono);font-size:.62rem;color:var(--muted)}
.choice-tile:has(input:checked) .tile-state{color:var(--accent)}
@media (max-width: 360px){.choice-tiles{grid-template-columns:1fr}.choice-tile{grid-template-columns:auto 1fr;align-items:center}.choice-tile small{grid-column:2}}
`,
      html: () => `<div class="stack">
  <fieldset style="border:0;padding:0;margin:0" data-choice-secondary>
    <legend style="padding:0;margin-bottom:8px;font-size:.86rem;font-weight:650">结果的呈现方式</legend>
    <div class="choice-tiles">
      <label class="choice-tile">
        <input type="radio" name="tile-choice" value="网格视图" checked>
        <span class="choice-glyph" aria-hidden="true">${icon('grid')}</span>
        <strong>网格视图</strong><small>并列比较多个结果</small><span class="tile-state">已选择</span>
      </label>
      <label class="choice-tile">
        <input type="radio" name="tile-choice" value="列表视图">
        <span class="choice-glyph" aria-hidden="true">${icon('list')}</span>
        <strong>列表视图</strong><small>逐行阅读信息详情</small><span class="tile-state">可选择</span>
      </label>
      <label class="choice-tile">
        <input type="radio" name="tile-choice" value="参数视图">
        <span class="choice-glyph" aria-hidden="true">${icon('sliders')}</span>
        <strong>参数视图</strong><small>聚焦可调参数与范围</small><span class="tile-state">可选择</span>
      </label>
    </div>
  </fieldset>
  <p class="status" data-choice-tile-status role="status">当前呈现：网格视图。</p>
</div>`,
      js: `
const status = $('[data-choice-tile-status]');
$$('[data-choice-secondary] input[name="tile-choice"]').forEach((input) => {
  input.addEventListener('change', () => {
    if (!input.checked) return;
    status.textContent = '当前呈现：' + input.value + '，页面内容将按该视图说明组织。';
    announce(status.textContent);
  });
});
`,
    },
    {
      id: 'expressive',
      name: '带图选择清单',
      description: '缩略图、标题和右侧单选点构成纵向清单，选择后下方展开对应说明。',
      structure: '缩略图清单 + 右侧原生 radio + 随选择更新的详情带；滚动阅读优先。',
      useWhen: '选项需要图形辅助识别、且移动端希望保持整行大面积可点的场景。',
      css: `
.choice-media{display:grid;gap:8px;max-width:600px}
.choice-media-row{
  display:grid;grid-template-columns:46px 1fr auto;align-items:center;gap:11px;
  padding:10px 12px;border:1px solid var(--border);border-radius:calc(var(--radius) * .75);
  background:var(--surface);cursor:pointer;min-width:0;
}
.choice-media-row:hover{border-color:color-mix(in srgb,var(--accent) 30%,var(--border))}
.choice-media-row:has(input:checked){border-color:var(--accent);background:color-mix(in srgb,var(--accent) 5%,var(--surface))}
.choice-media-row input{width:18px;height:18px;accent-color:var(--accent);margin:0}
.choice-thumb{
  display:grid;place-items:center;width:46px;height:42px;border-radius:10px;
  background:color-mix(in srgb,var(--accent) 9%,var(--surface));color:var(--accent);
}
.choice-thumb svg{width:26px;height:26px}
.choice-media-copy{display:grid;gap:1px;min-width:0}
.choice-media-copy strong{font-size:.84rem;font-weight:620}
.choice-media-copy small{font-size:.72rem;color:var(--muted);line-height:1.35}
.choice-detail{
  padding:12px 14px;border-radius:calc(var(--radius) * .7);
  background:color-mix(in srgb,var(--accent) 7%,var(--surface));
  border:1px solid color-mix(in srgb,var(--accent) 20%,var(--border));
  font-size:.78rem;color:var(--muted);
}
.choice-detail strong{color:var(--text)}
`,
      html: () => `<div class="choice-media" data-choice-media>
  <fieldset style="border:0;padding:0;margin:0">
    <legend style="padding:0;margin-bottom:8px;font-size:.86rem;font-weight:650">选择示例资料形态</legend>
    <label class="choice-media-row">
      <span class="choice-thumb" aria-hidden="true">${icon('file')}</span>
      <span class="choice-media-copy"><strong>结构化条目</strong><small>字段清晰，适合逐项核对</small></span>
      <input type="radio" name="media-choice" value="结构化条目" data-media-choice checked aria-describedby="media-detail">
    </label>
    <label class="choice-media-row">
      <span class="choice-thumb" aria-hidden="true">${icon('folder')}</span>
      <span class="choice-media-copy"><strong>资料合集</strong><small>把多个示例组织到同一组</small></span>
      <input type="radio" name="media-choice" value="资料合集" data-media-choice>
    </label>
    <label class="choice-media-row">
      <span class="choice-thumb" aria-hidden="true">${icon('code')}</span>
      <span class="choice-media-copy"><strong>参数草案</strong><small>保留可调整的键值表达</small></span>
      <input type="radio" name="media-choice" value="参数草案" data-media-choice>
    </label>
  </fieldset>
  <div class="choice-detail" id="media-detail" data-media-detail aria-live="polite"><strong>结构化条目：</strong>以字段和值逐项展示示例内容，便于比较。</div>
</div>`,
      js: `
const copy = {
  '结构化条目': '以字段和值逐项展示示例内容，便于比较。',
  '资料合集': '把多个示例资料放在同一视觉组中，仍然只选中一种形态。',
  '参数草案': '用可读的键值对呈现可调整参数，不写入任何配置。'
};
const detail = $('[data-media-detail]');
$$('[data-media-choice]').forEach((input) => {
  input.addEventListener('change', () => {
    if (!input.checked) return;
    detail.innerHTML = '';
    const strong = document.createElement('strong');
    strong.textContent = input.value + '：';
    detail.append(strong, document.createTextNode(copy[input.value]));
    announce(input.value + ' 已选择。');
  });
});
`,
    },
  ],
});

/* ------------------------------------------------------------------ *
 * navigation
 * ------------------------------------------------------------------ */
defineComponent({
  id: 'navigation',
  label: '导航',
  variants: [
    {
      id: 'primary',
      name: '纵向侧栏',
      description: '紧凑图标加文字的纵向导航固定在左侧，右侧面板随选中项替换标题与说明。',
      structure: 'aside 导航栏 + 主视图面板两列；按钮使用 aria-current 标记当前视图。',
      useWhen: 'PC 工作台的信息分区导航，栏目数量中等且需要持续可见。',
      css: `
.nav-split{display:grid;grid-template-columns:190px minmax(0,1fr);gap:14px;min-width:0}
.nav-rail{
  border:1px solid var(--border);border-radius:calc(var(--radius) * .85);
  background:color-mix(in srgb,var(--canvas) 36%,var(--surface));padding:10px;min-width:0;
}
.nav-rail .nav-label{margin:2px 8px 8px;font-family:var(--mono);font-size:.62rem;letter-spacing:.12em;text-transform:uppercase;color:var(--muted)}
.nav-rail ul{list-style:none;margin:0;padding:0;display:grid;gap:3px}
.nav-item{
  display:flex;align-items:center;gap:9px;width:100%;min-height:38px;padding:0 9px;
  border:0;border-radius:9px;background:transparent;color:var(--muted);
  font-size:.8rem;font-weight:550;text-align:left;
}
.nav-item:hover{background:color-mix(in srgb,var(--accent) 7%,transparent);color:var(--text)}
.nav-item[aria-current="page"]{background:var(--surface);color:var(--text);box-shadow:0 5px 16px -12px rgba(20,30,22,.5)}
.nav-item[aria-current="page"] .icon{color:var(--accent)}
.nav-panel{
  min-width:0;padding:20px;border:1px solid var(--border);border-radius:calc(var(--radius) * .85);
  background:var(--surface);display:grid;align-content:start;gap:6px;
}
.nav-panel h2{margin:0;font-size:1.05rem;line-height:1.25}
.nav-panel p{margin:0;color:var(--muted);font-size:.8rem;max-width:42ch}
.nav-panel .panel-rule{height:1px;background:var(--border);margin:10px 0 6px}
@media (max-width: 620px){.nav-split{grid-template-columns:1fr}.nav-rail ul{grid-template-columns:repeat(2,minmax(0,1fr))}.nav-panel{padding:16px}}
`,
      html: () => `<div class="nav-split">
  <nav class="nav-rail" aria-label="工作区主导航">
    <p class="nav-label">示例工作区</p>
    <ul>
      <li><button type="button" class="nav-item" data-nav="overview" aria-current="page">${icon('grid')}概览</button></li>
      <li><button type="button" class="nav-item" data-nav="content">${icon('list')}内容</button></li>
      <li><button type="button" class="nav-item" data-nav="assets">${icon('folder')}资料</button></li>
      <li><button type="button" class="nav-item" data-nav="settings">${icon('sliders')}设置</button></li>
    </ul>
  </nav>
  <section class="nav-panel" aria-live="polite">
    <p class="kicker">当前视图</p>
    <h2 data-nav-title>概览</h2>
    <p data-nav-copy>集中查看示例工作区的最近变化与待处理事项。</p>
    <div class="panel-rule" aria-hidden="true"></div>
    <p class="hint">导航只切换本页视图，不触发页面跳转。</p>
  </section>
</div>`,
      js: `
const views = {
  overview: ['概览', '集中查看示例工作区的最近变化与待处理事项。'],
  content: ['内容', '在示例内容区梳理条目、状态与排序。'],
  assets: ['资料', '查看示例资料集的归档方式与类型分布。'],
  settings: ['设置', '调整示例工作区的呈现偏好，不写入持久配置。']
};
const title = $('[data-nav-title]');
const copy = $('[data-nav-copy]');
$$('[data-nav]').forEach((button) => {
  button.addEventListener('click', () => {
    $$('[data-nav]').forEach((entry) => entry.removeAttribute('aria-current'));
    button.setAttribute('aria-current', 'page');
    const view = views[button.getAttribute('data-nav')];
    title.textContent = view[0];
    copy.textContent = view[1];
    announce('已切换到' + view[0] + '视图。');
  });
});
`,
    },
    {
      id: 'secondary',
      name: '顶部导航',
      description: '品牌标记与横向栏目组成顶栏，选中项下方用短划线标示，窄屏自动换行。',
      structure: '顶栏导航 + 独立状态条；横向按钮组，无侧栏，内容摘要位于下方。',
      useWhen: '内容型页面或轻工作台，栏目不多、希望把首屏宽度全部留给内容。',
      css: `
.topnav-shell{display:grid;gap:14px;max-width:760px}
.topnav{
  display:flex;align-items:center;gap:12px;flex-wrap:wrap;
  padding:8px 10px;border:1px solid var(--border);border-radius:999px;
  background:color-mix(in srgb,var(--canvas) 30%,var(--surface));
}
.nav-brand{display:flex;align-items:center;gap:7px;padding:0 4px;color:var(--text);font-size:.8rem;font-weight:650}
.nav-mark{display:grid;place-items:center;width:28px;height:28px;border-radius:9px;background:var(--accent);color:#fff}
.nav-mark svg{width:16px;height:16px}
.topnav ul{display:flex;gap:2px;list-style:none;margin:0;padding:0;flex-wrap:wrap;min-width:0}
.topnav-link{
  position:relative;min-height:34px;padding:0 11px;border:0;border-radius:999px;
  background:transparent;color:var(--muted);font-size:.78rem;font-weight:550;
}
.topnav-link:hover{color:var(--text);background:color-mix(in srgb,var(--accent) 7%,transparent)}
.topnav-link[aria-current="page"]{color:var(--text);background:var(--surface)}
.topnav-link[aria-current="page"]::after{
  content:"";position:absolute;left:50%;bottom:4px;width:14px;height:2px;border-radius:2px;
  background:var(--accent);transform:translateX(-50%);
}
.topnav-status{
  padding:18px;border:1px dashed var(--border);border-radius:calc(var(--radius) * .8);
  display:grid;gap:3px;min-height:110px;align-content:center;
}
.topnav-status strong{font-size:1rem}
.topnav-status p{margin:0;color:var(--muted);font-size:.8rem}
@media (max-width: 520px){.topnav{border-radius:calc(var(--radius) * .8);padding:8px}.topnav ul{width:100%;justify-content:space-between}.nav-brand{width:100%}}
`,
      html: () => `<div class="topnav-shell">
  <nav class="topnav" aria-label="示例站点导航">
    <span class="nav-brand"><span class="nav-mark" aria-hidden="true">${icon('star')}</span>示例站</span>
    <ul>
      <li><button type="button" class="topnav-link" data-topnav="首页" aria-current="page">首页</button></li>
      <li><button type="button" class="topnav-link" data-topnav="专题">专题</button></li>
      <li><button type="button" class="topnav-link" data-topnav="资料">资料</button></li>
      <li><button type="button" class="topnav-link" data-topnav="关于">关于</button></li>
    </ul>
  </nav>
  <div class="topnav-status" aria-live="polite">
    <span class="kicker">当前栏目</span>
    <strong data-topnav-title>首页</strong>
    <p data-topnav-copy>示例首页把近期更新和入口放在同一视图中。</p>
  </div>
</div>`,
      js: `
const copies = {
  '首页': '示例首页把近期更新和入口放在同一视图中。',
  '专题': '专题栏目按主题聚合示例内容，不打开新的窗口。',
  '资料': '资料栏目列出可查阅的示例集合与说明。',
  '关于': '关于栏目说明这个离线组件示例的边界。'
};
const title = $('[data-topnav-title]');
const copy = $('[data-topnav-copy]');
$$('[data-topnav]').forEach((button) => {
  button.addEventListener('click', () => {
    $$('[data-topnav]').forEach((entry) => entry.removeAttribute('aria-current'));
    button.setAttribute('aria-current', 'page');
    const value = button.getAttribute('data-topnav');
    title.textContent = value;
    copy.textContent = copies[value];
    announce('当前栏目：' + value + '。');
  });
});
`,
    },
    {
      id: 'expressive',
      name: '双栏分支导航',
      description: '内容与工具两组入口并排，选中后右侧说明卡同步替换，体现分区而不增加层级。',
      structure: '双分组导航 + 右侧预览卡；两组按钮共享 aria-current，窄屏先导航后预览。',
      useWhen: '入口需要按用途分组、又不想引入多级菜单的 PC 工作区或平板视图。',
      css: `
.branch-shell{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.1fr);gap:14px;min-width:0}
.branch-nav{
  border:1px solid var(--border);border-radius:calc(var(--radius) * .85);
  padding:12px;display:grid;gap:14px;min-width:0;background:color-mix(in srgb,var(--canvas) 24%,var(--surface));
}
.branch-group h2{margin:0 0 5px;font-family:var(--mono);font-size:.62rem;letter-spacing:.1em;text-transform:uppercase;color:var(--muted);font-weight:600}
.branch-group ul{list-style:none;margin:0;padding:0;display:grid;gap:2px}
.branch-link{
  display:flex;align-items:center;gap:8px;width:100%;min-height:34px;padding:0 7px;
  border:0;border-radius:7px;background:transparent;color:var(--muted);font-size:.78rem;text-align:left;
}
.branch-link:hover{background:color-mix(in srgb,var(--accent) 7%,transparent);color:var(--text)}
.branch-link[aria-current="page"]{background:var(--surface);color:var(--text);font-weight:600}
.branch-link[aria-current="page"]::before{content:"";width:3px;height:14px;border-radius:2px;background:var(--accent)}
.branch-preview{
  min-width:0;padding:18px;border:1px solid var(--border);border-radius:calc(var(--radius) * .85);
  background:var(--surface);display:grid;gap:8px;align-content:start;
}
.branch-preview .preview-glyph{display:grid;place-items:center;width:38px;height:38px;border-radius:11px;background:color-mix(in srgb,var(--accent) 10%,var(--surface));color:var(--accent)}
.branch-preview h2{margin:0;font-size:1rem}
.branch-preview p{margin:0;color:var(--muted);font-size:.8rem;max-width:40ch}
.branch-preview .preview-meta{margin-top:6px;font-family:var(--mono);font-size:.64rem;color:var(--muted)}
@media (max-width: 620px){.branch-shell{grid-template-columns:1fr}}
`,
      html: () => `<div class="branch-shell">
  <nav class="branch-nav" aria-label="分区导航">
    <div class="branch-group">
      <h2>内容</h2>
      <ul>
        <li><button type="button" class="branch-link" data-branch="documents" data-branch-title="文档" data-branch-copy="按结构浏览示例文档，选中后只替换右侧说明。" data-branch-glyph="file" aria-current="page">${icon('file', 'icon icon--sm')}文档</button></li>
        <li><button type="button" class="branch-link" data-branch="collections" data-branch-title="合集" data-branch-copy="把同一目的的示例资料收敛成一个可浏览合集。">${icon('folder', 'icon icon--sm')}合集</button></li>
      </ul>
    </div>
    <div class="branch-group">
      <h2>工具</h2>
      <ul>
        <li><button type="button" class="branch-link" data-branch="filters" data-branch-title="筛选" data-branch-copy="用有限条件缩小示例范围，条件只保留在当前页面。">${icon('filter', 'icon icon--sm')}筛选</button></li>
        <li><button type="button" class="branch-link" data-branch="view" data-branch-title="视图" data-branch-copy="在列表与网格之间切换示例的阅读方式。">${icon('grid', 'icon icon--sm')}视图</button></li>
      </ul>
    </div>
  </nav>
  <section class="branch-preview" aria-live="polite">
    <span class="preview-glyph" data-branch-glyph aria-hidden="true">${icon('file')}</span>
    <h2 data-branch-title>文档</h2>
    <p data-branch-copy>按结构浏览示例文档，选中后只替换右侧说明。</p>
    <span class="preview-meta">双组导航 · 无页面跳转</span>
  </section>
</div>`,
      js: `
const glyphs = {
  file: ${JSON.stringify(icon('file'))},
  folder: ${JSON.stringify(icon('folder'))},
  filter: ${JSON.stringify(icon('filter'))},
  grid: ${JSON.stringify(icon('grid'))}
};
const title = $('[data-branch-title]');
const copy = $('[data-branch-copy]');
const glyph = $('[data-branch-glyph]');
$$('[data-branch]').forEach((button) => {
  button.addEventListener('click', () => {
    $$('[data-branch]').forEach((entry) => entry.removeAttribute('aria-current'));
    button.setAttribute('aria-current', 'page');
    title.textContent = button.getAttribute('data-branch-title');
    copy.textContent = button.getAttribute('data-branch-copy');
    const key = button.getAttribute('data-branch-glyph') || button.getAttribute('data-branch');
    if (glyphs[key]) glyph.innerHTML = glyphs[key];
    announce('已打开' + title.textContent + '分组说明。');
  });
});
`,
    },
  ],
});

/* ------------------------------------------------------------------ *
 * card
 * ------------------------------------------------------------------ */
defineComponent({
  id: 'card',
  label: '卡片',
  variants: [
    {
      id: 'plain',
      name: '信息卡片',
      description: '纯文字信息卡以标题、摘要和定义列表组织内容，适合快速扫描结构字段。',
      structure: 'article 标题区 + 摘要 + 两列定义列表 + 底部文字动作；没有图像或异形装饰。',
      useWhen: 'PC 列表中的常规信息摘要，内容以字段和状态为主、无需视觉辅助。',
      css: `
.card-plain{
  max-width:620px;border:1px solid var(--border);border-radius:calc(var(--radius) * .95);
  background:var(--surface);overflow:hidden;
}
.card-plain-head{padding:20px 20px 0;display:grid;gap:5px}
.card-plain-head .card-kicker{font-family:var(--mono);font-size:.62rem;letter-spacing:.1em;text-transform:uppercase;color:var(--muted)}
.card-plain h2{margin:0;font-size:1.08rem;line-height:1.28;letter-spacing:-.01em}
.card-plain .card-summary{margin:0;color:var(--muted);font-size:.8rem;line-height:1.55;max-width:52ch}
.card-meta{
  margin:14px 20px 0;padding:12px 0;border-top:1px solid var(--border);border-bottom:1px solid var(--border);
  display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;
}
.card-meta div{display:grid;gap:1px;min-width:0}
.card-meta dt{font-size:.68rem;color:var(--muted)}
.card-meta dd{margin:0;font-size:.8rem;font-weight:600;overflow-wrap:anywhere}
.card-plain-foot{padding:12px 20px 14px;display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}
.card-plain-foot .status{font-size:.72rem}
@media (max-width: 380px){.card-meta{grid-template-columns:1fr 1fr}.card-plain-foot{padding:10px 14px 12px}.card-plain-head{padding:16px 14px 0}}
`,
      html: () => `<article class="card-plain" data-card-plain aria-labelledby="card-plain-title">
  <div class="card-plain-head">
    <span class="card-kicker">示例信息卡</span>
    <h2 id="card-plain-title">内容迁移检查</h2>
    <p class="card-summary">把一组示例字段收进紧凑卡片，先读标题与摘要，再按需查看结构化元数据。</p>
  </div>
  <dl class="card-meta">
    <div><dt>状态</dt><dd>待复核</dd></div>
    <div><dt>条目</dt><dd>12 项示例</dd></div>
    <div><dt>最近更新</dt><dd>刚刚</dd></div>
  </dl>
  <div class="card-plain-foot">
    <p class="status" data-card-plain-status role="status">尚未展开补充信息。</p>
    <div class="row">
      <button type="button" class="btn btn--sm" data-card-plain-toggle aria-expanded="false" aria-controls="card-plain-extra">补充信息</button>
      <button type="button" class="btn btn--sm btn--solid" data-card-plain-open>打开示例</button>
    </div>
  </div>
  <div id="card-plain-extra" data-card-plain-extra hidden style="padding:0 20px 18px;color:var(--muted);font-size:.76rem;line-height:1.55">
    补充信息属于当前页面状态：展开不会写入存储，也不会打开新的页面。
  </div>
</article>`,
      js: `
const status = $('[data-card-plain-status]');
const toggle = $('[data-card-plain-toggle]');
const extra = $('[data-card-plain-extra]');
toggle.addEventListener('click', () => {
  const open = toggle.getAttribute('aria-expanded') !== 'true';
  toggle.setAttribute('aria-expanded', String(open));
  extra.hidden = !open;
  status.textContent = open ? '补充信息已展开。' : '补充信息已收起。';
  announce(status.textContent);
});
$('[data-card-plain-open]').addEventListener('click', () => {
  status.textContent = '已打开示例详情（仅当前页面状态）。';
  announce(status.textContent);
});
`,
    },
    {
      id: 'illustrated',
      name: '图文卡片',
      description: '原创插图占据卡片一侧，标题、分类与行动信息在另一侧形成非对称编排。',
      structure: 'figure 内联 SVG + figcaption 与文字内容双栏；图像说明可展开，窄屏上下堆叠。',
      useWhen: '需要先建立主题感受、再阅读摘要的专题卡、资料卡或 APP 内容流。',
      css: `
.card-illus{
  max-width:720px;border:1px solid var(--border);border-radius:calc(var(--radius) + 2px);
  background:var(--surface);overflow:hidden;
}
.card-illus-main{display:grid;grid-template-columns:minmax(0,1.05fr) minmax(0,1fr);min-height:250px}
.card-illus-figure{margin:0;padding:14px;background:color-mix(in srgb,var(--accent) 5%,var(--canvas));display:grid;align-content:center;gap:8px;min-width:0}
.card-illus-figure figcaption{color:var(--muted);font-size:.68rem;line-height:1.45;text-align:center}
.card-illus-body{padding:20px;display:grid;align-content:start;gap:8px;min-width:0}
.card-illus-body .chip{align-self:start;justify-self:start}
.card-illus h2{margin:0;font-size:1.1rem;line-height:1.25;letter-spacing:-.012em}
.card-illus p{margin:0;color:var(--muted);font-size:.8rem;line-height:1.55}
.card-illus .author-line{display:flex;align-items:center;gap:8px;margin-top:4px;font-size:.74rem;color:var(--muted)}
.card-illus .author-line .avatar-art{width:26px;height:26px;border-radius:9px}
.card-illus-actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:5px}
.card-illus-cap{
  max-height:0;overflow:hidden;transition:max-height .18s ease;
  padding:0 20px;color:var(--muted);font-size:.75rem;
}
.card-illus-cap[data-open="true"]{max-height:90px;padding-bottom:14px}
@media (max-width: 620px){.card-illus-main{grid-template-columns:1fr;min-height:0}.card-illus-figure{padding:10px}.card-illus-body{padding:16px}}
`,
      html: () => `<article class="card-illus" data-card-illus aria-labelledby="card-illus-title">
  <div class="card-illus-main">
    <figure class="card-illus-figure" data-card-figure>
      ${artLayeredCards()}
      <figcaption>原创内联 SVG · 层叠卡片与轨道</figcaption>
    </figure>
    <div class="card-illus-body">
      <span class="chip">资料编排</span>
      <h2 id="card-illus-title">把零散示例收进一张图</h2>
      <p>图像先给出“层叠资料”的印象，右侧再用短段落说明卡片怎样组织标题、摘要和动作。</p>
      <div class="author-line">${avatarSvg(2, '示例编辑者头像')}<span>示例编辑者 · 6 分钟阅读</span></div>
      <div class="card-illus-actions">
        <button type="button" class="btn btn--sm btn--solid" data-illus-read>阅读摘要</button>
        <button type="button" class="btn btn--sm" data-illus-caption aria-expanded="false" aria-controls="card-illus-cap">图像说明</button>
      </div>
      <p class="status" data-illus-status role="status">等待操作。</p>
    </div>
  </div>
  <div class="card-illus-cap" id="card-illus-cap" data-illus-cap data-open="false">插图使用内联几何形体与当前 tokens 的半透明色，不加载网络图片；展开说明不会遮挡标题与正文。</div>
</article>`,
      js: `
const status = $('[data-illus-status]');
const capButton = $('[data-illus-caption]');
const cap = $('[data-illus-cap]');
capButton.addEventListener('click', () => {
  const open = cap.getAttribute('data-open') !== 'true';
  cap.setAttribute('data-open', String(open));
  capButton.setAttribute('aria-expanded', String(open));
  status.textContent = open ? '图像说明已展开。' : '图像说明已收起。';
  announce(status.textContent);
});
$('[data-illus-read]').addEventListener('click', () => {
  status.textContent = '摘要已标记为阅读（仅当前页面）。';
  announce(status.textContent);
});
`,
    },
    {
      id: 'ticket',
      name: '票券卡片',
      description: '左右真实半圆缺口与右上切角构成票券轮廓，正文、撕线和条码存根都完整保留。',
      structure: 'mask 半圆缺口 + clip-path 切角 + 虚线撕线 + 内联条码存根；内容区留出安全内边距。',
      useWhen: '活动凭证、权益卡或需要强轮廓识别的分享卡；内容必须始终可读完整。',
      css: `
.ticket{
  --notch:15px;
  position:relative;isolation:isolate;max-width:690px;min-width:0;
  padding:26px 30px 22px;
  background:
    linear-gradient(135deg, color-mix(in srgb,var(--accent) 9%,var(--surface)), var(--surface) 56%),
    var(--surface);
  -webkit-mask-image:
    radial-gradient(circle at 0 50%, transparent calc(var(--notch) - 1px), #000 var(--notch)),
    radial-gradient(circle at 100% 50%, transparent calc(var(--notch) - 1px), #000 var(--notch));
  -webkit-mask-composite: source-in;
  -webkit-mask-size:100% 100%;
  -webkit-mask-repeat:no-repeat;
  mask-image:
    radial-gradient(circle at 0 50%, transparent calc(var(--notch) - 1px), #000 var(--notch)),
    radial-gradient(circle at 100% 50%, transparent calc(var(--notch) - 1px), #000 var(--notch));
  mask-composite: intersect;
  mask-size:100% 100%;
  mask-repeat:no-repeat;
  clip-path: polygon(0 0, calc(100% - 22px) 0, 100% 22px, 100% 100%, 0 100%);
  filter: drop-shadow(0 0 0.5px var(--border)) drop-shadow(0 20px 26px rgba(25, 32, 26, .1));
}
.ticket::before{
  content:"";position:absolute;inset:1px;border-radius:14px;
  box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--border) 82%,transparent);
  pointer-events:none;
}
.ticket-top{display:flex;align-items:start;justify-content:space-between;gap:12px;flex-wrap:wrap}
.ticket-brand{display:grid;gap:1px}
.ticket-brand .kicker{color:var(--accent)}
.ticket-brand strong{font-size:.78rem;letter-spacing:.04em}
.ticket-code{
  font-family:var(--mono);font-size:.64rem;color:var(--muted);
  border:1px dashed var(--border);border-radius:999px;padding:4px 8px;white-space:nowrap;
}
.ticket h2{margin:16px 0 4px;font-size:1.22rem;line-height:1.25;letter-spacing:-.012em}
.ticket-lead{margin:0;color:var(--muted);font-size:.78rem;max-width:44ch;line-height:1.5}
.ticket-facts{display:flex;gap:18px;flex-wrap:wrap;margin-top:14px}
.ticket-facts div{display:grid;gap:1px}
.ticket-facts span{font-size:.64rem;color:var(--muted)}
.ticket-facts strong{font-size:.78rem;font-weight:600}
.ticket-tear{
  position:relative;margin:18px 0;height:1px;
  background-image:linear-gradient(90deg,var(--border) 55%,transparent 0);
  background-size:9px 1px;background-repeat:repeat-x;
}
.ticket-tear::before,.ticket-tear::after{
  content:"";position:absolute;top:50%;width:7px;height:7px;border-radius:50%;
  background:var(--canvas);transform:translateY(-50%);
}
.ticket-tear::before{left:-34px}.ticket-tear::after{right:-34px}
.ticket-bottom{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:14px;align-items:end}
.ticket-bottom p{margin:0;color:var(--muted);font-size:.72rem;line-height:1.45}
.ticket-bottom .row{margin-top:8px}
.ticket-stub{display:grid;gap:4px;justify-items:end;min-width:0}
.ticket-stub .barcode{width:150px;max-width:32vw;height:auto;color:var(--text)}
.ticket-stub span{font-family:var(--mono);font-size:.58rem;letter-spacing:.1em;color:var(--muted)}
.ticket-extra{padding-top:8px}
.ticket-extra p{margin:6px 0 0;font-size:.72rem;color:var(--muted);line-height:1.5;max-width:52ch}
@media (max-width: 560px){
  .ticket{padding:22px 24px 18px;--notch:13px}
  .ticket-bottom{grid-template-columns:1fr}
  .ticket-stub{justify-items:start}
  .ticket-stub .barcode{max-width:100%;width:150px}
  .ticket-tear::before{left:-28px}.ticket-tear::after{right:-28px}
}
@media (max-width: 340px){.ticket{padding:20px 20px 16px}}
`,
      html: () => `<article class="ticket" data-card-ticket aria-labelledby="ticket-title">
  <div data-ticket-content>
    <div class="ticket-top">
      <div class="ticket-brand">
        <span class="kicker">示例通行凭证</span>
        <strong>RECIPE / TICKET</strong>
      </div>
      <span class="ticket-code">NO. DEMO-032</span>
    </div>
    <h2 id="ticket-title">组件表现工作坊</h2>
    <p class="ticket-lead">票券内容与缺口轮廓分离：外层负责异形裁切，内层负责可读信息与动作。</p>
    <div class="ticket-facts">
      <div><span>示例场次</span><strong>第一场 · 10:00</strong></div>
      <div><span>示例座位</span><strong>开放区</strong></div>
      <div><span>示例状态</span><strong>可入场</strong></div>
    </div>
    <div class="ticket-tear" aria-hidden="true"></div>
    <div class="ticket-bottom">
      <div>
        <p>撕线以上的正文不会被两侧半圆缺口裁切；存根继续保留编号与条码。</p>
        <div class="row">
          <button type="button" class="btn btn--sm btn--solid" data-ticket-note aria-expanded="false" aria-controls="ticket-note">入场说明</button>
          <p class="status" data-ticket-status role="status">示例凭证就绪。</p>
        </div>
      </div>
      <div class="ticket-stub">
        ${barcodeSvg()}
        <span>SAMPLE · 000 000</span>
      </div>
    </div>
    <div class="ticket-extra" id="ticket-note" data-ticket-note hidden>
      <p>入场说明：这是一张完全离线的示例票券，不代表真实活动、座位或凭证。</p>
    </div>
  </div>
</article>`,
      js: `
const status = $('[data-ticket-status]');
const button = $('[data-ticket-note]');
const note = $('[data-ticket-note]');
button.addEventListener('click', () => {
  const open = button.getAttribute('aria-expanded') !== 'true';
  button.setAttribute('aria-expanded', String(open));
  note.hidden = !open;
  status.textContent = open ? '入场说明已展开。' : '入场说明已收起。';
  announce(status.textContent);
});
`,
    },
  ],
});

/* ------------------------------------------------------------------ *
 * table
 * ------------------------------------------------------------------ */
defineComponent({
  id: 'table',
  label: '表格',
  variants: [
    {
      id: 'primary',
      name: '排序表格',
      description: '三列表头中的按钮切换升序与降序，行序即时重排并保持 aria-sort 状态。',
      structure: '原生 table + 表头排序按钮 + 状态行；无水平滚动容器，短列在 320px 仍完整。',
      useWhen: 'PC 数据核对、需要按名称或数量快速重排少量结构化行。',
      css: `
.table-shell{display:grid;gap:10px;max-width:680px;min-width:0}
.table-sortable{width:100%;border-collapse:collapse;table-layout:fixed;font-size:.78rem}
.table-sortable caption{text-align:left;color:var(--muted);font-size:.7rem;margin-bottom:6px}
.table-sortable th,.table-sortable td{padding:9px 8px;border-bottom:1px solid var(--border);text-align:left;vertical-align:top;overflow-wrap:anywhere}
.table-sortable th{font-size:.68rem;color:var(--muted);font-weight:600;letter-spacing:.02em}
.table-sortable th:nth-child(1){width:46%}.table-sortable th:nth-child(2){width:28%}.table-sortable th:nth-child(3){width:26%}
.sort-button{
  display:inline-flex;align-items:center;gap:4px;min-height:28px;padding:0 2px;
  border:0;background:transparent;color:var(--muted);font-size:.68rem;font-weight:650;
}
.sort-button:hover{color:var(--text)}
.sort-button .icon{width:12px;height:12px;transition:transform .14s ease}
th[aria-sort="descending"] .sort-button .icon{transform:rotate(180deg)}
.table-sortable tbody tr:hover{background:color-mix(in srgb,var(--accent) 4%,var(--surface))}
.table-sortable td strong{font-weight:600}
.table-sortable td .mini-tag{font-family:var(--mono);font-size:.64rem;color:var(--muted)}
@media (max-width: 360px){.table-sortable{font-size:.72rem}.table-sortable th,.table-sortable td{padding:8px 5px}}
`,
      html: () => `<div class="table-shell">
  <table class="table-sortable" data-table-sortable>
    <caption>示例条目排序 · 点击表头按钮切换方向</caption>
    <thead>
      <tr>
        <th scope="col" aria-sort="none"><button type="button" class="sort-button" data-sort="name">条目名称 ${icon('chevronDown')}</button></th>
        <th scope="col" aria-sort="none"><button type="button" class="sort-button" data-sort="count">示例数量 ${icon('chevronDown')}</button></th>
        <th scope="col">状态</th>
      </tr>
    </thead>
    <tbody data-sort-body>
      <tr data-name="条目 A" data-count="8"><td><strong>条目 A</strong></td><td>8</td><td><span class="mini-tag">待复核</span></td></tr>
      <tr data-name="条目 B" data-count="3"><td><strong>条目 B</strong></td><td>3</td><td><span class="mini-tag">已完成</span></td></tr>
      <tr data-name="条目 C" data-count="12"><td><strong>条目 C</strong></td><td>12</td><td><span class="mini-tag">进行中</span></td></tr>
    </tbody>
  </table>
  <p class="status" data-sort-status role="status">尚未排序，按标题顺序展示。</p>
</div>`,
      js: `
const body = $('[data-sort-body]');
const status = $('[data-sort-status]');
let current = { key: null, direction: 1 };
$$('[data-sort]').forEach((button) => {
  button.addEventListener('click', () => {
    const key = button.getAttribute('data-sort');
    const direction = current.key === key ? current.direction * -1 : 1;
    current = { key, direction };
    const rows = $$('tr', body).sort((a, b) => {
      if (key === 'count') {
        return (Number(a.getAttribute('data-count')) - Number(b.getAttribute('data-count'))) * direction;
      }
      return a.getAttribute('data-name').localeCompare(b.getAttribute('data-name'), 'zh-CN') * direction;
    });
    rows.forEach((row) => body.append(row));
    $$('th[aria-sort]').forEach((th) => th.setAttribute('aria-sort', 'none'));
    button.closest('th').setAttribute('aria-sort', direction === 1 ? 'ascending' : 'descending');
    const label = key === 'name' ? '条目名称' : '示例数量';
    status.textContent = '已按' + label + (direction === 1 ? '升序' : '降序') + '排列。';
    announce(status.textContent);
  });
});
`,
    },
    {
      id: 'secondary',
      name: '选择表格',
      description: '首列复选与全选控制行选择，工具栏实时汇总并批量切换示例状态。',
      structure: '工具栏 + 原生复选表格 + 批量动作；全选支持 indeterminate，状态数量由选中集计算。',
      useWhen: '需要批量处理少量行的 PC 审核或整理任务，操作结果必须立刻可见。',
      css: `
.select-table-shell{display:grid;gap:10px;max-width:680px;min-width:0}
.table-toolbar{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
.table-toolbar .selected-count{font-family:var(--mono);font-size:.7rem;color:var(--muted)}
.select-table{width:100%;border-collapse:collapse;table-layout:fixed;font-size:.78rem}
.select-table caption{text-align:left;color:var(--muted);font-size:.7rem;margin-bottom:6px}
.select-table th,.select-table td{padding:9px 6px;border-bottom:1px solid var(--border);text-align:left;vertical-align:middle;overflow-wrap:anywhere}
.select-table th{font-size:.66rem;color:var(--muted);font-weight:600}
.select-table th:first-child,.select-table td:first-child{width:34px;text-align:center}
.select-table th:nth-child(2){width:48%}
.select-table th:last-child{width:24%}
.select-table input[type="checkbox"]{width:18px;height:18px;accent-color:var(--accent);margin:0}
.select-table tr[data-archived="true"]{color:var(--muted);text-decoration:line-through}
.table-toolbar .btn{min-height:34px}
@media (max-width: 360px){.select-table{font-size:.72rem}.select-table th,.select-table td{padding:8px 4px}}
`,
      html: () => `<div class="select-table-shell" data-select-table>
  <div class="table-toolbar">
    <p class="selected-count" data-selected-count>已选择 0 项</p>
    <button type="button" class="btn btn--sm" data-bulk-archive disabled>归档所选</button>
  </div>
  <table class="select-table">
    <caption>示例条目批量选择</caption>
    <thead>
      <tr>
        <th scope="col"><input type="checkbox" data-select-all aria-label="选择全部示例条目"></th>
        <th scope="col">条目</th>
        <th scope="col">状态</th>
      </tr>
    </thead>
    <tbody>
      <tr data-archived="false"><td><input type="checkbox" data-row-check aria-label="选择条目 A"></td><td>条目 A</td><td>待处理</td></tr>
      <tr data-archived="false"><td><input type="checkbox" data-row-check aria-label="选择条目 B"></td><td>条目 B</td><td>进行中</td></tr>
      <tr data-archived="false"><td><input type="checkbox" data-row-check aria-label="选择条目 C"></td><td>条目 C</td><td>已完成</td></tr>
    </tbody>
  </table>
  <p class="status" data-select-status role="status">勾选行后可批量归档示例条目。</p>
</div>`,
      js: `
const rows = $$('[data-row-check]');
const all = $('[data-select-all]');
const count = $('[data-selected-count]');
const bulk = $('[data-bulk-archive]');
const status = $('[data-select-status]');
const refresh = () => {
  const selected = rows.filter((input) => input.checked);
  count.textContent = '已选择 ' + selected.length + ' 项';
  all.checked = selected.length === rows.length;
  all.indeterminate = selected.length > 0 && selected.length < rows.length;
  bulk.disabled = selected.length === 0;
};
rows.forEach((input) => input.addEventListener('change', refresh));
all.addEventListener('change', () => {
  rows.forEach((input) => { input.checked = all.checked; });
  refresh();
  announce(all.checked ? '已选择全部示例条目。' : '已取消全部选择。');
});
bulk.addEventListener('click', () => {
  const selectedRows = rows.filter((input) => input.checked).map((input) => input.closest('tr'));
  selectedRows.forEach((row) => {
    row.setAttribute('data-archived', 'true');
    row.lastElementChild.textContent = '已归档';
  });
  rows.forEach((input) => { input.checked = false; });
  refresh();
  status.textContent = '已归档 ' + selectedRows.length + ' 个示例条目（仅当前页面）。';
  announce(status.textContent);
});
refresh();
`,
    },
    {
      id: 'expressive',
      name: '堆叠数据表',
      description: '筛选条件改变行集合，窄屏下同一张表重排为带字段标签的纵向数据块。',
      structure: '筛选工具栏 + 响应式原生 table；保留 table/row/cell 角色，窄屏隐藏表头并用 data-label 重排。',
      useWhen: 'APP 窄屏需要读表格，又不想让用户横向拖动或丢失表头语义的场景。',
      css: `
.stack-table-shell{display:grid;gap:10px;max-width:700px;min-width:0}
.stack-filter{display:flex;align-items:end;justify-content:space-between;gap:10px;flex-wrap:wrap}
.stack-filter .field{gap:3px}
.stack-filter select{min-height:36px;padding:5px 9px;font-size:.78rem}
.stack-filter .status{font-size:.7rem}
.stack-table{width:100%;border-collapse:collapse;table-layout:fixed;font-size:.78rem}
.stack-table caption{text-align:left;color:var(--muted);font-size:.7rem;margin-bottom:4px}
.stack-table th,.stack-table td{padding:9px 7px;border-bottom:1px solid var(--border);text-align:left;vertical-align:middle;overflow-wrap:anywhere}
.stack-table th{font-size:.66rem;color:var(--muted);font-weight:600}
.stack-table th:nth-child(1){width:42%}.stack-table th:nth-child(2){width:28%}.stack-table th:nth-child(3){width:30%}
.stack-table .meter{width:100%;max-width:100px;height:5px;border-radius:999px;background:color-mix(in srgb,var(--border) 70%,transparent);overflow:hidden}
.stack-table .meter span{display:block;height:100%;background:var(--accent);border-radius:inherit}
.stack-table tr[hidden]{display:none}
@media (max-width: 560px){
  .stack-table thead{display:none}
  .stack-table,.stack-table tbody,.stack-table tr,.stack-table td{display:block;width:100%}
  .stack-table tr{position:relative;border:1px solid var(--border);border-radius:10px;margin-bottom:8px;padding:4px 10px;background:var(--surface)}
  .stack-table td{border:0;padding:4px 0;display:grid;grid-template-columns:64px minmax(0,1fr);gap:8px;font-size:.76rem}
  .stack-table td::before{content:attr(data-label);color:var(--muted);font-size:.64rem}
  .stack-table td .meter{max-width:none}
}
`,
      html: () => `<div class="stack-table-shell" data-stack-table>
  <div class="stack-filter">
    <div class="field">
      <label class="label" for="stack-filter">筛选示例状态</label>
      <select class="select" id="stack-filter" data-stack-filter>
        <option value="all">全部状态</option>
        <option value="pending">待复核</option>
        <option value="done">已完成</option>
      </select>
    </div>
    <p class="status" data-stack-status role="status">显示全部 4 项。</p>
  </div>
  <table class="stack-table" role="table">
    <caption>示例覆盖率数据</caption>
    <thead><tr><th scope="col">条目</th><th scope="col">状态</th><th scope="col">覆盖率</th></tr></thead>
    <tbody data-stack-body>
      <tr data-state="pending" role="row">
        <td data-label="条目" role="cell"><strong>条目 A</strong></td>
        <td data-label="状态" role="cell">待复核</td>
        <td data-label="覆盖率" role="cell"><div class="meter" aria-hidden="true"><span style="width:36%"></span></div><span class="hint">36% 示例</span></td>
      </tr>
      <tr data-state="done" role="row">
        <td data-label="条目" role="cell"><strong>条目 B</strong></td>
        <td data-label="状态" role="cell">已完成</td>
        <td data-label="覆盖率" role="cell"><div class="meter" aria-hidden="true"><span style="width:82%"></span></div><span class="hint">82% 示例</span></td>
      </tr>
      <tr data-state="pending" role="row">
        <td data-label="条目" role="cell"><strong>条目 C</strong></td>
        <td data-label="状态" role="cell">待复核</td>
        <td data-label="覆盖率" role="cell"><div class="meter" aria-hidden="true"><span style="width:58%"></span></div><span class="hint">58% 示例</span></td>
      </tr>
      <tr data-state="done" role="row">
        <td data-label="条目" role="cell"><strong>条目 D</strong></td>
        <td data-label="状态" role="cell">已完成</td>
        <td data-label="覆盖率" role="cell"><div class="meter" aria-hidden="true"><span style="width:100%"></span></div><span class="hint">100% 示例</span></td>
      </tr>
    </tbody>
  </table>
</div>`,
      js: `
const filter = $('[data-stack-filter]');
const status = $('[data-stack-status]');
const rows = $$('[data-stack-body] tr');
filter.addEventListener('change', () => {
  let visible = 0;
  rows.forEach((row) => {
    const show = filter.value === 'all' || row.getAttribute('data-state') === filter.value;
    row.hidden = !show;
    if (show) visible += 1;
  });
  status.textContent = '当前筛选显示 ' + visible + ' 项示例。';
  announce(status.textContent);
});
`,
    },
  ],
});

/* ------------------------------------------------------------------ *
 * dialog
 * ------------------------------------------------------------------ */
defineComponent({
  id: 'dialog',
  label: '对话框',
  variants: [
    {
      id: 'primary',
      name: '确认对话框',
      description: '原生 dialog 居中弹出，表单按钮给出确认与取消，关闭后保留结果说明。',
      structure: '触发按钮 + 原生 modal dialog + method=dialog 表单动作 + 页内状态；Esc 可取消。',
      useWhen: '需要明确确认破坏性或不可逆动作，PC 与移动端都依赖浏览器焦点管理。',
      css: `
.dialog-trigger-row{display:grid;gap:10px;justify-items:start;max-width:560px}
.dialog-card{
  width:min(420px, calc(100vw - 36px));padding:0;border:1px solid var(--border);
  border-radius:calc(var(--radius) + 2px);background:var(--surface);color:var(--text);
  box-shadow:0 40px 90px -30px rgba(20,26,20,.5);overflow:hidden;
}
.dialog-card::backdrop{background:rgba(28,32,28,.4);backdrop-filter:blur(2px)}
.dialog-card header{padding:18px 20px 0;display:grid;gap:4px}
.dialog-card .kicker{color:var(--accent)}
.dialog-card h2{margin:0;font-size:1.12rem}
.dialog-card .dialog-copy{margin:0;padding:8px 20px 18px;color:var(--muted);font-size:.82rem;line-height:1.55}
.dialog-card .dialog-actions{
  display:flex;justify-content:flex-end;gap:8px;flex-wrap:wrap;
  padding:12px 20px;border-top:1px solid var(--border);background:color-mix(in srgb,var(--canvas) 35%,var(--surface));
}
.dialog-card .dialog-actions .btn{min-width:84px}
`,
      html: () => `<div class="dialog-trigger-row">
  <p class="hint">确认对话框使用原生 showModal，焦点被困在对话框内，Esc 等同于取消。</p>
  <button type="button" class="btn btn--solid" data-dialog-open>打开确认对话框</button>
  <p class="status" data-dialog-status role="status">尚未打开对话框。</p>
  <dialog class="dialog-card" data-dialog-primary aria-labelledby="dialog-primary-title" aria-describedby="dialog-primary-copy">
    <header>
      <span class="kicker">示例确认</span>
      <h2 id="dialog-primary-title">移除这个示例条目？</h2>
    </header>
    <p class="dialog-copy" id="dialog-primary-copy">该动作只影响当前页面的展示状态，不会删除真实数据，也不会发出网络请求。</p>
    <form method="dialog" class="dialog-actions">
      <button type="submit" class="btn" value="cancel">取消</button>
      <button type="submit" class="btn btn--solid" value="confirm">确认移除</button>
    </form>
  </dialog>
</div>`,
      js: `
const dialog = $('[data-dialog-primary]');
const status = $('[data-dialog-status]');
$('[data-dialog-open]').addEventListener('click', () => {
  dialog.showModal();
  status.textContent = '对话框已打开，等待选择。';
});
dialog.addEventListener('cancel', () => {
  status.textContent = '已取消或关闭对话框，示例条目保持不变。';
  announce(status.textContent);
});
dialog.addEventListener('close', () => {
  status.textContent = dialog.returnValue === 'confirm'
    ? '已确认移除示例条目（仅当前页面）。'
    : '已取消或关闭对话框，示例条目保持不变。';
  announce(status.textContent);
});
`,
    },
    {
      id: 'secondary',
      name: '分栏对话框',
      description: '左侧用编号与摘要建立层级，右侧承载范围选择，形成一个上下分栏的确认面板。',
      structure: '宽 dialog 内两栏 grid：摘要栏 + 选择表单；选项仍使用原生 radio，窄屏改为上下。',
      useWhen: '对话框需要先解释影响范围，再让用户选择执行粒度，适合 PC 桌面工作流。',
      css: `
.split-dialog{
  width:min(620px, calc(100vw - 36px));padding:0;border:1px solid var(--border);
  border-radius:calc(var(--radius) + 2px);background:var(--surface);color:var(--text);overflow:hidden;
  box-shadow:0 44px 100px -34px rgba(20,26,20,.52);
}
.split-dialog::backdrop{background:rgba(28,32,28,.4)}
.split-dialog-grid{display:grid;grid-template-columns:.82fr 1.18fr}
.split-dialog-aside{
  padding:22px 18px;background:color-mix(in srgb,var(--accent) 9%,var(--canvas));
  display:grid;align-content:start;gap:8px;border-right:1px solid var(--border);
}
.split-dialog-aside .big-index{font-family:var(--mono);font-size:1.7rem;line-height:1;color:var(--accent);letter-spacing:-.04em}
.split-dialog-aside h2{margin:0;font-size:1rem;line-height:1.3}
.split-dialog-aside p{margin:0;color:var(--muted);font-size:.74rem;line-height:1.5}
.split-dialog-body{padding:20px;display:grid;gap:12px;align-content:start}
.split-dialog-body fieldset{border:0;padding:0;margin:0;display:grid;gap:6px}
.split-dialog-body legend{padding:0;font-size:.8rem;font-weight:650;margin-bottom:4px}
.radio-line{display:flex;align-items:center;gap:8px;min-height:34px;font-size:.78rem}
.radio-line input{width:17px;height:17px;accent-color:var(--accent);margin:0}
.split-dialog .dialog-actions{display:flex;justify-content:flex-end;gap:8px;flex-wrap:wrap;margin-top:2px}
@media (max-width: 520px){.split-dialog-grid{grid-template-columns:1fr}.split-dialog-aside{border-right:0;border-bottom:1px solid var(--border);padding:16px}.split-dialog-body{padding:16px}}
`,
      html: () => `<div class="dialog-trigger-row">
  <p class="hint">分栏对话框把影响摘要与执行范围分开，打开后仍由浏览器管理焦点与 Esc。</p>
  <button type="button" class="btn" data-split-open>打开分栏对话框</button>
  <p class="status" data-split-status role="status">尚未打开对话框。</p>
  <dialog class="split-dialog" data-split-dialog aria-labelledby="split-title">
    <div class="split-dialog-grid">
      <aside class="split-dialog-aside">
        <span class="big-index">02</span>
        <h2 id="split-title">整理示例资料</h2>
        <p>选择执行范围后确认。所有变化仅影响当前页面的示例状态。</p>
      </aside>
      <form method="dialog" class="split-dialog-body">
        <fieldset>
          <legend>执行范围</legend>
          <label class="radio-line"><input type="radio" name="split-scope" value="仅当前条目" checked>仅当前条目</label>
          <label class="radio-line"><input type="radio" name="split-scope" value="当前分组">当前分组</label>
          <label class="radio-line"><input type="radio" name="split-scope" value="全部示例">全部示例</label>
        </fieldset>
        <div class="dialog-actions">
          <button type="submit" class="btn" value="cancel">取消</button>
          <button type="submit" class="btn btn--solid" value="apply">应用范围</button>
        </div>
      </form>
    </div>
  </dialog>
</div>`,
      js: `
const dialog = $('[data-split-dialog]');
const status = $('[data-split-status]');
$('[data-split-open]').addEventListener('click', () => {
  dialog.showModal();
  status.textContent = '分栏对话框已打开。';
});
dialog.addEventListener('close', () => {
  const scope = $('input[name="split-scope"]:checked').value;
  status.textContent = dialog.returnValue === 'apply'
    ? '已按“' + scope + '”应用示例整理（仅当前页面）。'
    : '已取消分栏对话框。';
  announce(status.textContent);
});
`,
    },
    {
      id: 'expressive',
      name: '表单对话框',
      description: '对话框本身承载一个带即时校验的命名表单，无效输入不会关闭。',
      structure: 'dialog + 自定义提交处理 + 行内错误消息；成功后手动 close 并回写页面状态。',
      useWhen: '需要在不离开当前视图的情况下完成一次短表单输入，尤其是 APP 触控场景。',
      css: `
.form-dialog{
  width:min(440px, calc(100vw - 36px));padding:0;border:1px solid var(--border);
  border-radius:calc(var(--radius) + 2px);background:var(--surface);color:var(--text);overflow:hidden;
  box-shadow:0 44px 100px -34px rgba(20,26,20,.52);
}
.form-dialog::backdrop{background:rgba(28,32,28,.4)}
.form-dialog form{display:grid;gap:12px;padding:20px}
.form-dialog header{display:grid;gap:3px}
.form-dialog h2{margin:0;font-size:1.1rem}
.form-dialog .form-error{margin:0;color:#9c3d2e;font-size:.75rem;min-height:1.1em}
.form-dialog .form-actions{display:flex;justify-content:flex-end;gap:8px;flex-wrap:wrap;padding-top:2px}
.form-dialog .input[aria-invalid="true"]{border-color:#b44936;box-shadow:0 0 0 1px #b44936}
@media (max-width: 380px){.form-dialog form{padding:16px}.form-dialog .form-actions .btn{flex:1}}
`,
      html: () => `<div class="dialog-trigger-row">
  <p class="hint">表单对话框在提交时校验，错误会显示在字段旁并聚焦输入；成功后才关闭。</p>
  <button type="button" class="btn btn--solid" data-form-open>新建示例条目</button>
  <p class="status" data-form-dialog-status role="status">尚未新建。</p>
  <dialog class="form-dialog" data-form-dialog aria-labelledby="form-dialog-title">
    <form data-form-dialog-form novalidate>
      <header>
        <span class="kicker">示例表单</span>
        <h2 id="form-dialog-title">新建示例条目</h2>
      </header>
      <div class="field">
        <label class="label" for="form-dialog-name">条目名称</label>
        <input class="input" id="form-dialog-name" data-form-dialog-name type="text" autocomplete="off" placeholder="输入 2 到 20 个字符" aria-describedby="form-dialog-error">
        <p class="form-error" id="form-dialog-error" data-form-dialog-error role="alert"></p>
      </div>
      <div class="form-actions">
        <button type="button" class="btn" data-form-cancel>取消</button>
        <button type="submit" class="btn btn--solid">创建示例</button>
      </div>
    </form>
  </dialog>
</div>`,
      js: `
const dialog = $('[data-form-dialog]');
const form = $('[data-form-dialog-form]');
const name = $('[data-form-dialog-name]');
const error = $('[data-form-dialog-error]');
const status = $('[data-form-dialog-status]');
$('[data-form-open]').addEventListener('click', () => {
  error.textContent = '';
  name.removeAttribute('aria-invalid');
  dialog.showModal();
  name.focus();
});
$('[data-form-cancel]').addEventListener('click', () => {
  dialog.close('cancel');
  status.textContent = '已取消新建示例条目。';
  announce(status.textContent);
});
form.addEventListener('submit', (event) => {
  event.preventDefault();
  const value = name.value.trim();
  if (value.length < 2 || value.length > 20) {
    error.textContent = '条目名称需要 2 到 20 个字符。';
    name.setAttribute('aria-invalid', 'true');
    name.focus();
    return;
  }
  error.textContent = '';
  name.removeAttribute('aria-invalid');
  dialog.close('created');
  status.textContent = '已创建示例条目：' + value + '（仅当前页面）。';
  announce(status.textContent);
});
dialog.addEventListener('close', () => {
  if (dialog.returnValue !== 'created' && dialog.returnValue !== 'cancel') {
    status.textContent = '表单对话框已关闭，未创建示例条目。';
  }
});
`,
    },
  ],
});

/* ------------------------------------------------------------------ *
 * feedback
 * ------------------------------------------------------------------ */
defineComponent({
  id: 'feedback',
  label: '反馈',
  variants: [
    {
      id: 'primary',
      name: '行内提示',
      description: '左侧色条与图标标记当前页面提示，关闭后可恢复，状态变化有实时播报。',
      structure: 'role=status 行内区块 + 关闭按钮 + 独立的恢复按钮；不使用浮层。',
      useWhen: '表单上方或内容区内的常驻说明，用户需要随时重新查看。',
      css: `
.inline-feedback-wrap{display:grid;gap:10px;max-width:620px}
.inline-feedback{
  display:grid;grid-template-columns:auto 1fr auto;align-items:start;gap:10px;
  padding:12px 12px 12px 14px;border:1px solid var(--border);border-left:3px solid var(--accent);
  border-radius:0 calc(var(--radius) * .7) calc(var(--radius) * .7) 0;
  background:color-mix(in srgb,var(--accent) 6%,var(--surface));
}
.inline-feedback .feedback-glyph{color:var(--accent);padding-top:1px}
.inline-feedback strong{display:block;font-size:.82rem;margin-bottom:1px}
.inline-feedback p{margin:0;color:var(--muted);font-size:.76rem;line-height:1.5;max-width:52ch}
.inline-feedback .feedback-close{
  display:grid;place-items:center;width:28px;height:28px;border:0;border-radius:7px;
  background:transparent;color:var(--muted);
}
.inline-feedback .feedback-close:hover{background:color-mix(in srgb,var(--accent) 10%,transparent);color:var(--text)}
`,
      html: () => `<div class="inline-feedback-wrap">
  <div class="inline-feedback" data-inline-feedback role="status">
    <span class="feedback-glyph" aria-hidden="true">${icon('info')}</span>
    <div>
      <strong>示例内容已更新</strong>
      <p>这是行内提示，不遮挡内容。关闭后可以通过下方按钮恢复，状态只存在当前页面。</p>
    </div>
    <button type="button" class="feedback-close" data-feedback-dismiss aria-label="关闭行内提示">${icon('close', 'icon icon--sm')}</button>
  </div>
  <div class="row">
    <button type="button" class="btn btn--sm" data-feedback-restore hidden>恢复提示</button>
    <p class="status" data-feedback-inline-status role="status">提示当前可见。</p>
  </div>
</div>`,
      js: `
const box = $('[data-inline-feedback]');
const restore = $('[data-feedback-restore]');
const status = $('[data-feedback-inline-status]');
$('[data-feedback-dismiss]').addEventListener('click', () => {
  box.hidden = true;
  restore.hidden = false;
  status.textContent = '行内提示已关闭，可恢复。';
  restore.focus();
  announce(status.textContent);
});
restore.addEventListener('click', () => {
  box.hidden = false;
  restore.hidden = true;
  status.textContent = '行内提示已恢复。';
  announce(status.textContent);
});
`,
    },
    {
      id: 'secondary',
      name: '浮动通知',
      description: '按钮向通知区域追加可关闭的成功或警告条目，新条目后到先显示并保留可读层级。',
      structure: '触发按钮组 + 独立实时通知栈；通知由 DOM 创建，关闭后焦点回到触发按钮。',
      useWhen: '操作完成后的短暂反馈，PC 与 APP 都需要不打断当前任务的轻量通知。',
      css: `
.toast-demo{display:grid;gap:12px;max-width:560px}
.toast-actions{display:flex;gap:8px;flex-wrap:wrap}
.toast-region{display:grid;gap:7px;min-height:54px}
.toast{
  display:grid;grid-template-columns:auto 1fr auto;align-items:start;gap:9px;
  padding:10px 10px 10px 12px;border:1px solid var(--border);border-radius:calc(var(--radius) * .7);
  background:var(--surface);box-shadow:0 16px 30px -22px rgba(20,30,22,.45);
  animation:toast-in .18s ease-out;
}
.toast[data-tone="warning"]{border-color:color-mix(in srgb,#a45a32 42%,var(--border));background:color-mix(in srgb,#a45a32 6%,var(--surface))}
.toast .toast-glyph{color:var(--accent);padding-top:1px}
.toast[data-tone="warning"] .toast-glyph{color:#a45a32}
.toast strong{display:block;font-size:.78rem}
.toast p{margin:0;color:var(--muted);font-size:.72rem;line-height:1.45}
.toast .toast-close{display:grid;place-items:center;width:26px;height:26px;border:0;border-radius:6px;background:transparent;color:var(--muted)}
.toast .toast-close:hover{background:color-mix(in srgb,var(--accent) 9%,transparent)}
@keyframes toast-in{from{opacity:0;transform:translateY(5px)}to{opacity:1;transform:none}}
@media (prefers-reduced-motion: reduce){.toast{animation:none}}
`,
      html: () => `<div class="toast-demo">
  <p class="hint">选择一种通知。浮动通知会加入下方的实时区域，不自动消失，也不会覆盖主操作。</p>
  <div class="toast-actions">
    <button type="button" class="btn btn--sm btn--solid" data-toast-add="success">显示成功通知</button>
    <button type="button" class="btn btn--sm" data-toast-add="warning">显示警告通知</button>
  </div>
  <div class="toast-region" data-toast-region role="status" aria-live="polite" aria-label="示例通知区域"></div>
</div>`,
      js: `
const region = $('[data-toast-region]');
let counter = 0;
const addToast = (tone) => {
  counter += 1;
  const toast = document.createElement('div');
  toast.className = 'toast';
  toast.setAttribute('data-tone', tone);
  const glyph = document.createElement('span');
  glyph.className = 'toast-glyph';
  glyph.setAttribute('aria-hidden', 'true');
  glyph.innerHTML = tone === 'warning'
    ? '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M12 4 21 20H3z"/><path d="M12 9v5m0 3v.2"/></svg>'
    : '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="8.5"/><path d="m8 12 2.7 2.7L16 9"/></svg>';
  const copy = document.createElement('div');
  const title = document.createElement('strong');
  title.textContent = tone === 'warning' ? '需要留意的示例' : '示例动作已完成';
  const text = document.createElement('p');
  text.textContent = tone === 'warning' ? '通知 ' + counter + '：请核对当前页面的示例状态。' : '通知 ' + counter + '：当前页面已记录这次操作。';
  copy.append(title, text);
  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'toast-close';
  close.setAttribute('aria-label', '关闭通知 ' + counter);
  close.innerHTML = '<svg class="icon icon--sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg>';
  close.addEventListener('click', () => {
    const trigger = $('[data-toast-add="' + tone + '"]');
    toast.remove();
    trigger.focus();
    announce('通知 ' + counter + ' 已关闭。');
  });
  toast.append(glyph, copy, close);
  region.append(toast);
};
$$('[data-toast-add]').forEach((button) => {
  button.addEventListener('click', () => {
    addToast(button.getAttribute('data-toast-add'));
    announce('已添加示例通知。');
  });
});
`,
    },
    {
      id: 'expressive',
      name: '校验摘要',
      description: '提交时把字段错误汇总到可聚焦摘要，字段同步 aria-invalid，修正后回写成功状态。',
      structure: '表单 + 顶部 role=alert 错误摘要 + 字段级错误 + 成功状态；错误摘要接收焦点。',
      useWhen: '较长或关键表单的提交前检查，PC 键盘用户与 APP 屏幕阅读器都能定位问题。',
      css: `
.validation-form{display:grid;gap:12px;max-width:560px}
.feedback-summary{
  border:1px solid color-mix(in srgb,#a45a32 38%,var(--border));
  background:color-mix(in srgb,#a45a32 7%,var(--surface));
  border-radius:calc(var(--radius) * .7);padding:10px 12px;
  color:#7f3527;font-size:.78rem;display:grid;gap:2px;
}
.feedback-summary strong{font-size:.8rem}
.feedback-summary ul{margin:2px 0 0;padding-left:18px}
.validation-form .input[aria-invalid="true"]{border-color:#b44936;box-shadow:0 0 0 1px #b44936}
.field-error{min-height:1.1em;color:#9c3d2e;font-size:.72rem;margin:0}
.form-success{color:var(--accent);font-size:.76rem;margin:0;min-height:1.1em}
`,
      html: () => `<form class="validation-form" data-validation-form novalidate>
  <div class="feedback-summary" data-validation-summary role="alert" tabindex="-1" hidden>
    <strong>请先修正以下字段</strong>
    <ul data-validation-list></ul>
  </div>
  <div class="field">
    <label class="label" for="feedback-email">示例邮箱</label>
    <input class="input" id="feedback-email" data-validation-email type="email" autocomplete="off" placeholder="name@example.test" aria-describedby="feedback-field-error">
    <p class="field-error" id="feedback-field-error" data-validation-error></p>
  </div>
  <div class="field">
    <label class="label" for="feedback-note">示例备注</label>
    <textarea class="textarea" id="feedback-note" data-validation-note rows="3" maxlength="80" placeholder="可留空；最多 80 字" aria-describedby="feedback-note-hint"></textarea>
    <p class="hint" id="feedback-note-hint">备注只保留在当前输入框内。</p>
  </div>
  <div class="row">
    <button type="submit" class="btn btn--solid">检查并提交</button>
    <p class="form-success" data-validation-success role="status"></p>
  </div>
</form>`,
      js: `
const form = $('[data-validation-form]');
const email = $('[data-validation-email]');
const summary = $('[data-validation-summary]');
const list = $('[data-validation-list]');
const fieldError = $('[data-validation-error]');
const success = $('[data-validation-success]');
form.addEventListener('submit', (event) => {
  event.preventDefault();
  list.textContent = '';
  const value = email.value.trim();
  const valid = /^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(value);
  if (!valid) {
    summary.hidden = false;
    const item = document.createElement('li');
    item.textContent = '示例邮箱格式不完整，需要包含 @ 与域名。';
    list.append(item);
    fieldError.textContent = '请输入形如 name@example.test 的示例邮箱。';
    email.setAttribute('aria-invalid', 'true');
    summary.focus();
    success.textContent = '';
    announce('表单有 1 个字段需要修正。');
    return;
  }
  summary.hidden = true;
  fieldError.textContent = '';
  email.removeAttribute('aria-invalid');
  success.textContent = '检查通过，示例反馈已记录（仅当前页面）。';
  announce(success.textContent);
});
email.addEventListener('input', () => {
  if (email.getAttribute('aria-invalid') !== 'true') return;
  if (/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(email.value.trim())) {
    email.removeAttribute('aria-invalid');
    fieldError.textContent = '';
    summary.hidden = true;
  }
});
`,
    },
  ],
});

/* ------------------------------------------------------------------ *
 * interview
 * ------------------------------------------------------------------ */
defineComponent({
  id: 'interview',
  label: '访谈问答',
  variants: [
    {
      id: 'primary',
      name: '单题问答',
      description: '一张问题卡只问一件事，字母标记的选项与提交动作形成完整的一问一答。',
      structure: '单题标题 + 原生 radio 选项 + 提交按钮 + 结果状态；不预设多步流程。',
      useWhen: '用户只需要回答一个关键问题，PC 与 APP 都希望降低决策负担。',
      css: `
.interview-single{display:grid;gap:14px;max-width:600px}
.interview-single h2{margin:0;font-size:1.05rem;line-height:1.35;max-width:34ch}
.interview-single fieldset{border:0;padding:0;margin:0;display:grid;gap:7px}
.interview-single legend{padding:0;margin-bottom:2px;font-size:.76rem;color:var(--muted)}
.interview-option{
  display:grid;grid-template-columns:30px 1fr;align-items:center;gap:10px;
  padding:10px 12px;border:1px solid var(--border);border-radius:calc(var(--radius) * .65);
  background:var(--surface);cursor:pointer;min-width:0;
}
.interview-option:hover{border-color:color-mix(in srgb,var(--accent) 32%,var(--border))}
.interview-option:has(input:checked){border-color:var(--accent);background:color-mix(in srgb,var(--accent) 6%,var(--surface))}
.interview-option input{position:absolute;opacity:0;width:1px;height:1px}
.interview-letter{
  display:grid;place-items:center;width:28px;height:28px;border-radius:8px;
  border:1px solid var(--border);font-family:var(--mono);font-size:.7rem;color:var(--muted);
}
.interview-option:has(input:checked) .interview-letter{background:var(--accent);border-color:var(--accent);color:#fff}
.interview-option:has(input:focus-visible){outline:var(--focus);outline-offset:2px}
.interview-option span:last-child{display:grid;gap:1px;min-width:0}
.interview-option strong{font-size:.82rem;font-weight:580}
.interview-option small{font-size:.72rem;color:var(--muted);line-height:1.4}
.interview-submit{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
`,
      html: () => `<section class="interview-single" data-interview-single aria-labelledby="interview-single-title">
  <div>
    <p class="kicker">一个示例问题</p>
    <h2 id="interview-single-title">当信息很多时，你更希望先看到什么？</h2>
  </div>
  <fieldset>
    <legend>选择一个最接近的答案</legend>
    <label class="interview-option">
      <input type="radio" name="interview-single-answer" value="先看结论" data-interview-single-input>
      <span class="interview-letter" aria-hidden="true">A</span>
      <span><strong>先看结论</strong><small>用一句摘要快速判断是否继续阅读。</small></span>
    </label>
    <label class="interview-option">
      <input type="radio" name="interview-single-answer" value="先看字段" data-interview-single-input>
      <span class="interview-letter" aria-hidden="true">B</span>
      <span><strong>先看字段</strong><small>先核对结构化信息，再决定阅读顺序。</small></span>
    </label>
    <label class="interview-option">
      <input type="radio" name="interview-single-answer" value="先看变化" data-interview-single-input>
      <span class="interview-letter" aria-hidden="true">C</span>
      <span><strong>先看变化</strong><small>优先知道与上一次相比发生了什么。</small></span>
    </label>
  </fieldset>
  <div class="interview-submit">
    <button type="button" class="btn btn--solid" data-interview-single-submit>提交回答</button>
    <p class="status" data-interview-single-status role="status">尚未选择答案。</p>
  </div>
</section>`,
      js: `
const status = $('[data-interview-single-status]');
$$('[data-interview-single-input]').forEach((input) => {
  input.addEventListener('change', () => {
    status.textContent = '当前倾向：' + input.value + '。提交后记录在当前页面。';
  });
});
$('[data-interview-single-submit]').addEventListener('click', () => {
  const checked = $('[data-interview-single-input]:checked');
  if (!checked) {
    status.textContent = '请先选择一个答案。';
    announce(status.textContent);
    return;
  }
  status.textContent = '已记录示例回答：' + checked.value + '（仅当前页面，不发送）。';
  announce(status.textContent);
});
`,
    },
    {
      id: 'secondary',
      name: '分步访谈',
      description: '三个问题分步出现，顶部编号与进度条标记位置，前后动作可回退并最终汇总。',
      structure: '步骤指示 + 单步 radio 问题 + 进度条 + 上一步/下一步；完成态展示三项回答。',
      useWhen: '需要收集两到四个相关答案，APP 上可以逐步完成而不用一次面对整页表单。',
      css: `
.interview-steps{display:grid;gap:14px;max-width:620px;min-width:0}
.step-head{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}
.step-dots{display:flex;gap:5px;list-style:none;margin:0;padding:0}
.step-dots li{
  display:grid;place-items:center;width:26px;height:26px;border-radius:999px;
  border:1px solid var(--border);font-family:var(--mono);font-size:.65rem;color:var(--muted);
}
.step-dots li[data-state="active"]{border-color:var(--accent);color:var(--accent);background:color-mix(in srgb,var(--accent) 8%,var(--surface))}
.step-dots li[data-state="done"]{background:var(--accent);border-color:var(--accent);color:#fff}
.step-progress{height:4px;border-radius:999px;background:color-mix(in srgb,var(--border) 72%,transparent);overflow:hidden}
.step-progress span{display:block;height:100%;width:33%;background:var(--accent);border-radius:inherit;transition:width .18s ease}
.interview-step{display:grid;gap:9px;min-width:0}
.interview-step[hidden]{display:none}
.interview-step h2{margin:0;font-size:.98rem;line-height:1.35}
.interview-step fieldset{border:0;padding:0;margin:0;display:grid;gap:6px}
.interview-step legend{padding:0;font-size:.72rem;color:var(--muted);margin-bottom:2px}
.step-choice{display:flex;align-items:center;gap:8px;padding:8px 10px;border:1px solid var(--border);border-radius:8px;font-size:.78rem;cursor:pointer}
.step-choice:has(input:checked){border-color:var(--accent);background:color-mix(in srgb,var(--accent) 5%,var(--surface))}
.step-choice input{width:17px;height:17px;accent-color:var(--accent);margin:0;flex:none}
.step-nav{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
.interview-summary{
  padding:12px 14px;border:1px solid var(--border);border-radius:calc(var(--radius) * .7);
  background:color-mix(in srgb,var(--accent) 5%,var(--surface));font-size:.78rem;display:grid;gap:4px;
}
.interview-summary strong{font-size:.8rem}
.interview-summary ul{margin:0;padding-left:18px;color:var(--muted)}
`,
      html: () => `<div class="interview-steps" data-interview-steps>
  <div class="step-head">
    <p class="kicker" style="margin:0">分步示例访谈</p>
    <ol class="step-dots" data-step-dots aria-label="访谈进度">
      <li data-state="active" aria-current="step">1</li><li data-state="pending">2</li><li data-state="pending">3</li>
    </ol>
  </div>
  <div class="step-progress" role="progressbar" aria-label="访谈完成度" aria-valuemin="0" aria-valuemax="100" aria-valuenow="33"><span data-step-progress style="width:33%"></span></div>
  <form class="interview-step" data-step-form novalidate>
    <section class="interview-step" data-step="0">
      <h2>第一步：先处理哪类示例内容？</h2>
      <fieldset><legend>选择一项</legend>
        <label class="step-choice"><input type="radio" name="step-0" value="结构字段">结构字段</label>
        <label class="step-choice"><input type="radio" name="step-0" value="图片说明">图片说明</label>
        <label class="step-choice"><input type="radio" name="step-0" value="状态记录">状态记录</label>
      </fieldset>
    </section>
    <section class="interview-step" data-step="1" hidden>
      <h2>第二步：希望怎样确认结果？</h2>
      <fieldset><legend>选择一项</legend>
        <label class="step-choice"><input type="radio" name="step-1" value="页内摘要">页内摘要</label>
        <label class="step-choice"><input type="radio" name="step-1" value="逐项核对">逐项核对</label>
        <label class="step-choice"><input type="radio" name="step-1" value="稍后回看">稍后回看</label>
      </fieldset>
    </section>
    <section class="interview-step" data-step="2" hidden>
      <h2>第三步：这次示例的节奏？</h2>
      <fieldset><legend>选择一项</legend>
        <label class="step-choice"><input type="radio" name="step-2" value="快速过一遍">快速过一遍</label>
        <label class="step-choice"><input type="radio" name="step-2" value="留出思考时间">留出思考时间</label>
      </fieldset>
    </section>
    <p class="status" data-step-status role="status">请先完成第一步。</p>
    <div class="step-nav">
      <button type="button" class="btn btn--sm" data-step-prev disabled>上一步</button>
      <button type="button" class="btn btn--sm btn--solid" data-step-next>下一步</button>
    </div>
  </form>
  <div class="interview-summary" data-step-summary hidden aria-live="polite"></div>
</div>`,
      js: `
const steps = $$('[data-step]');
const dots = $$('[data-step-dots] li');
const progress = $('[data-step-progress]');
const meter = $('.step-progress');
const prev = $('[data-step-prev]');
const next = $('[data-step-next]');
const status = $('[data-step-status]');
const summary = $('[data-step-summary]');
let index = 0;
let answers = ['', '', ''];
const render = () => {
  steps.forEach((step, i) => { step.hidden = i !== index; });
  dots.forEach((dot, i) => {
    dot.setAttribute('data-state', i === index ? 'active' : i < index ? 'done' : 'pending');
    if (i === index) dot.setAttribute('aria-current', 'step'); else dot.removeAttribute('aria-current');
  });
  const pct = Math.round(((index + 1) / steps.length) * 100);
  progress.style.width = pct + '%';
  meter.setAttribute('aria-valuenow', String(pct));
  prev.disabled = index === 0;
  next.textContent = index === steps.length - 1 ? '提交访谈' : '下一步';
  status.textContent = index === steps.length - 1 ? '确认最后一步后提交示例访谈。' : '请完成第 ' + (index + 1) + ' 步。';
};
next.addEventListener('click', () => {
  const checked = $('input[name="step-' + index + '"]:checked');
  if (!checked) {
    status.textContent = '请先选择一个答案再继续。';
    announce(status.textContent);
    return;
  }
  answers[index] = checked.value;
  if (index < steps.length - 1) {
    index += 1;
    render();
    const heading = $('h2', steps[index]);
    if (heading) heading.focus?.();
    return;
  }
  summary.hidden = false;
  summary.textContent = '';
  const strong = document.createElement('strong');
  strong.textContent = '示例访谈已完成';
  const list = document.createElement('ul');
  answers.forEach((answer) => {
    const item = document.createElement('li');
    item.textContent = answer;
    list.append(item);
  });
  summary.append(strong, list);
  status.textContent = '三项回答已汇总在当前页面。';
  announce(status.textContent);
});
prev.addEventListener('click', () => {
  if (index === 0) return;
  index -= 1;
  render();
});
render();
`,
    },
    {
      id: 'expressive',
      name: '话题清单',
      description: '访前先勾选希望讨论的话题并写下补充说明，提交后生成一份可读提纲。',
      structure: '复选话题卡 + 备注 textarea + 提交提纲面板；结果按选中话题逐条生成，不伪造对话。',
      useWhen: '访谈前整理议题、需要把用户选择变成可见提纲的 PC/APP 场景。',
      css: `
.topic-interview{display:grid;gap:12px;max-width:620px}
.topic-interview h2{margin:0;font-size:1rem;line-height:1.35}
.topic-grid{display:grid;grid-template-columns:1fr 1fr;gap:7px;border:0;padding:0;margin:0}
.topic-grid legend{padding:0;margin-bottom:5px;font-size:.76rem;color:var(--muted);grid-column:1/-1}
.topic-card{
  display:flex;align-items:start;gap:8px;padding:9px 10px;
  border:1px solid var(--border);border-radius:9px;background:var(--surface);cursor:pointer;min-width:0;
}
.topic-card:has(input:checked){border-color:var(--accent);background:color-mix(in srgb,var(--accent) 6%,var(--surface))}
.topic-card input{width:17px;height:17px;accent-color:var(--accent);margin:2px 0 0;flex:none}
.topic-card span{display:grid;gap:1px;min-width:0}
.topic-card strong{font-size:.78rem;font-weight:600}
.topic-card small{font-size:.68rem;color:var(--muted);line-height:1.35}
.topic-output{
  padding:12px 14px;border:1px solid color-mix(in srgb,var(--accent) 22%,var(--border));
  border-radius:calc(var(--radius) * .7);background:color-mix(in srgb,var(--accent) 5%,var(--surface));
  font-size:.78rem;display:grid;gap:4px;
}
.topic-output strong{font-size:.8rem}
.topic-output ul{margin:0;padding-left:18px;color:var(--muted)}
@media (max-width: 420px){.topic-grid{grid-template-columns:1fr}}
`,
      html: () => `<form class="topic-interview" data-topic-form novalidate>
  <div>
    <p class="kicker">访前整理</p>
    <h2>这次想讨论哪些示例话题？</h2>
  </div>
  <fieldset class="topic-grid" data-topic-grid>
    <legend>可多选</legend>
    <label class="topic-card"><input type="checkbox" value="信息优先级" data-topic-check><span><strong>信息优先级</strong><small>什么应该先被看到</small></span></label>
    <label class="topic-card"><input type="checkbox" value="操作反馈" data-topic-check><span><strong>操作反馈</strong><small>点击和提交后的确认感</small></span></label>
    <label class="topic-card"><input type="checkbox" value="窄屏阅读" data-topic-check><span><strong>窄屏阅读</strong><small>320 与 390 宽度的取舍</small></span></label>
    <label class="topic-card"><input type="checkbox" value="动效边界" data-topic-check><span><strong>动效边界</strong><small>减少动态偏好时的替代</small></span></label>
  </fieldset>
  <div class="field">
    <label class="label" for="topic-note">补充说明（可留空）</label>
    <textarea class="textarea" id="topic-note" data-topic-note rows="2" maxlength="120" placeholder="写下希望重点讨论的示例背景"></textarea>
  </div>
  <div class="row">
    <button type="submit" class="btn btn--solid">生成示例提纲</button>
    <p class="status" data-topic-status role="status">尚未选择话题。</p>
  </div>
  <div class="topic-output" data-topic-output hidden aria-live="polite"></div>
</form>`,
      js: `
const form = $('[data-topic-form]');
const status = $('[data-topic-status]');
const output = $('[data-topic-output]');
form.addEventListener('change', () => {
  const count = $$('[data-topic-check]:checked').length;
  status.textContent = count ? '已选择 ' + count + ' 个示例话题。' : '尚未选择话题。';
});
form.addEventListener('submit', (event) => {
  event.preventDefault();
  const topics = $$('[data-topic-check]:checked').map((input) => input.value);
  if (!topics.length) {
    status.textContent = '请至少选择一个话题再生成提纲。';
    output.hidden = true;
    announce(status.textContent);
    return;
  }
  const note = $('[data-topic-note]').value.trim();
  output.textContent = '';
  const strong = document.createElement('strong');
  strong.textContent = '示例访谈提纲 · ' + topics.length + ' 个话题';
  const list = document.createElement('ul');
  topics.forEach((topic) => {
    const item = document.createElement('li');
    item.textContent = topic + '：先用一个具体页面说明，再讨论取舍。';
    list.append(item);
  });
  output.append(strong, list);
  if (note) {
    const p = document.createElement('p');
    p.style.margin = '4px 0 0';
    p.textContent = '补充说明：' + note;
    output.append(p);
  }
  output.hidden = false;
  status.textContent = '提纲已生成，仅存在于当前页面。';
  announce(status.textContent);
});
`,
    },
  ],
});

/* ------------------------------------------------------------------ *
 * checkbox
 * ------------------------------------------------------------------ */
defineComponent({
  id: 'checkbox',
  label: '复选框',
  variants: [
    {
      id: 'primary',
      name: '复选清单',
      description: '原生复选清单逐行排列，已选数量与清空动作相互印证，键盘空格直接切换。',
      structure: 'fieldset 复选列表 + 计数 + 清空；标签整体可点，不改变原生复选框语义。',
      useWhen: '常规多选条件、偏好清单，PC 表单和 APP 设置页都直接适用。',
      css: `
.check-list-shell{display:grid;gap:10px;max-width:560px}
.check-list{border:0;padding:0;margin:0;display:grid;gap:1px}
.check-list legend{padding:0;margin-bottom:6px;font-size:.86rem;font-weight:650}
.check-row{
  display:grid;grid-template-columns:auto 1fr;align-items:start;gap:10px;
  padding:9px 8px;border-radius:8px;cursor:pointer;min-width:0;
}
.check-row:hover{background:color-mix(in srgb,var(--accent) 5%,var(--surface))}
.check-row input{width:18px;height:18px;accent-color:var(--accent);margin:2px 0 0;flex:none}
.check-row span{display:grid;gap:1px;min-width:0}
.check-row strong{font-size:.82rem;font-weight:560}
.check-row small{font-size:.72rem;color:var(--muted);line-height:1.4}
.check-list-foot{display:flex;align-items:center;gap:10px;flex-wrap:wrap;border-top:1px solid var(--border);padding-top:10px}
`,
      html: () => `<div class="check-list-shell" data-check-primary>
  <fieldset class="check-list">
    <legend>选择要包含的示例内容</legend>
    <label class="check-row"><input type="checkbox" name="check-item" value="标题"><span><strong>标题与摘要</strong><small>保持一行主标题与两句以内摘要。</small></span></label>
    <label class="check-row"><input type="checkbox" name="check-item" value="元数据"><span><strong>结构化元数据</strong><small>状态、条目数与更新时间并列展示。</small></span></label>
    <label class="check-row"><input type="checkbox" name="check-item" value="动作"><span><strong>行内动作</strong><small>只保留打开与补充说明两个动作。</small></span></label>
    <label class="check-row"><input type="checkbox" name="check-item" value="插画"><span><strong>原创插画</strong><small>用内联 SVG 提升主题辨识度。</small></span></label>
  </fieldset>
  <div class="check-list-foot">
    <p class="status" data-check-count role="status">已选 0 项。</p>
    <button type="button" class="btn btn--sm" data-check-clear>清空选择</button>
  </div>
</div>`,
      js: `
const boxes = $$('[data-check-primary] input[type="checkbox"]');
const count = $('[data-check-count]');
const refresh = () => {
  const selected = boxes.filter((box) => box.checked);
  count.textContent = '已选 ' + selected.length + ' 项。';
};
boxes.forEach((box) => box.addEventListener('change', () => {
  refresh();
  announce(box.value + (box.checked ? ' 已选中。' : ' 已取消。'));
}));
$('[data-check-clear]').addEventListener('click', () => {
  boxes.forEach((box) => { box.checked = false; });
  refresh();
  announce('已清空示例选择。');
});
refresh();
`,
    },
    {
      id: 'secondary',
      name: '卡片复选',
      description: '三个带图形的复选卡片并列，选中后整卡高亮，并通过应用按钮确认组合。',
      structure: '横向卡片 grid + 图形 + 原生 checkbox + 应用动作；选中态由 :has 驱动。',
      useWhen: '选项需要图形记忆点、且一次可以选择多个模块的 APP 面板或 PC 配置页。',
      css: `
.check-cards-shell{display:grid;gap:12px;max-width:650px}
.check-cards{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;border:0;padding:0;margin:0}
.check-cards legend{padding:0;margin-bottom:7px;font-size:.84rem;font-weight:650;grid-column:1/-1}
.check-card{
  position:relative;display:grid;gap:7px;align-content:start;min-width:0;
  padding:12px;border:1px solid var(--border);border-radius:calc(var(--radius) * .75);
  background:var(--surface);cursor:pointer;
}
.check-card:has(input:checked){border-color:var(--accent);background:color-mix(in srgb,var(--accent) 6%,var(--surface))}
.check-card:has(input:focus-visible){outline:var(--focus);outline-offset:2px}
.check-card input{position:absolute;top:10px;right:10px;width:17px;height:17px;accent-color:var(--accent);margin:0}
.check-card .check-glyph{display:grid;place-items:center;width:34px;height:34px;border-radius:10px;background:color-mix(in srgb,var(--accent) 9%,var(--surface));color:var(--accent)}
.check-card strong{font-size:.8rem;line-height:1.3;padding-right:16px}
.check-card small{font-size:.7rem;color:var(--muted);line-height:1.35}
.check-cards-foot{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
@media (max-width: 440px){.check-cards{grid-template-columns:1fr}.check-card{grid-template-columns:auto 1fr;align-items:center}.check-card input{top:50%;transform:translateY(-50%)}.check-card small{grid-column:2}}
`,
      html: () => `<div class="check-cards-shell" data-check-cards>
  <fieldset class="check-cards">
    <legend>选择示例模块组合</legend>
    <label class="check-card">
      <input type="checkbox" name="module" value="概览模块">
      <span class="check-glyph" aria-hidden="true">${icon('grid')}</span>
      <strong>概览模块</strong><small>标题、摘要与三列元数据</small>
    </label>
    <label class="check-card">
      <input type="checkbox" name="module" value="资料模块">
      <span class="check-glyph" aria-hidden="true">${icon('folder')}</span>
      <strong>资料模块</strong><small>层叠资料与可展开说明</small>
    </label>
    <label class="check-card">
      <input type="checkbox" name="module" value="动作模块">
      <span class="check-glyph" aria-hidden="true">${icon('play')}</span>
      <strong>动作模块</strong><small>行内动作与提交反馈</small>
    </label>
  </fieldset>
  <div class="check-cards-foot">
    <p class="status" data-check-cards-status role="status">尚未选择模块。</p>
    <button type="button" class="btn btn--sm btn--solid" data-check-cards-apply disabled>应用组合</button>
  </div>
</div>`,
      js: `
const boxes = $$('[data-check-cards] input[type="checkbox"]');
const status = $('[data-check-cards-status]');
const apply = $('[data-check-cards-apply]');
const refresh = () => {
  const values = boxes.filter((box) => box.checked).map((box) => box.value);
  status.textContent = values.length ? '已选：' + values.join('、') + '。' : '尚未选择模块。';
  apply.disabled = values.length === 0;
};
boxes.forEach((box) => box.addEventListener('change', () => {
  refresh();
  announce(box.value + (box.checked ? ' 已加入组合。' : ' 已移出组合。'));
}));
apply.addEventListener('click', () => {
  const values = boxes.filter((box) => box.checked).map((box) => box.value);
  status.textContent = '已应用示例组合：' + values.join('、') + '（仅当前页面）。';
  announce(status.textContent);
});
refresh();
`,
    },
    {
      id: 'expressive',
      name: '父子复选',
      description: '父级复选控制整组子项，部分选中时显示 indeterminate，并同步汇总数量。',
      structure: '父级 checkbox + 缩进子项组 + 计数；父项与子项双向同步，保留原生语义。',
      useWhen: '分组权限、批量勾选等需要“全选/半选”状态的 PC 管理面板。',
      css: `
.tri-check-shell{display:grid;gap:10px;max-width:560px}
.tri-group{
  border:1px solid var(--border);border-radius:calc(var(--radius) * .75);
  padding:10px 12px;background:var(--surface);
}
.tri-parent{display:flex;align-items:center;gap:9px;padding:4px 0 8px;font-size:.84rem;font-weight:620;cursor:pointer;border-bottom:1px solid var(--border)}
.tri-parent input{width:18px;height:18px;accent-color:var(--accent);margin:0}
.tri-children{display:grid;gap:1px;padding:5px 0 0 27px}
.tri-child{display:flex;align-items:center;gap:8px;padding:6px 4px;border-radius:6px;font-size:.78rem;cursor:pointer;color:var(--muted)}
.tri-child:hover{background:color-mix(in srgb,var(--accent) 5%,var(--surface));color:var(--text)}
.tri-child input{width:16px;height:16px;accent-color:var(--accent);margin:0;flex:none}
.tri-foot{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}
`,
      html: () => `<div class="tri-check-shell">
  <fieldset style="border:0;padding:0;margin:0">
    <legend style="padding:0;margin-bottom:7px;font-size:.86rem;font-weight:650">示例导出字段</legend>
    <div class="tri-group">
      <label class="tri-parent">
        <input type="checkbox" data-tri-parent>
        <span>全部字段</span>
      </label>
      <div class="tri-children">
        <label class="tri-child"><input type="checkbox" data-tri-child value="标题">标题</label>
        <label class="tri-child"><input type="checkbox" data-tri-child value="摘要">摘要</label>
        <label class="tri-child"><input type="checkbox" data-tri-child value="元数据">元数据</label>
        <label class="tri-child"><input type="checkbox" data-tri-child value="插图">插图</label>
      </div>
    </div>
  </fieldset>
  <div class="tri-foot">
    <p class="status" data-tri-status role="status">未选择字段。</p>
    <button type="button" class="btn btn--sm" data-tri-reset>重置</button>
  </div>
</div>`,
      js: `
const parent = $('[data-tri-parent]');
const children = $$('[data-tri-child]');
const status = $('[data-tri-status]');
const refresh = (source) => {
  const selected = children.filter((box) => box.checked);
  parent.checked = selected.length === children.length;
  parent.indeterminate = selected.length > 0 && selected.length < children.length;
  if (source !== 'silent') {
    status.textContent = selected.length
      ? '已选择 ' + selected.length + ' / ' + children.length + ' 个字段：' + selected.map((box) => box.value).join('、') + '。'
      : '未选择字段。';
  }
};
parent.addEventListener('change', () => {
  children.forEach((box) => { box.checked = parent.checked; });
  refresh();
  announce(parent.checked ? '已选择全部示例字段。' : '已取消全部示例字段。');
});
children.forEach((box) => box.addEventListener('change', () => refresh()));
$('[data-tri-reset]').addEventListener('click', () => {
  parent.checked = false;
  children.forEach((box) => { box.checked = false; });
  refresh();
  announce('示例字段选择已重置。');
});
refresh('silent');
`,
    },
  ],
});

/* ------------------------------------------------------------------ *
 * radio
 * ------------------------------------------------------------------ */
defineComponent({
  id: 'radio',
  label: '单选框',
  variants: [
    {
      id: 'primary',
      name: '编号选项组',
      description: '带字母编号的原生单选项纵向排列，下方摘要始终解释当前唯一选择。',
      structure: 'fieldset + 原生 radio 行 + 当前值摘要；无整块卡片，依靠编号与分隔线建立节奏。',
      useWhen: '设置单选、模式选择等标准表单，要求键盘方向键与屏幕阅读器行为完全原生。',
      css: `
.radio-group-shell{display:grid;gap:10px;max-width:540px}
.radio-group{border:0;padding:0;margin:0;display:grid;gap:0}
.radio-group legend{padding:0;margin-bottom:6px;font-size:.85rem;font-weight:650}
.radio-line{
  display:flex;align-items:center;gap:10px;padding:10px 4px;
  border-bottom:1px solid var(--border);font-size:.82rem;cursor:pointer;min-width:0;
}
.radio-line:last-of-type{border-bottom:0}
.radio-line input{width:18px;height:18px;accent-color:var(--accent);margin:0;flex:none}
.radio-line .radio-code{font-family:var(--mono);font-size:.64rem;color:var(--muted);min-width:18px}
.radio-line span:last-child{display:grid;gap:1px;min-width:0}
.radio-line strong{font-size:.82rem;font-weight:580}
.radio-line small{font-size:.71rem;color:var(--muted);line-height:1.35}
`,
      html: () => `<div class="radio-group-shell">
  <fieldset class="radio-group" data-radio-primary>
    <legend>选择示例保存策略</legend>
    <label class="radio-line"><input type="radio" name="save-policy" value="每次确认" checked><span class="radio-code">01</span><span><strong>每次确认</strong><small>每次操作前都显示确认按钮。</small></span></label>
    <label class="radio-line"><input type="radio" name="save-policy" value="仅在关闭时确认"><span class="radio-code">02</span><span><strong>仅在关闭时确认</strong><small>常规修改即时生效，关闭前统一提醒。</small></span></label>
    <label class="radio-line"><input type="radio" name="save-policy" value="不自动保存"><span class="radio-code">03</span><span><strong>不自动保存</strong><small>所有变更都需要显式提交。</small></span></label>
  </fieldset>
  <p class="status" data-radio-primary-status role="status">当前策略：每次确认。</p>
</div>`,
      js: `
const status = $('[data-radio-primary-status]');
$$('[data-radio-primary] input[name="save-policy"]').forEach((input) => {
  input.addEventListener('change', () => {
    if (!input.checked) return;
    status.textContent = '当前策略：' + input.value + '。';
    announce(status.textContent);
  });
});
`,
    },
    {
      id: 'secondary',
      name: '分段单选',
      description: '原生 radio 隐入三段式轨道，选中段填充色彩，方向键即可在选项间移动。',
      structure: 'role=radiogroup 的分段轨道 + 视觉隐藏 radio + 当前值行；保持原生单选键盘模型。',
      useWhen: '两到三个短选项、需要像分段控制一样紧凑呈现，同时不牺牲原生键盘行为。',
      css: `
.segment-radio-shell{display:grid;gap:10px;max-width:560px}
.radio-segment{
  display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:3px;
  padding:3px;border:1px solid var(--border);border-radius:999px;
  background:color-mix(in srgb,var(--canvas) 60%,var(--surface));
}
.radio-segment label{
  position:relative;display:grid;place-items:center;min-height:36px;border-radius:999px;
  font-size:.8rem;color:var(--muted);cursor:pointer;text-align:center;padding:0 8px;
}
.radio-segment label:has(input:checked){background:var(--surface);color:var(--text);font-weight:620;box-shadow:0 4px 14px -8px rgba(20,30,22,.45)}
.radio-segment label:has(input:focus-visible){outline:var(--focus);outline-offset:2px}
.radio-segment input{position:absolute;opacity:0;width:1px;height:1px}
.segment-readout{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}
.segment-readout strong{font-size:.8rem}
@media (max-width: 360px){.radio-segment{grid-template-columns:1fr;border-radius:calc(var(--radius) * .8)}.radio-segment label{border-radius:calc(var(--radius) * .6)}}
`,
      html: () => `<div class="segment-radio-shell" data-radio-segment>
  <fieldset style="border:0;padding:0;margin:0">
    <legend style="padding:0;margin-bottom:7px;font-size:.85rem;font-weight:650">示例字号档位</legend>
    <div class="radio-segment" role="radiogroup" aria-label="示例字号档位">
      <label><input type="radio" name="type-size" value="小号" checked>小号</label>
      <label><input type="radio" name="type-size" value="标准">标准</label>
      <label><input type="radio" name="type-size" value="大号">大号</label>
    </div>
  </fieldset>
  <div class="segment-readout">
    <p class="status" data-radio-segment-status role="status">当前档位：小号。</p>
    <span class="chip" data-radio-segment-chip>小号 · 紧凑</span>
  </div>
</div>`,
      js: `
const status = $('[data-radio-segment-status]');
const chip = $('[data-radio-segment-chip]');
const hints = { '小号': '紧凑', '标准': '均衡', '大号': '宽松' };
$$('[data-radio-segment] input[name="type-size"]').forEach((input) => {
  input.addEventListener('change', () => {
    if (!input.checked) return;
    status.textContent = '当前档位：' + input.value + '。';
    chip.textContent = input.value + ' · ' + hints[input.value];
    announce(status.textContent);
  });
});
`,
    },
    {
      id: 'expressive',
      name: '图文单选',
      description: '大幅图形选项按杂志式网格编排，第一项跨两列，选中项驱动右侧摘要条。',
      structure: '大图 radio 卡片 grid（首项跨列）+ 图形 + 单选摘要；视觉体量差异来自布局本身。',
      useWhen: '希望用图形快速区分两到三个方向，同时保持严格单选的 PC 专题页或 APP 首屏。',
      css: `
.radio-art-shell{display:grid;gap:11px;max-width:680px}
.radio-art-grid{display:grid;grid-template-columns:1.2fr 1fr;grid-template-rows:auto auto;gap:8px;border:0;padding:0;margin:0}
.radio-art-grid legend{grid-column:1/-1;padding:0;margin-bottom:3px;font-size:.85rem;font-weight:650}
.radio-art-card{
  position:relative;display:grid;gap:6px;align-content:end;min-height:118px;padding:12px;
  border:1px solid var(--border);border-radius:calc(var(--radius) * .8);overflow:hidden;
  background:var(--surface);cursor:pointer;min-width:0;
}
.radio-art-card:first-of-type{grid-row:span 2;min-height:244px}
.radio-art-card:has(input:checked){border-color:var(--accent);box-shadow:inset 0 0 0 1px var(--accent)}
.radio-art-card:has(input:focus-visible){outline:var(--focus);outline-offset:2px}
.radio-art-card input{position:absolute;top:10px;left:10px;width:17px;height:17px;accent-color:var(--accent);margin:0;z-index:2}
.radio-art-card .art-bg{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;pointer-events:none}
.radio-art-copy{position:relative;z-index:1;display:grid;gap:1px;padding:8px 9px;border-radius:8px;background:color-mix(in srgb,var(--surface) 88%,transparent);backdrop-filter:blur(2px)}
.radio-art-copy strong{font-size:.8rem}
.radio-art-copy small{font-size:.69rem;color:var(--muted)}
.radio-art-readout{
  display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;
  padding:10px 12px;border:1px solid var(--border);border-radius:9px;background:color-mix(in srgb,var(--accent) 4%,var(--surface));
}
.radio-art-readout strong{font-size:.78rem}
@media (max-width: 520px){.radio-art-grid{grid-template-columns:1fr 1fr}.radio-art-card:first-of-type{grid-row:auto;min-height:150px;grid-column:1/-1}}
`,
      html: () => `<div class="radio-art-shell" data-radio-art>
  <fieldset class="radio-art-grid">
    <legend>选择一种示例视觉方向</legend>
    <label class="radio-art-card">
      <input type="radio" name="art-direction" value="层叠纸张" checked>
      <svg class="art-bg" viewBox="0 0 420 260" aria-hidden="true" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">
        <rect width="420" height="260" fill="var(--accent)" opacity=".12"/>
        <g transform="translate(88 42) rotate(-7)"><rect width="180" height="130" rx="12" fill="var(--surface)" stroke="var(--border)"/><path d="M20 28h88M20 46h128" stroke="var(--accent)" stroke-width="4" opacity=".4"/></g>
        <g transform="translate(156 72) rotate(5)"><rect width="190" height="140" rx="12" fill="var(--surface)" stroke="var(--border)"/><circle cx="32" cy="30" r="12" fill="var(--accent)" opacity=".25"/><path d="M56 28h88M24 66h124M24 84h92" stroke="var(--text)" stroke-width="4" opacity=".18"/></g>
        <circle cx="56" cy="214" r="10" fill="var(--accent)" opacity=".3"/>
      </svg>
      <span class="radio-art-copy"><strong>层叠纸张</strong><small>以资料卡片建立可信感</small></span>
    </label>
    <label class="radio-art-card">
      <input type="radio" name="art-direction" value="轨道节点">
      <svg class="art-bg" viewBox="0 0 200 140" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">
        <rect width="200" height="140" fill="var(--accent)" opacity=".1"/>
        <path d="M26 104c40-56 90-70 148-42" fill="none" stroke="var(--accent)" stroke-width="2" opacity=".5"/>
        <circle cx="52" cy="82" r="14" fill="var(--surface)" stroke="var(--accent)" stroke-width="2"/>
        <circle cx="132" cy="56" r="9" fill="var(--accent)" opacity=".5"/>
      </svg>
      <span class="radio-art-copy"><strong>轨道节点</strong><small>用路径表达进程</small></span>
    </label>
    <label class="radio-art-card">
      <input type="radio" name="art-direction" value="网格拼贴">
      <svg class="art-bg" viewBox="0 0 200 140" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">
        <rect width="200" height="140" fill="var(--accent)" opacity=".1"/>
        <rect x="28" y="28" width="52" height="52" rx="9" fill="var(--surface)" stroke="var(--border)"/>
        <rect x="90" y="28" width="82" height="24" rx="7" fill="var(--accent)" opacity=".2"/>
        <rect x="90" y="60" width="60" height="20" rx="6" fill="var(--accent)" opacity=".3"/>
        <rect x="28" y="92" width="144" height="20" rx="6" fill="var(--surface)" stroke="var(--border)"/>
      </svg>
      <span class="radio-art-copy"><strong>网格拼贴</strong><small>并列比较多种内容</small></span>
    </label>
  </fieldset>
  <div class="radio-art-readout">
    <strong data-radio-art-title>层叠纸张</strong>
    <p class="status" data-radio-art-status role="status">适合需要可信资料感的示例。</p>
  </div>
</div>`,
      js: `
const copy = {
  '层叠纸张': '适合需要可信资料感的示例。',
  '轨道节点': '适合强调进程与路径的示例。',
  '网格拼贴': '适合并列比较多种内容的示例。'
};
const title = $('[data-radio-art-title]');
const status = $('[data-radio-art-status]');
$$('[data-radio-art] input[name="art-direction"]').forEach((input) => {
  input.addEventListener('change', () => {
    if (!input.checked) return;
    title.textContent = input.value;
    status.textContent = copy[input.value];
    announce(input.value + ' 已选择。');
  });
});
`,
    },
  ],
});

/* ------------------------------------------------------------------ *
 * switch
 * ------------------------------------------------------------------ */
defineComponent({
  id: 'switch',
  label: '开关',
  variants: [
    {
      id: 'primary',
      name: '行内开关',
      description: '一行说明加一个角色为 switch 的按钮，开启态由位移、颜色和文本共同表达。',
      structure: '说明文字 + role=switch 按钮 + 状态文本；按钮支持点击、空格与回车切换。',
      useWhen: '单个二元设置，PC 与 APP 都需要直接命中且状态可读的场景。',
      css: `
.switch-row{
  display:flex;align-items:center;justify-content:space-between;gap:14px;
  max-width:560px;padding:12px 14px;border:1px solid var(--border);border-radius:calc(var(--radius) * .75);
  background:var(--surface);
}
.switch-copy{display:grid;gap:1px;min-width:0}
.switch-copy strong{font-size:.84rem;font-weight:620}
.switch-copy small{font-size:.72rem;color:var(--muted);line-height:1.4}
.switch-button{
  position:relative;flex:none;width:48px;height:28px;border:1px solid var(--border);border-radius:999px;
  background:color-mix(in srgb,var(--canvas) 60%,var(--surface));padding:0;transition:background .16s ease,border-color .16s ease;
}
.switch-button .switch-knob{
  position:absolute;top:3px;left:3px;width:20px;height:20px;border-radius:999px;
  background:var(--surface);box-shadow:0 2px 5px -1px rgba(20,30,22,.28);
  transition:transform .16s ease;
}
.switch-button[aria-checked="true"]{background:var(--accent);border-color:var(--accent)}
.switch-button[aria-checked="true"] .switch-knob{transform:translateX(20px);background:#fff}
.switch-state{font-family:var(--mono);font-size:.64rem;color:var(--muted);min-width:3em;text-align:right}
.switch-row[data-on="true"] .switch-state{color:var(--accent)}
[data-platform="app"] .switch-button{width:54px;height:32px}
[data-platform="app"] .switch-button .switch-knob{width:24px;height:24px;top:3px}
[data-platform="app"] .switch-button[aria-checked="true"] .switch-knob{transform:translateX(22px)}
`,
      html: () => `<div class="stack">
  <div class="switch-row" data-switch-row data-on="false">
    <div class="switch-copy">
      <strong id="switch-primary-label">示例自动收起</strong>
      <small>开启后，完成的操作行会折叠为一行摘要。</small>
    </div>
    <button type="button" class="switch-button" role="switch" aria-checked="false" aria-labelledby="switch-primary-label" data-switch-primary>
      <span class="switch-knob" aria-hidden="true"></span>
    </button>
    <span class="switch-state" data-switch-state aria-hidden="true">关</span>
  </div>
  <p class="status" data-switch-status role="status">示例自动收起当前关闭。</p>
</div>`,
      js: `
const button = $('[data-switch-primary]');
const row = $('[data-switch-row]');
const state = $('[data-switch-state]');
const status = $('[data-switch-status]');
const set = (value) => {
  button.setAttribute('aria-checked', String(value));
  row.setAttribute('data-on', String(value));
  state.textContent = value ? '开' : '关';
  status.textContent = '示例自动收起当前' + (value ? '开启' : '关闭') + '。';
  announce(status.textContent);
};
button.addEventListener('click', () => set(button.getAttribute('aria-checked') !== 'true'));
`,
    },
    {
      id: 'secondary',
      name: '设置组开关',
      description: '三条独立设置共用同一个开关组件，顶部汇总已开启数量，逐项状态互不影响。',
      structure: '分组标题 + 三行 icon/说明/switch + 汇总；每个开关独立 aria-checked。',
      useWhen: '通知、同步等设置组，PC 设置页与 APP 列表都需要逐项切换并看到整体状态。',
      css: `
.switch-group{display:grid;gap:8px;max-width:600px}
.switch-group-head{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}
.switch-group-head h2{margin:0;font-size:.9rem}
.switch-group-head span{font-family:var(--mono);font-size:.66rem;color:var(--muted)}
.switch-settings{border:1px solid var(--border);border-radius:calc(var(--radius) * .8);background:var(--surface);overflow:hidden}
.setting-row{display:flex;align-items:center;gap:10px;padding:10px 12px;border-bottom:1px solid var(--border)}
.setting-row:last-child{border-bottom:0}
.setting-row .setting-icon{display:grid;place-items:center;width:30px;height:30px;border-radius:8px;background:color-mix(in srgb,var(--accent) 9%,var(--surface));color:var(--accent);flex:none}
.setting-row .setting-copy{display:grid;gap:1px;min-width:0;flex:1}
.setting-row strong{font-size:.8rem;font-weight:590}
.setting-row small{font-size:.68rem;color:var(--muted);line-height:1.35}
.mini-switch{
  position:relative;width:40px;height:24px;flex:none;border:1px solid var(--border);border-radius:999px;
  background:color-mix(in srgb,var(--canvas) 60%,var(--surface));padding:0;transition:background .15s ease,border-color .15s ease;
}
.mini-switch .switch-knob{position:absolute;top:2px;left:2px;width:18px;height:18px;border-radius:999px;background:var(--surface);box-shadow:0 1px 4px -1px rgba(20,30,22,.3);transition:transform .15s ease}
.mini-switch[aria-checked="true"]{background:var(--accent);border-color:var(--accent)}
.mini-switch[aria-checked="true"] .switch-knob{transform:translateX(16px);background:#fff}
`,
      html: () => `<div class="switch-group" data-switch-group>
  <div class="switch-group-head">
    <h2>示例通知设置</h2>
    <span data-switch-summary>0 / 3 已开启</span>
  </div>
  <div class="switch-settings">
    <div class="setting-row">
      <span class="setting-icon" aria-hidden="true">${icon('bell')}</span>
      <span class="setting-copy"><strong id="setting-a">完成提醒</strong><small>示例任务完成时显示页内提示</small></span>
      <button type="button" class="mini-switch" role="switch" aria-checked="true" aria-labelledby="setting-a" data-setting-switch><span class="switch-knob" aria-hidden="true"></span></button>
    </div>
    <div class="setting-row">
      <span class="setting-icon" aria-hidden="true">${icon('clock')}</span>
      <span class="setting-copy"><strong id="setting-b">每周摘要</strong><small>以页内条目汇总示例变化</small></span>
      <button type="button" class="mini-switch" role="switch" aria-checked="false" aria-labelledby="setting-b" data-setting-switch><span class="switch-knob" aria-hidden="true"></span></button>
    </div>
    <div class="setting-row">
      <span class="setting-icon" aria-hidden="true">${icon('lock')}</span>
      <span class="setting-copy"><strong id="setting-c">私密预览</strong><small>预览时隐藏示例中的说明文字</small></span>
      <button type="button" class="mini-switch" role="switch" aria-checked="false" aria-labelledby="setting-c" data-setting-switch><span class="switch-knob" aria-hidden="true"></span></button>
    </div>
  </div>
  <p class="status" data-switch-group-status role="status">1 项通知设置已开启。</p>
</div>`,
      js: `
const switches = $$('[data-setting-switch]');
const summary = $('[data-switch-summary]');
const status = $('[data-switch-group-status]');
const refresh = () => {
  const on = switches.filter((button) => button.getAttribute('aria-checked') === 'true').length;
  summary.textContent = on + ' / ' + switches.length + ' 已开启';
  status.textContent = on + ' 项示例通知设置已开启。';
};
switches.forEach((button) => {
  button.addEventListener('click', () => {
    const value = button.getAttribute('aria-checked') !== 'true';
    button.setAttribute('aria-checked', String(value));
    refresh();
    const labelId = button.getAttribute('aria-labelledby');
    const labelText = labelId ? (document.getElementById(labelId)?.textContent || '通知设置') : '通知设置';
    announce(labelText + (value ? ' 已开启。' : ' 已关闭。'));
  });
});
refresh();
`,
    },
    {
      id: 'expressive',
      name: '大号模式开关',
      description: '大号开关承载沉浸/常规模式，切换后预览区的阅读宽度与背景同步改变。',
      structure: '大号 role=switch 轨道 + 模式说明 + 预览版式；开关状态改写预览的 data-mode。',
      useWhen: '希望把单个模式切换做成视觉主角的 APP 设置或 PC 阅读面板。',
      css: `
.mode-switch-shell{display:grid;gap:12px;max-width:620px}
.mode-switch-top{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
.mode-switch-top h2{margin:0;font-size:.95rem}
.mode-switch{
  display:flex;align-items:center;gap:10px;border:1px solid var(--border);border-radius:999px;
  background:color-mix(in srgb,var(--canvas) 45%,var(--surface));padding:4px 14px 4px 5px;min-height:48px;
  transition:background .16s ease,border-color .16s ease;
}
.mode-switch .mode-track{position:relative;width:58px;height:34px;border-radius:999px;background:color-mix(in srgb,var(--border) 72%,var(--surface));flex:none;transition:background .16s ease}
.mode-switch .mode-knob{
  position:absolute;top:4px;left:4px;width:26px;height:26px;border-radius:999px;background:var(--surface);
  display:grid;place-items:center;color:var(--muted);box-shadow:0 2px 6px -1px rgba(20,30,22,.3);transition:transform .16s ease,color .16s ease;
}
.mode-switch .mode-knob svg{width:14px;height:14px}
.mode-switch[aria-checked="true"]{border-color:var(--accent);background:color-mix(in srgb,var(--accent) 8%,var(--surface))}
.mode-switch[aria-checked="true"] .mode-track{background:var(--accent)}
.mode-switch[aria-checked="true"] .mode-knob{transform:translateX(24px);color:var(--accent)}
.mode-switch .mode-label{font-size:.8rem;font-weight:620;min-width:3.4em}
.mode-preview{
  border:1px solid var(--border);border-radius:calc(var(--radius) * .8);padding:16px;
  background:color-mix(in srgb,var(--canvas) 26%,var(--surface));display:grid;gap:6px;
  transition:background .18s ease,padding .18s ease;
}
.mode-preview[data-mode="immersive"]{background:color-mix(in srgb,var(--accent) 9%,var(--canvas));padding:24px 18px}
.mode-preview .preview-kicker{font-family:var(--mono);font-size:.6rem;color:var(--muted);letter-spacing:.08em;text-transform:uppercase}
.mode-preview h3{margin:0;font-size:.92rem;max-width:30ch}
.mode-preview p{margin:0;font-size:.76rem;color:var(--muted);max-width:52ch;line-height:1.55}
.mode-preview .preview-line{height:1px;background:var(--border);margin:4px 0}
@media (max-width: 380px){.mode-switch-top{align-items:flex-start}.mode-switch{width:100%;justify-content:space-between}}
`,
      html: () => `<div class="mode-switch-shell" data-mode-shell>
  <div class="mode-switch-top">
    <div>
      <p class="kicker" style="margin:0">阅读模式</p>
      <h2 id="mode-switch-label">沉浸预览</h2>
    </div>
    <button type="button" class="mode-switch" role="switch" aria-checked="false" aria-labelledby="mode-switch-label" data-mode-switch>
      <span class="mode-track" aria-hidden="true"><span class="mode-knob">${icon('eye', 'icon')}</span></span>
      <span class="mode-label" data-mode-label>常规</span>
    </button>
  </div>
  <div class="mode-preview" data-mode-preview data-mode="normal" aria-live="polite">
    <span class="preview-kicker">示例阅读区</span>
    <h3>把正文放在更安静的空间里</h3>
    <p>切换开关会改变这个预览区的留白与背景，让模式差异可被直接看见，而不是只改一个标签。</p>
    <span class="preview-line" aria-hidden="true"></span>
    <p>所有状态只保留在当前页面。</p>
  </div>
  <p class="status" data-mode-status role="status">当前为常规模式。</p>
</div>`,
      js: `
const button = $('[data-mode-switch]');
const preview = $('[data-mode-preview]');
const label = $('[data-mode-label]');
const status = $('[data-mode-status]');
const set = (value) => {
  button.setAttribute('aria-checked', String(value));
  preview.setAttribute('data-mode', value ? 'immersive' : 'normal');
  label.textContent = value ? '沉浸' : '常规';
  status.textContent = value ? '当前为沉浸模式，预览留白增大。' : '当前为常规模式。';
  announce(status.textContent);
};
button.addEventListener('click', () => set(button.getAttribute('aria-checked') !== 'true'));
`,
    },
  ],
});

/* ------------------------------------------------------------------ *
 * select
 * ------------------------------------------------------------------ */
defineComponent({
  id: 'select',
  label: '选择器',
  variants: [
    {
      id: 'primary',
      name: '原生下拉',
      description: '保留原生 select 与系统弹出层，外层只加标签、说明和自绘箭头。',
      structure: '标签 + 原生 select + 换行说明 + 当前值状态；不拦截键盘，不改变选项语义。',
      useWhen: '常规单选设置，希望使用系统级弹层并获得最稳妥的键盘与读屏行为。',
      css: `
.native-select-shell{display:grid;gap:9px;max-width:500px}
.select-wrap{position:relative;display:flex;align-items:center}
.select-wrap select{appearance:none;padding-right:38px}
.select-wrap .select-chevron{position:absolute;right:11px;top:50%;transform:translateY(-50%);color:var(--muted);pointer-events:none}
.select-readout{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
`,
      html: () => `<div class="native-select-shell" data-select-primary>
  <div class="field">
    <label class="label" for="select-native">示例排序方式</label>
    <div class="select-wrap">
      <select class="select" id="select-native" data-select-native aria-describedby="select-native-hint">
        <option value="按最近更新">按最近更新</option>
        <option value="按名称">按名称</option>
        <option value="按示例数量">按示例数量</option>
      </select>
      <span class="select-chevron" aria-hidden="true">${icon('chevronDown', 'icon icon--sm')}</span>
    </div>
    <p class="hint" id="select-native-hint">使用系统弹出层，方向键可直接切换。</p>
  </div>
  <div class="select-readout">
    <span class="chip" data-select-chip>按最近更新</span>
    <p class="status" data-select-status role="status">当前按最近更新排序。</p>
  </div>
</div>`,
      js: `
const select = $('[data-select-native]');
const chip = $('[data-select-chip]');
const status = $('[data-select-status]');
select.addEventListener('change', () => {
  chip.textContent = select.value;
  status.textContent = '当前排序：' + select.value + '。';
  announce(status.textContent);
});
`,
    },
    {
      id: 'secondary',
      name: '多选清单',
      description: '原生多选列表一次展示所有选项，选中的标签回填到下方可移除清单。',
      structure: 'label + select multiple listbox + 选中标签带移除按钮 + 清空动作；保留 Ctrl/Command 多选。',
      useWhen: '需要同时查看全部选项并组合多个值的 PC 设置或筛选面板。',
      css: `
.multi-select-shell{display:grid;gap:10px;max-width:560px}
.multi-select{
  width:100%;border:1px solid var(--border);border-radius:calc(var(--radius) * .62);
  background:color-mix(in srgb,var(--surface) 92%,var(--canvas));padding:4px;min-height:132px;
  font-size:.82rem;
}
.multi-select option{padding:7px 9px;border-radius:6px}
.multi-select option:checked{background:color-mix(in srgb,var(--accent) 16%,var(--surface));color:var(--text)}
.selected-chips{display:flex;flex-wrap:wrap;gap:5px;min-height:30px}
.selected-chip{
  display:inline-flex;align-items:center;gap:4px;padding:3px 5px 3px 8px;
  border:1px solid var(--border);border-radius:999px;background:var(--surface);font-size:.72rem;
}
.selected-chip button{display:grid;place-items:center;width:20px;height:20px;border:0;border-radius:999px;background:transparent;color:var(--muted)}
.selected-chip button:hover{background:color-mix(in srgb,var(--accent) 10%,transparent);color:var(--text)}
.multi-select-foot{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
`,
      html: () => `<div class="multi-select-shell" data-multiselect>
  <div class="field">
    <label class="label" for="select-multi">选择示例标签（可多选）</label>
    <select class="multi-select" id="select-multi" data-select-multi multiple size="4" aria-describedby="multi-hint">
      <option value="示例标签 A" selected>示例标签 A</option>
      <option value="示例标签 B">示例标签 B</option>
      <option value="示例标签 C">示例标签 C</option>
      <option value="示例标签 D">示例标签 D</option>
    </select>
    <p class="hint" id="multi-hint">桌面端按住 Ctrl 或 Command 可多选；APP 上可逐项点选。</p>
  </div>
  <div class="selected-chips" data-multi-chips aria-label="已选标签"></div>
  <div class="multi-select-foot">
    <p class="status" data-multi-status role="status">已选 1 个示例标签。</p>
    <button type="button" class="btn btn--sm" data-multi-clear>清空标签</button>
  </div>
</div>`,
      js: `
const select = $('[data-select-multi]');
const chips = $('[data-multi-chips]');
const status = $('[data-multi-status]');
const refresh = () => {
  const values = Array.from(select.selectedOptions).map((option) => option.value);
  chips.textContent = '';
  values.forEach((value) => {
    const chip = document.createElement('span');
    chip.className = 'selected-chip';
    chip.textContent = value;
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.setAttribute('aria-label', '移除' + value);
    remove.innerHTML = '<svg class="icon icon--sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg>';
    remove.addEventListener('click', () => {
      Array.from(select.options).forEach((option) => {
        if (option.value === value) option.selected = false;
      });
      refresh();
      announce(value + ' 已移除。');
    });
    chip.append(remove);
    chips.append(chip);
  });
  status.textContent = '已选 ' + values.length + ' 个示例标签。';
};
select.addEventListener('change', () => {
  refresh();
  announce(status.textContent);
});
$('[data-multi-clear]').addEventListener('click', () => {
  Array.from(select.options).forEach((option) => { option.selected = false; });
  refresh();
  announce('已清空示例标签。');
});
refresh();
`,
    },
    {
      id: 'expressive',
      name: '弹出列表框',
      description: '按钮触发自绘列表框，选项带有补充说明，方向键、Home、End 与 Esc 都能操作。',
      structure: 'trigger button + role=listbox 选项（可聚焦）+ 选中值回写；按钮暴露 aria-expanded 与 aria-controls。',
      useWhen: '需要为选项补充一句说明、且希望弹层外观与页面设计统一的 PC/APP 选择器。',
      css: `
.pop-select{position:relative;display:grid;gap:8px;max-width:500px}
.pop-select-label{font-size:.82rem;font-weight:600}
.pop-trigger{
  display:flex;align-items:center;justify-content:space-between;gap:10px;width:100%;
  min-height:44px;padding:0 12px;border:1px solid var(--border);border-radius:calc(var(--radius) * .62);
  background:color-mix(in srgb,var(--surface) 92%,var(--canvas));color:var(--text);font-size:.86rem;text-align:left;
}
.pop-trigger:hover{border-color:color-mix(in srgb,var(--accent) 30%,var(--border))}
.pop-trigger .icon{color:var(--muted);transition:transform .14s ease}
.pop-trigger[aria-expanded="true"] .icon{transform:rotate(180deg)}
.pop-list{
  position:absolute;z-index:5;top:calc(100% + 5px);left:0;right:0;margin:0;padding:4px;
  list-style:none;border:1px solid var(--border);border-radius:calc(var(--radius) * .7);
  background:var(--surface);box-shadow:0 22px 45px -24px rgba(20,30,22,.45);
}
.pop-option{
  display:grid;grid-template-columns:1fr auto;gap:1px 8px;align-items:center;
  padding:8px 9px;border-radius:7px;cursor:pointer;font-size:.8rem;
}
.pop-option small{grid-column:1;font-size:.67rem;color:var(--muted);line-height:1.35}
.pop-option .option-check{grid-column:2;grid-row:1 / span 2;color:transparent}
.pop-option:hover,.pop-option.is-active{background:color-mix(in srgb,var(--accent) 8%,var(--surface))}
.pop-option[aria-selected="true"]{color:var(--accent);font-weight:600}
.pop-option[aria-selected="true"] .option-check{color:var(--accent)}
.pop-option:focus-visible{outline:var(--focus);outline-offset:-1px}
.pop-select .status{font-size:.72rem}
`,
      html: () => `<div class="pop-select" data-pop-select>
  <span class="pop-select-label" id="pop-select-label">示例方案</span>
  <button type="button" class="pop-trigger" data-pop-trigger aria-haspopup="listbox" aria-expanded="false" aria-controls="pop-select-list" aria-labelledby="pop-select-label pop-select-value">
    <span id="pop-select-value" data-pop-value>标准方案</span>
    ${icon('chevronDown', 'icon icon--sm')}
  </button>
  <ul class="pop-list" id="pop-select-list" role="listbox" data-pop-list aria-labelledby="pop-select-label" hidden>
    <li class="pop-option" role="option" tabindex="-1" data-pop-option data-value="标准方案" aria-selected="true">标准方案<span class="option-check" aria-hidden="true">${icon('check', 'icon icon--sm')}</span><small>均衡的信息密度</small></li>
    <li class="pop-option" role="option" tabindex="-1" data-pop-option data-value="紧凑方案" aria-selected="false">紧凑方案<span class="option-check" aria-hidden="true">${icon('check', 'icon icon--sm')}</span><small>减少留白，适合熟练用户</small></li>
    <li class="pop-option" role="option" tabindex="-1" data-pop-option data-value="宽松方案" aria-selected="false">宽松方案<span class="option-check" aria-hidden="true">${icon('check', 'icon icon--sm')}</span><small>增大节奏，适合触控阅读</small></li>
  </ul>
  <p class="status" data-pop-status role="status">当前选择：标准方案。</p>
</div>`,
      js: `
const trigger = $('[data-pop-trigger]');
const list = $('[data-pop-list]');
const value = $('[data-pop-value]');
const status = $('[data-pop-status]');
const options = $$('[data-pop-option]');
let active = 0;
const visible = () => options;
const setActive = (index) => {
  active = Math.max(0, Math.min(options.length - 1, index));
  options.forEach((option, i) => option.classList.toggle('is-active', i === active));
  options[active].focus();
};
const open = () => {
  list.hidden = false;
  trigger.setAttribute('aria-expanded', 'true');
  setActive(options.findIndex((option) => option.getAttribute('aria-selected') === 'true'));
};
const close = () => {
  list.hidden = true;
  trigger.setAttribute('aria-expanded', 'false');
  trigger.focus();
};
const choose = (option) => {
  options.forEach((entry) => entry.setAttribute('aria-selected', String(entry === option)));
  value.textContent = option.getAttribute('data-value');
  status.textContent = '当前选择：' + option.getAttribute('data-value') + '。';
  announce(status.textContent);
  close();
};
trigger.addEventListener('click', () => {
  if (list.hidden) open(); else close();
});
trigger.addEventListener('keydown', (event) => {
  if (event.key === 'ArrowDown' || event.key === 'Enter' || event.key === ' ') {
    event.preventDefault();
    open();
  }
});
options.forEach((option, index) => {
  option.addEventListener('click', () => choose(option));
  option.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowDown') { event.preventDefault(); setActive(index + 1); }
    if (event.key === 'ArrowUp') { event.preventDefault(); setActive(index - 1); }
    if (event.key === 'Home') { event.preventDefault(); setActive(0); }
    if (event.key === 'End') { event.preventDefault(); setActive(options.length - 1); }
    if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); choose(option); }
    if (event.key === 'Escape') { event.preventDefault(); close(); }
  });
});
document.addEventListener('click', (event) => {
  if (!list.hidden && !event.target.closest('[data-pop-select]')) close();
});
`,
    },
  ],
});

/* ------------------------------------------------------------------ *
 * combobox
 * ------------------------------------------------------------------ */
defineComponent({
  id: 'combobox',
  label: '组合框',
  variants: [
    {
      id: 'primary',
      name: '过滤组合框',
      description: '输入即过滤候选条目，方向键移动活动项，Enter 选中并把结果写回输入框。',
      structure: 'role=combobox 输入 + 过滤 listbox + 状态；aria-expanded 与 aria-activedescendant 同步。',
      useWhen: '候选较多、用户知道部分关键词的 PC 检索选择；也适合 APP 的轻量自动补全。',
      css: `
.combo-field{position:relative;display:grid;gap:6px;max-width:520px}
.combo-input-wrap{position:relative;display:flex;align-items:center}
.combo-input-wrap .icon{position:absolute;left:10px;color:var(--muted);pointer-events:none}
.combo-input-wrap .input{padding-left:34px}
.combo-list{
  position:absolute;z-index:6;top:calc(100% + 4px);left:0;right:0;margin:0;padding:4px;
  list-style:none;max-height:196px;overflow:auto;border:1px solid var(--border);
  border-radius:calc(var(--radius) * .65);background:var(--surface);box-shadow:0 18px 36px -22px rgba(20,30,22,.45);
}
.combo-option{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 9px;border-radius:6px;font-size:.8rem;cursor:pointer}
.combo-option small{font-size:.66rem;color:var(--muted)}
.combo-option:hover,.combo-option[data-active="true"]{background:color-mix(in srgb,var(--accent) 9%,var(--surface))}
.combo-empty{padding:9px;color:var(--muted);font-size:.74rem}
.combo-field .status{font-size:.72rem}
`,
      html: () => `<div class="combo-field" data-combo-primary>
  <label class="label" for="combo-input">示例条目</label>
  <div class="combo-input-wrap">
    ${icon('search', 'icon icon--sm')}
    <input class="input" id="combo-input" data-combo-input type="text" role="combobox" aria-expanded="false" aria-controls="combo-list" aria-autocomplete="list" autocomplete="off" placeholder="输入关键词过滤示例" aria-describedby="combo-hint">
  </div>
  <ul class="combo-list" id="combo-list" data-combo-list role="listbox" aria-label="示例条目候选" hidden>
    <li class="combo-option" role="option" data-combo-option data-value="示例 A" id="combo-opt-1">示例 A <small>结构条目</small></li>
    <li class="combo-option" role="option" data-combo-option data-value="示例 B" id="combo-opt-2">示例 B <small>资料合集</small></li>
    <li class="combo-option" role="option" data-combo-option data-value="示例 C" id="combo-opt-3">示例 C <small>参数草案</small></li>
    <li class="combo-option" role="option" data-combo-option data-value="示例 D" id="combo-opt-4">示例 D <small>状态记录</small></li>
  </ul>
  <p class="hint" id="combo-hint">输入“示例 B”可过滤；按 ↓ 选择、Enter 确认、Esc 关闭。</p>
  <p class="status" data-combo-status role="status">尚未选择示例条目。</p>
</div>`,
      js: `
const input = $('[data-combo-input]');
const list = $('[data-combo-list]');
const status = $('[data-combo-status]');
const options = $$('[data-combo-option]');
let active = -1;
const visibleOptions = () => options.filter((option) => !option.hidden);
const setExpanded = (open) => {
  input.setAttribute('aria-expanded', String(open));
  list.hidden = !open;
  if (!open) input.removeAttribute('aria-activedescendant');
};
const filter = () => {
  const query = input.value.trim().toLowerCase();
  options.forEach((option) => {
    option.hidden = Boolean(query) && !option.textContent.toLowerCase().includes(query);
  });
  const visible = visibleOptions();
  active = visible.length ? 0 : -1;
  visible.forEach((option, index) => option.setAttribute('data-active', String(index === active)));
  if (visible.length) {
    input.setAttribute('aria-activedescendant', visible[0].id);
    setExpanded(true);
  } else {
    setExpanded(false);
  }
};
const choose = (option) => {
  input.value = option.getAttribute('data-value');
  options.forEach((entry) => entry.setAttribute('aria-selected', String(entry === option)));
  setExpanded(false);
  status.textContent = '已选择 ' + input.value + '。';
  announce(status.textContent);
};
input.addEventListener('input', filter);
input.addEventListener('focus', () => {
  if (input.value.trim() && visibleOptions().length) setExpanded(true);
});
input.addEventListener('keydown', (event) => {
  const visible = visibleOptions();
  if (event.key === 'ArrowDown') {
    event.preventDefault();
    if (list.hidden && visible.length) { setExpanded(true); active = 0; }
    else active = Math.min(visible.length - 1, active + 1);
    visible.forEach((option, index) => option.setAttribute('data-active', String(index === active)));
    if (visible[active]) input.setAttribute('aria-activedescendant', visible[active].id);
  } else if (event.key === 'ArrowUp') {
    event.preventDefault();
    active = Math.max(0, active - 1);
    visible.forEach((option, index) => option.setAttribute('data-active', String(index === active)));
    if (visible[active]) input.setAttribute('aria-activedescendant', visible[active].id);
  } else if (event.key === 'Enter') {
    event.preventDefault();
    if (!list.hidden && visible[active]) choose(visible[active]);
  } else if (event.key === 'Escape') {
    if (!list.hidden) { event.preventDefault(); setExpanded(false); }
  }
});
options.forEach((option) => option.addEventListener('mousedown', (event) => {
  event.preventDefault();
  choose(option);
}));
document.addEventListener('click', (event) => {
  if (!event.target.closest('[data-combo-primary]')) setExpanded(false);
});
`,
    },
    {
      id: 'secondary',
      name: '多选标记',
      description: '已选项变成可移除标记，输入继续过滤并追加新的示例标签，支持多选语义。',
      structure: '标记容器 + combobox 输入 + 可多选 listbox；每个标记都有独立移除按钮。',
      useWhen: '需要组合多个筛选标签或收件人的 APP 输入区，同时保留可搜索候选。',
      css: `
.token-combo{position:relative;display:grid;gap:6px;max-width:560px}
.token-box{
  display:flex;align-items:center;flex-wrap:wrap;gap:4px;min-height:46px;padding:5px 8px;
  border:1px solid var(--border);border-radius:calc(var(--radius) * .62);
  background:color-mix(in srgb,var(--surface) 92%,var(--canvas));
}
.token-box:focus-within{outline:var(--focus);outline-offset:2px;border-color:transparent}
.token{
  display:inline-flex;align-items:center;gap:2px;padding:3px 4px 3px 8px;border-radius:999px;
  background:color-mix(in srgb,var(--accent) 11%,var(--surface));color:var(--text);
  font-size:.72rem;border:1px solid color-mix(in srgb,var(--accent) 18%,var(--border));
}
.token button{display:grid;place-items:center;width:19px;height:19px;border:0;border-radius:999px;background:transparent;color:var(--muted)}
.token button:hover{background:color-mix(in srgb,var(--accent) 16%,var(--surface));color:var(--text)}
.token-input{flex:1;min-width:120px;border:0;background:transparent;padding:4px;min-height:30px;outline:none;font-size:.8rem}
.token-list{
  position:absolute;z-index:6;top:calc(100% + 4px);left:0;right:0;width:100%;padding:4px;list-style:none;
  border:1px solid var(--border);border-radius:calc(var(--radius) * .65);background:var(--surface);
  box-shadow:0 18px 36px -22px rgba(20,30,22,.45);
}
.token-option{padding:7px 9px;border-radius:6px;font-size:.78rem;cursor:pointer}
.token-option:hover,.token-option[data-active="true"]{background:color-mix(in srgb,var(--accent) 9%,var(--surface))}
.token-option[aria-selected="true"]{color:var(--accent);font-weight:600}
`,
      html: () => `<div class="token-combo" data-token-combo>
  <span class="label" id="token-label">示例标签</span>
  <div class="token-box" data-token-box>
    <input class="token-input" data-token-input type="text" role="combobox" aria-labelledby="token-label" aria-expanded="false" aria-controls="token-list" aria-autocomplete="list" autocomplete="off" placeholder="添加示例标签">
  </div>
  <ul class="token-list" id="token-list" data-token-list role="listbox" aria-label="示例标签候选" aria-multiselectable="true" hidden>
    <li class="token-option" role="option" data-token-option data-value="示例标签 A" aria-selected="false">示例标签 A</li>
    <li class="token-option" role="option" data-token-option data-value="示例标签 B" aria-selected="false">示例标签 B</li>
    <li class="token-option" role="option" data-token-option data-value="示例标签 C" aria-selected="false">示例标签 C</li>
  </ul>
  <p class="status" data-token-status role="status">尚未添加标签。</p>
</div>`,
      js: `
const input = $('[data-token-input]');
const box = $('[data-token-box]');
const list = $('[data-token-list]');
const status = $('[data-token-status]');
const options = $$('[data-token-option]');
const selected = new Set();
let active = 0;
const normalize = (value) => value.trim();
const renderChips = () => {
  $$('.token', box).forEach((chip) => chip.remove());
  [...selected].reverse().forEach((value) => {
    const chip = document.createElement('span');
    chip.className = 'token';
    chip.append(document.createTextNode(value));
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.setAttribute('aria-label', '移除' + value);
    remove.innerHTML = '<svg class="icon icon--sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg>';
    remove.addEventListener('click', () => {
      selected.delete(value);
      renderChips();
      updateStatus();
      announce(value + ' 已移除。');
    });
    chip.append(remove);
    box.insertBefore(chip, input);
  });
  options.forEach((option) => option.setAttribute('aria-selected', String(selected.has(option.getAttribute('data-value')))));
};
const updateStatus = () => {
  status.textContent = selected.size ? '已添加 ' + selected.size + ' 个示例标签：' + [...selected].join('、') + '。' : '尚未添加标签。';
};
const setExpanded = (open) => {
  input.setAttribute('aria-expanded', String(open));
  list.hidden = !open;
  if (!open) input.removeAttribute('aria-activedescendant');
};
const filter = () => {
  const query = normalize(input.value).toLowerCase();
  options.forEach((option) => {
    option.hidden = Boolean(query) && !option.textContent.toLowerCase().includes(query);
  });
  const visible = options.filter((option) => !option.hidden);
  active = 0;
  visible.forEach((option, i) => option.setAttribute('data-active', String(i === active)));
  setExpanded(visible.length > 0);
  if (visible[0]) input.setAttribute('aria-activedescendant', visible[0].id || '');
};
const add = (option) => {
  selected.add(option.getAttribute('data-value'));
  input.value = '';
  input.focus();
  renderChips();
  updateStatus();
  setExpanded(false);
  announce(option.getAttribute('data-value') + ' 已添加。');
};
input.addEventListener('input', filter);
input.addEventListener('keydown', (event) => {
  const visible = options.filter((option) => !option.hidden);
  if (event.key === 'ArrowDown') {
    event.preventDefault();
    active = Math.min(visible.length - 1, active + 1);
    visible.forEach((option, i) => option.setAttribute('data-active', String(i === active)));
  } else if (event.key === 'ArrowUp') {
    event.preventDefault();
    active = Math.max(0, active - 1);
    visible.forEach((option, i) => option.setAttribute('data-active', String(i === active)));
  } else if (event.key === 'Enter') {
    event.preventDefault();
    if (!list.hidden && visible[active]) add(visible[active]);
  } else if (event.key === 'Escape') {
    setExpanded(false);
  } else if (event.key === 'Backspace' && !input.value && selected.size) {
    const last = [...selected].at(-1);
    selected.delete(last);
    renderChips();
    updateStatus();
  }
});
options.forEach((option) => option.addEventListener('mousedown', (event) => {
  event.preventDefault();
  add(option);
}));
renderChips();
`,
    },
    {
      id: 'expressive',
      name: '命令面板',
      description: '带分组标题与快捷键提示的搜索面板，过滤、移动和高亮在同一个浮层内完成。',
      structure: '搜索输入 + 分组 listbox + kbd 提示 + 执行状态；适用于键盘优先的 PC 命令入口。',
      useWhen: '桌面工作台需要快速跳转或触发动作，用输入过滤代替逐级菜单。',
      css: `
.command-panel{max-width:560px;border:1px solid var(--border);border-radius:calc(var(--radius) * .9);background:var(--surface);overflow:hidden}
.command-search{display:flex;align-items:center;gap:8px;padding:10px 12px;border-bottom:1px solid var(--border)}
.command-search .icon{color:var(--muted);flex:none}
.command-input{flex:1;min-width:0;border:0;background:transparent;outline:none;font-size:.86rem;min-height:28px}
.command-results{padding:5px;max-height:220px;overflow:auto}
.command-group-label{padding:5px 8px 3px;font-family:var(--mono);font-size:.6rem;letter-spacing:.08em;text-transform:uppercase;color:var(--muted)}
.command-option{
  display:flex;align-items:center;gap:8px;padding:7px 8px;border-radius:7px;
  font-size:.79rem;cursor:pointer;
}
.command-option:hover,.command-option[data-active="true"]{background:color-mix(in srgb,var(--accent) 9%,var(--surface))}
.command-option .command-icon{display:grid;place-items:center;width:24px;height:24px;border-radius:6px;background:color-mix(in srgb,var(--accent) 8%,var(--surface));color:var(--accent);flex:none}
.command-option span:nth-child(2){flex:1;min-width:0}
.command-option kbd{
  font-family:var(--mono);font-size:.58rem;color:var(--muted);border:1px solid var(--border);
  border-radius:4px;padding:1px 4px;background:color-mix(in srgb,var(--canvas) 45%,var(--surface));
}
.command-empty{padding:12px 8px;color:var(--muted);font-size:.75rem}
.command-foot{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:7px 12px;border-top:1px solid var(--border);font-size:.68rem;color:var(--muted)}
.command-foot kbd{font-family:var(--mono);font-size:.6rem;border:1px solid var(--border);border-radius:4px;padding:0 3px}
`,
      html: () => `<div class="command-panel" data-command-panel>
  <div class="command-search">
    ${icon('search', 'icon')}
    <label class="sr-only" for="command-input">搜索示例命令</label>
    <input class="command-input" id="command-input" data-command-input type="text" role="combobox" aria-expanded="true" aria-controls="command-results" aria-autocomplete="list" autocomplete="off" placeholder="输入以过滤示例命令">
    <kbd>ESC</kbd>
  </div>
  <div class="command-results" id="command-results" data-command-results role="listbox" aria-label="示例命令">
    <p class="command-group-label">导航</p>
    <div class="command-option" role="option" data-command-option data-value="打开概览" data-active="true" tabindex="-1">
      <span class="command-icon" aria-hidden="true">${icon('grid', 'icon icon--sm')}</span><span>打开示例概览</span><kbd>G</kbd>
    </div>
    <div class="command-option" role="option" data-command-option data-value="查看资料" tabindex="-1">
      <span class="command-icon" aria-hidden="true">${icon('folder', 'icon icon--sm')}</span><span>查看示例资料</span><kbd>L</kbd>
    </div>
    <p class="command-group-label">动作</p>
    <div class="command-option" role="option" data-command-option data-value="新增条目" tabindex="-1">
      <span class="command-icon" aria-hidden="true">${icon('plus', 'icon icon--sm')}</span><span>新增示例条目</span><kbd>N</kbd>
    </div>
    <div class="command-option" role="option" data-command-option data-value="调整视图" tabindex="-1">
      <span class="command-icon" aria-hidden="true">${icon('sliders', 'icon icon--sm')}</span><span>调整示例视图</span><kbd>V</kbd>
    </div>
    <p class="command-empty" data-command-empty hidden>没有匹配的示例命令。</p>
  </div>
  <div class="command-foot"><span data-command-status role="status">输入过滤，↑↓ 移动，Enter 执行。</span><span><kbd>↑</kbd><kbd>↓</kbd> 移动</span></div>
</div>`,
      js: `
const input = $('[data-command-input]');
const results = $('[data-command-results]');
const empty = $('[data-command-empty]');
const status = $('[data-command-status]');
const options = $$('[data-command-option]');
let active = 0;
const visible = () => options.filter((option) => !option.hidden);
const paint = () => {
  const list = visible();
  list.forEach((option, index) => option.setAttribute('data-active', String(index === active)));
  options.forEach((option) => option.setAttribute('aria-selected', String(!option.hidden && option === list[active])));
};
const filter = () => {
  const query = input.value.trim().toLowerCase();
  options.forEach((option) => {
    option.hidden = Boolean(query) && !option.textContent.toLowerCase().includes(query);
  });
  active = 0;
  empty.hidden = visible().length > 0;
  paint();
};
const execute = (option) => {
  status.textContent = '已执行示例命令：' + option.getAttribute('data-value') + '（仅当前页面）。';
  announce(status.textContent);
};
input.addEventListener('input', filter);
input.addEventListener('keydown', (event) => {
  const list = visible();
  if (event.key === 'ArrowDown') {
    event.preventDefault();
    active = Math.min(list.length - 1, active + 1);
    paint();
  } else if (event.key === 'ArrowUp') {
    event.preventDefault();
    active = Math.max(0, active - 1);
    paint();
  } else if (event.key === 'Enter') {
    event.preventDefault();
    if (list[active]) execute(list[active]);
  } else if (event.key === 'Escape') {
    event.preventDefault();
    input.value = '';
    filter();
    status.textContent = '搜索已清空。';
  }
});
options.forEach((option, index) => {
  option.addEventListener('mouseenter', () => { active = visible().indexOf(option); paint(); });
  option.addEventListener('click', () => execute(option));
});
paint();
`,
    },
  ],
});

/* ------------------------------------------------------------------ *
 * textarea
 * ------------------------------------------------------------------ */
defineComponent({
  id: 'textarea',
  label: '多行文本',
  variants: [
    {
      id: 'primary',
      name: '自适应文本',
      description: '输入多少就长多高，避免多行说明在小屏内出现内部滚动条。',
      structure: '标签 + 自动增高 textarea + 提示；高度由 scrollHeight 驱动，不改变原生编辑行为。',
      useWhen: '反馈、备注等长度不定的输入，PC 与 APP 都希望文本始终完整可见。',
      css: `
.autosize-shell{display:grid;gap:7px;max-width:560px}
.autosize-shell .textarea{min-height:64px;resize:none;overflow:hidden;line-height:1.55}
.autosize-meta{display:flex;justify-content:space-between;gap:8px;color:var(--muted);font-size:.7rem}
`,
      html: () => `<div class="autosize-shell">
  <label class="label" for="textarea-autosize">示例说明</label>
  <textarea class="textarea" id="textarea-autosize" data-textarea-autosize rows="2" placeholder="输入文字，文本框会随内容增高" aria-describedby="autosize-hint"></textarea>
  <div class="autosize-meta"><span class="hint" id="autosize-hint">不会出现内部滚动条。</span><span data-autosize-count>0 字</span></div>
</div>`,
      js: `
const area = $('[data-textarea-autosize]');
const count = $('[data-autosize-count]');
const resize = () => {
  area.style.height = 'auto';
  area.style.height = area.scrollHeight + 'px';
  count.textContent = area.value.length + ' 字';
};
area.addEventListener('input', resize);
resize();
`,
    },
    {
      id: 'secondary',
      name: '计数文本',
      description: '多行备注带明确上限、剩余字数和提交动作，超限状态一眼可见。',
      structure: 'textarea + 实时计数 output + 额度条 + 提交；额度条只表达剩余空间。',
      useWhen: '需要限制反馈长度并给出明确提交反馈的 APP 表单与 PC 弹层。',
      css: `
.count-textarea-shell{display:grid;gap:9px;max-width:560px}
.count-textarea-head{display:flex;justify-content:space-between;gap:8px;align-items:end}
.count-textarea-head output{font-family:var(--mono);font-size:.68rem;color:var(--muted)}
.count-textarea-shell .textarea{min-height:96px}
.textarea-quota{height:4px;border-radius:999px;background:color-mix(in srgb,var(--border) 72%,transparent);overflow:hidden}
.textarea-quota span{display:block;height:100%;width:0;background:var(--accent);border-radius:inherit;transition:width .14s ease}
.textarea-quota[data-full="true"] span{background:#a45a32}
.count-textarea-foot{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
`,
      html: () => `<form class="count-textarea-shell" data-textarea-form novalidate>
  <div class="count-textarea-head">
    <label class="label" for="textarea-count">示例备注</label>
    <output for="textarea-count" data-textarea-count aria-live="polite">0 / 120</output>
  </div>
  <textarea class="textarea" id="textarea-count" data-textarea-count-input maxlength="120" rows="4" placeholder="最多 120 字；输入时实时计数" aria-describedby="textarea-count-hint"></textarea>
  <div class="textarea-quota" data-textarea-quota aria-hidden="true"><span></span></div>
  <p class="hint" id="textarea-count-hint">备注只保留在当前页面，不会提交到服务器。</p>
  <div class="count-textarea-foot">
    <button type="submit" class="btn btn--solid">提交备注</button>
    <p class="status" data-textarea-count-status role="status">尚未输入备注。</p>
  </div>
</form>`,
      js: `
const form = $('[data-textarea-form]');
const area = $('[data-textarea-count-input]');
const output = $('[data-textarea-count]');
const quota = $('[data-textarea-quota]');
const status = $('[data-textarea-count-status]');
const max = 120;
const update = () => {
  output.textContent = area.value.length + ' / ' + max;
  quota.querySelector('span').style.width = Math.min(100, (area.value.length / max) * 100) + '%';
  quota.setAttribute('data-full', String(area.value.length >= max));
};
area.addEventListener('input', update);
form.addEventListener('submit', (event) => {
  event.preventDefault();
  if (!area.value.trim()) {
    status.textContent = '请先输入示例备注。';
    area.focus();
    return;
  }
  status.textContent = '已接收 ' + area.value.length + ' 个字符的示例备注（仅当前页面）。';
  announce(status.textContent);
});
update();
`,
    },
    {
      id: 'expressive',
      name: '编辑预览',
      description: '左侧输入原始文本，右侧同步显示只读预览与字数，形成并排的写作核对视图。',
      structure: '双栏编辑/预览 grid + 安全 textContent 渲染 + 字数；窄屏自动上下排列。',
      useWhen: 'PC 上需要边写边看排版，APP 上则希望输入与结果保持同一页面。',
      css: `
.textarea-split{display:grid;grid-template-columns:1fr 1fr;gap:10px;max-width:720px;min-width:0}
.textarea-edit{display:grid;gap:6px;min-width:0}
.textarea-edit .textarea{min-height:150px}
.textarea-preview{
  border:1px solid var(--border);border-radius:calc(var(--radius) * .7);
  background:color-mix(in srgb,var(--canvas) 28%,var(--surface));padding:12px;
  display:grid;gap:6px;align-content:start;min-width:0;
}
.textarea-preview .preview-label{font-family:var(--mono);font-size:.6rem;letter-spacing:.08em;text-transform:uppercase;color:var(--muted)}
.textarea-preview p{margin:0;font-size:.84rem;line-height:1.65;white-space:pre-wrap;overflow-wrap:anywhere;color:var(--text)}
.textarea-preview p:empty::before{content:"预览会出现在这里";color:var(--muted)}
.textarea-preview .preview-count{font-size:.68rem;color:var(--muted)}
@media (max-width: 560px){.textarea-split{grid-template-columns:1fr}}
`,
      html: () => `<div class="textarea-split">
  <div class="textarea-edit">
    <label class="label" for="textarea-preview-src">示例草稿</label>
    <textarea class="textarea" id="textarea-preview-src" data-textarea-preview-src rows="5" placeholder="输入几行示例文字，右侧同步预览" aria-describedby="textarea-preview-hint"></textarea>
    <p class="hint" id="textarea-preview-hint">预览使用纯文本，不会执行输入中的标签或脚本。</p>
  </div>
  <aside class="textarea-preview" aria-label="示例草稿预览">
    <span class="preview-label">只读预览</span>
    <p data-textarea-preview-text></p>
    <span class="preview-count" data-textarea-preview-count>0 字</span>
  </aside>
</div>`,
      js: `
const source = $('[data-textarea-preview-src]');
const target = $('[data-textarea-preview-text]');
const count = $('[data-textarea-preview-count]');
const update = () => {
  target.textContent = source.value;
  count.textContent = source.value.length + ' 字';
};
source.addEventListener('input', update);
update();
`,
    },
  ],
});

/* ------------------------------------------------------------------ *
 * slider
 * ------------------------------------------------------------------ */
defineComponent({
  id: 'slider',
  label: '滑块',
  variants: [
    {
      id: 'primary',
      name: '单值滑块',
      description: '一个原生 range 控制单值，轨道填充与数字输出同步，方向键可细调。',
      structure: '标签 + 单 range + 大号输出 + 轴向刻度；填充由 CSS 变量驱动的渐变层呈现。',
      useWhen: '亮度、强度等连续单值调整，PC 精确输入与 APP 触控拖动都适用。',
      css: `
.single-slider{display:grid;gap:10px;max-width:560px}
.slider-head{display:flex;align-items:end;justify-content:space-between;gap:10px}
.slider-head output{font-family:var(--mono);font-size:1.35rem;line-height:1;color:var(--accent);font-weight:600}
.range-single{
  --fill:42%;
  appearance:none;width:100%;height:30px;background:transparent;margin:0;
}
.range-single::-webkit-slider-runnable-track{
  height:6px;border-radius:999px;
  background:linear-gradient(90deg,var(--accent) var(--fill),color-mix(in srgb,var(--border) 78%,transparent) var(--fill));
}
.range-single::-moz-range-track{height:6px;border-radius:999px;background:color-mix(in srgb,var(--border) 78%,transparent)}
.range-single::-moz-range-progress{height:6px;border-radius:999px;background:var(--accent)}
.range-single::-webkit-slider-thumb{
  appearance:none;width:20px;height:20px;border-radius:50%;background:var(--surface);
  border:2px solid var(--accent);margin-top:-7px;box-shadow:0 2px 6px -1px rgba(20,30,22,.3);
}
.range-single::-moz-range-thumb{width:18px;height:18px;border-radius:50%;background:var(--surface);border:2px solid var(--accent)}
.slider-axis{display:flex;justify-content:space-between;color:var(--muted);font-family:var(--mono);font-size:.62rem}
`,
      html: () => `<div class="single-slider" data-single-slider>
  <div class="slider-head">
    <label class="label" for="slider-single">示例强度</label>
    <output for="slider-single" data-single-value>42</output>
  </div>
  <input class="range-single" id="slider-single" data-single-input type="range" min="0" max="100" step="1" value="42" aria-describedby="slider-single-hint">
  <div class="slider-axis" aria-hidden="true"><span>0</span><span>50</span><span>100</span></div>
  <p class="hint" id="slider-single-hint">拖动滑块，或聚焦后使用方向键调整；数值只用于当前示例。</p>
  <p class="status" data-single-status role="status">当前示例强度 42。</p>
</div>`,
      js: `
const input = $('[data-single-input]');
const output = $('[data-single-value]');
const status = $('[data-single-status]');
const update = () => {
  const value = Number(input.value);
  output.textContent = String(value);
  input.style.setProperty('--fill', value + '%');
  status.textContent = '当前示例强度 ' + value + '。';
};
input.addEventListener('input', update);
update();
`,
    },
    {
      id: 'secondary',
      name: '双端范围',
      description: '最低值与最高值各用一条原生滑块控制，自动夹取后输出区间跨度。',
      structure: '两个独立 range 字段 + 夹取逻辑 + 区间结果带；不使用重叠滑块，触控更明确。',
      useWhen: '价格、时间等区间筛选，PC 与 APP 都需要清楚的两端控制。',
      css: `
.range-pair{display:grid;gap:11px;max-width:560px}
.range-unit{display:grid;gap:5px}
.range-unit-head{display:flex;justify-content:space-between;gap:8px;align-items:center}
.range-unit-head label{font-size:.78rem;font-weight:600}
.range-unit-head output{font-family:var(--mono);font-size:.78rem;color:var(--accent)}
.range-pair input[type="range"]{width:100%;accent-color:var(--accent);margin:0;min-height:28px}
.range-readout{
  display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;
  padding:11px 13px;border:1px solid var(--border);border-radius:calc(var(--radius) * .7);
  background:color-mix(in srgb,var(--accent) 5%,var(--surface));
}
.range-readout strong{font-size:.82rem}
.range-readout span{font-family:var(--mono);font-size:.72rem;color:var(--muted)}
.range-bar{height:5px;border-radius:999px;background:color-mix(in srgb,var(--border) 76%,transparent);position:relative;overflow:hidden}
.range-bar span{position:absolute;top:0;bottom:0;left:20%;right:20%;background:var(--accent);border-radius:inherit}
`,
      html: () => `<div class="range-pair" data-range-pair>
  <div class="range-unit">
    <div class="range-unit-head"><label for="range-min">最低值</label><output for="range-min" data-range-min-out>20</output></div>
    <input id="range-min" data-range-min type="range" min="0" max="100" step="5" value="20">
  </div>
  <div class="range-bar" aria-hidden="true"><span data-range-bar></span></div>
  <div class="range-unit">
    <div class="range-unit-head"><label for="range-max">最高值</label><output for="range-max" data-range-max-out>80</output></div>
    <input id="range-max" data-range-max type="range" min="0" max="100" step="5" value="80">
  </div>
  <div class="range-readout">
    <strong data-range-label>示例区间 20 – 80</strong>
    <span data-range-span>跨度 60</span>
  </div>
  <p class="status" data-range-status role="status">两端已就绪。</p>
</div>`,
      js: `
const min = $('[data-range-min]');
const max = $('[data-range-max]');
const minOut = $('[data-range-min-out]');
const maxOut = $('[data-range-max-out]');
const label = $('[data-range-label]');
const span = $('[data-range-span]');
const bar = $('[data-range-bar]');
const status = $('[data-range-status]');
const update = (source) => {
  let low = Number(min.value);
  let high = Number(max.value);
  if (low > high) {
    if (source === 'min') { high = low; max.value = String(high); }
    else { low = high; min.value = String(low); }
  }
  minOut.textContent = String(low);
  maxOut.textContent = String(high);
  label.textContent = '示例区间 ' + low + ' – ' + high;
  span.textContent = '跨度 ' + (high - low);
  bar.style.left = low + '%';
  bar.style.right = (100 - high) + '%';
  status.textContent = low === high ? '两端重合，跨度为 0。' : '当前区间范围已更新。';
};
min.addEventListener('input', () => { update('min'); announce('最低值 ' + min.value + '。'); });
max.addEventListener('input', () => { update('max'); announce('最高值 ' + max.value + '。'); });
update();
`,
    },
    {
      id: 'expressive',
      name: '刻度滑块',
      description: '五档刻度滑块把连续控件变成可数的选择，并附带减一档、加一档按钮。',
      structure: 'range + 五段刻度标签 + 步进按钮 + 档位说明；range 仍是唯一取值控件。',
      useWhen: '密度、字号等离散档位调整，APP 触控与 PC 键盘都需要清晰步进。',
      css: `
.tick-slider{display:grid;gap:10px;max-width:580px}
.tick-slider-head{display:flex;align-items:end;justify-content:space-between;gap:10px}
.tick-slider-head output{font-family:var(--mono);font-size:1.15rem;font-weight:600;color:var(--accent)}
.tick-range{width:100%;accent-color:var(--accent);margin:0;min-height:30px}
.tick-scale{display:grid;grid-template-columns:repeat(5,1fr);gap:2px;margin-top:-4px}
.tick-scale span{display:grid;gap:3px;justify-items:center;color:var(--muted);font-size:.65rem}
.tick-scale span::before{content:"";width:1px;height:6px;background:var(--border)}
.tick-scale span[data-current="true"]{color:var(--accent);font-weight:650}
.tick-scale span[data-current="true"]::before{background:var(--accent);height:9px}
.tick-controls{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.tick-step{display:grid;place-items:center;width:34px;height:34px;border:1px solid var(--border);border-radius:8px;background:var(--surface);color:var(--text)}
.tick-step:hover{border-color:var(--accent);color:var(--accent)}
.tick-step:disabled{opacity:.4;cursor:not-allowed}
.tick-desc{font-size:.74rem;color:var(--muted);margin-left:2px}
`,
      html: () => `<div class="tick-slider" data-tick-slider>
  <div class="tick-slider-head">
    <label class="label" for="slider-tick">示例密度档位</label>
    <output for="slider-tick" data-tick-value>2 / 4</output>
  </div>
  <input class="tick-range" id="slider-tick" data-tick-input type="range" min="0" max="4" step="1" value="2" aria-describedby="tick-hint">
  <div class="tick-scale" data-tick-scale aria-hidden="true">
    <span data-tick="0">紧凑</span><span data-tick="1">较紧</span><span data-tick="2" data-current="true">标准</span><span data-tick="3">较松</span><span data-tick="4">宽松</span>
  </div>
  <div class="tick-controls">
    <button type="button" class="tick-step" data-tick-minus aria-label="降低一档密度">${icon('minus', 'icon icon--sm')}</button>
    <button type="button" class="tick-step" data-tick-plus aria-label="提高一档密度">${icon('plus', 'icon icon--sm')}</button>
    <span class="tick-desc" data-tick-desc>标准密度：常规留白与行距。</span>
  </div>
  <p class="hint" id="tick-hint">滑块和加减按钮作用于同一个原生 range。</p>
  <p class="status" data-tick-status role="status">当前为第 2 档（标准）。</p>
</div>`,
      js: `
const input = $('[data-tick-input]');
const output = $('[data-tick-value]');
const desc = $('[data-tick-desc]');
const status = $('[data-tick-status]');
const minus = $('[data-tick-minus]');
const plus = $('[data-tick-plus]');
const labels = ['紧凑', '较紧', '标准', '较松', '宽松'];
const descriptions = ['紧凑密度：压缩行距，适合快速浏览。', '较紧密度：留白略少，信息更集中。', '标准密度：常规留白与行距。', '较松密度：阅读节奏更舒展。', '宽松密度：大留白，适合触控阅读。'];
const update = () => {
  const value = Number(input.value);
  output.textContent = value + ' / 4';
  $$('[data-tick]').forEach((tick) => tick.setAttribute('data-current', String(Number(tick.getAttribute('data-tick')) === value)));
  desc.textContent = descriptions[value];
  status.textContent = '当前为第 ' + value + ' 档（' + labels[value] + '）。';
  minus.disabled = value === 0;
  plus.disabled = value === 4;
};
const step = (delta) => {
  input.value = String(Math.max(0, Math.min(4, Number(input.value) + delta)));
  update();
  announce('密度已调整为' + labels[Number(input.value)] + '。');
};
input.addEventListener('input', update);
minus.addEventListener('click', () => step(-1));
plus.addEventListener('click', () => step(1));
update();
`,
    },
  ],
});

/* ------------------------------------------------------------------ *
 * date-picker
 * ------------------------------------------------------------------ */
defineComponent({
  id: 'date-picker',
  label: '日期选择',
  variants: [
    {
      id: 'primary',
      name: '日期输入',
      description: '原生日期字段保留系统日历，旁边提供今天与清除两个快捷动作。',
      structure: 'label + input[type=date] + 今天/清除按钮 + 状态；不做自定义弹层。',
      useWhen: '只需要一个日期值，希望沿用系统日期控件的 PC 表单与 APP 表单。',
      css: `
.date-native{display:grid;gap:9px;max-width:500px}
.date-native-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.date-native-row .input{flex:1;min-width:170px}
.date-actions{display:flex;gap:6px;flex-wrap:wrap}
.date-summary{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
`,
      html: () => `<div class="date-native" data-date-native>
  <div class="field">
    <label class="label" for="date-native-input">示例日期</label>
    <div class="date-native-row">
      <input class="input" id="date-native-input" data-date-native-input type="date" aria-describedby="date-native-hint">
      <div class="date-actions">
        <button type="button" class="btn btn--sm" data-date-today>今天</button>
        <button type="button" class="btn btn--sm" data-date-clear>清除</button>
      </div>
    </div>
    <p class="hint" id="date-native-hint">使用系统日期弹层；今天是按本机日期计算的真实日期。</p>
  </div>
  <div class="date-summary">
    <span class="chip" data-date-chip>未选择日期</span>
    <p class="status" data-date-status role="status">尚未选择示例日期。</p>
  </div>
</div>`,
      js: `
const input = $('[data-date-native-input]');
const chip = $('[data-date-chip]');
const status = $('[data-date-status]');
const toIso = (date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return year + '-' + month + '-' + day;
};
const update = () => {
  chip.textContent = input.value || '未选择日期';
  status.textContent = input.value ? '已选择示例日期 ' + input.value + '。' : '尚未选择示例日期。';
};
input.addEventListener('change', () => {
  update();
  announce(status.textContent);
});
$('[data-date-today]').addEventListener('click', () => {
  input.value = toIso(new Date());
  update();
  announce('已填入今天的日期。');
});
$('[data-date-clear]').addEventListener('click', () => {
  input.value = '';
  update();
  announce('示例日期已清除。');
});
update();
`,
    },
    {
      id: 'secondary',
      name: '月历选择',
      description: '自绘月历网格以按钮呈现日期，前后月切换与方向键移动都在页内完成。',
      structure: '月历标题 + 前后月按钮 + 7 列日期网格 + 选中日期状态；使用 roving tabindex。',
      useWhen: '需要把日期选择嵌进自定义面板、并让日期按钮具有完整可访问标签的 APP/PC 场景。',
      css: `
.calendar-panel{max-width:420px;border:1px solid var(--border);border-radius:calc(var(--radius) * .85);padding:12px;background:var(--surface)}
.calendar-head{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px}
.calendar-head h2{margin:0;font-size:.9rem}
.calendar-nav{display:grid;place-items:center;width:32px;height:32px;border:1px solid var(--border);border-radius:8px;background:var(--surface);color:var(--text)}
.calendar-nav:hover{border-color:var(--accent);color:var(--accent)}
.calendar-week{display:grid;grid-template-columns:repeat(7,1fr);gap:2px;margin-bottom:2px}
.calendar-week span{text-align:center;font-family:var(--mono);font-size:.58rem;color:var(--muted);padding:2px 0}
.calendar-grid{display:grid;grid-template-columns:repeat(7,1fr);gap:2px}
.calendar-day{
  position:relative;display:grid;place-items:center;aspect-ratio:1;min-height:32px;
  border:1px solid transparent;border-radius:8px;background:transparent;color:var(--text);
  font-size:.72rem;font-variant-numeric:tabular-nums;
}
.calendar-day:hover{background:color-mix(in srgb,var(--accent) 8%,var(--surface))}
.calendar-day[data-outside="true"]{color:color-mix(in srgb,var(--muted) 55%,var(--surface))}
.calendar-day[aria-selected="true"]{background:var(--accent);color:#fff;font-weight:650}
.calendar-day[data-today="true"]:not([aria-selected="true"]){border-color:color-mix(in srgb,var(--accent) 45%,var(--border))}
.calendar-panel .status{margin-top:8px;font-size:.72rem}
@media (max-width: 360px){.calendar-panel{padding:9px}.calendar-day{min-height:30px;font-size:.68rem}}
`,
      html: () => `<div class="calendar-panel" data-calendar>
  <div class="calendar-head">
    <button type="button" class="calendar-nav" data-cal-prev aria-label="上个月">${icon('chevronLeft', 'icon icon--sm')}</button>
    <h2 data-cal-title aria-live="polite">2026 年 1 月</h2>
    <button type="button" class="calendar-nav" data-cal-next aria-label="下个月">${icon('chevronRight', 'icon icon--sm')}</button>
  </div>
  <div class="calendar-week" aria-hidden="true"><span>一</span><span>二</span><span>三</span><span>四</span><span>五</span><span>六</span><span>日</span></div>
  <div class="calendar-grid" data-cal-grid role="grid" aria-labelledby="calendar-label" aria-describedby="calendar-hint"></div>
  <span class="sr-only" id="calendar-label">示例月历</span>
  <p class="hint" id="calendar-hint">用方向键按天移动，Enter 选择；PageUp/PageDown 切换月份。</p>
  <p class="status" data-cal-status role="status">尚未选择日期。</p>
</div>`,
      js: `
const grid = $('[data-cal-grid]');
const title = $('[data-cal-title]');
const status = $('[data-cal-status]');
const today = new Date();
today.setHours(0, 0, 0, 0);
let view = new Date(today.getFullYear(), today.getMonth(), 1);
let selected = null;
let focusDate = new Date(today);
const iso = (date) => date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0') + '-' + String(date.getDate()).padStart(2, '0');
const same = (a, b) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
const cells = [];
const render = () => {
  title.textContent = view.getFullYear() + ' 年 ' + (view.getMonth() + 1) + ' 月';
  grid.textContent = '';
  cells.length = 0;
  const first = new Date(view.getFullYear(), view.getMonth(), 1);
  const offset = (first.getDay() + 6) % 7;
  const start = new Date(view.getFullYear(), view.getMonth(), 1 - offset);
  for (let index = 0; index < 42; index += 1) {
    const date = new Date(start.getFullYear(), start.getMonth(), start.getDate() + index);
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'calendar-day';
    button.setAttribute('role', 'gridcell');
    button.setAttribute('aria-label', date.getFullYear() + ' 年 ' + (date.getMonth() + 1) + ' 月 ' + date.getDate() + ' 日');
    button.textContent = String(date.getDate());
    button.setAttribute('data-outside', String(date.getMonth() !== view.getMonth()));
    button.setAttribute('data-today', String(same(date, today)));
    button.setAttribute('aria-selected', String(Boolean(selected && same(date, selected))));
    button.tabIndex = same(date, focusDate) ? 0 : -1;
    button.addEventListener('click', () => {
      selected = date;
      focusDate = date;
      status.textContent = '已选择示例日期 ' + iso(date) + '。';
      render();
      announce(status.textContent);
    });
    button.addEventListener('keydown', (event) => {
      const moves = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
      if (event.key in moves) {
        event.preventDefault();
        focusDate = new Date(date.getFullYear(), date.getMonth(), date.getDate() + moves[event.key]);
        if (focusDate.getMonth() !== view.getMonth()) view = new Date(focusDate.getFullYear(), focusDate.getMonth(), 1);
        render();
        const next = grid.querySelector('[tabindex="0"]');
        if (next) next.focus();
      } else if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        selected = date;
        focusDate = date;
        status.textContent = '已选择示例日期 ' + iso(date) + '。';
        render();
        announce(status.textContent);
      } else if (event.key === 'PageUp' || event.key === 'PageDown') {
        event.preventDefault();
        const delta = event.key === 'PageUp' ? -1 : 1;
        view = new Date(view.getFullYear(), view.getMonth() + delta, 1);
        render();
        const next = grid.querySelector('[tabindex="0"]');
        if (next) next.focus();
      }
    });
    grid.append(button);
    cells.push(button);
  }
};
$('[data-cal-prev]').addEventListener('click', () => {
  view = new Date(view.getFullYear(), view.getMonth() - 1, 1);
  render();
});
$('[data-cal-next]').addEventListener('click', () => {
  view = new Date(view.getFullYear(), view.getMonth() + 1, 1);
  render();
});
render();
`,
    },
    {
      id: 'expressive',
      name: '日期范围',
      description: '起止两个原生日期字段配合三个快捷范围，输出包含首尾的示例天数。',
      structure: '开始/结束双字段 + 快捷范围按钮 + 天数结果；区间由真实日期计算。',
      useWhen: '报表、筛选等需要明确起止日期并快速套用常见范围的 PC/APP 表单。',
      css: `
.date-range{display:grid;gap:10px;max-width:560px}
.date-range-fields{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.date-range-fields .input{min-width:0}
.range-presets{display:flex;gap:5px;flex-wrap:wrap}
.range-preset{border:1px solid var(--border);border-radius:999px;background:var(--surface);color:var(--muted);font-size:.7rem;padding:5px 9px;min-height:28px}
.range-preset:hover{border-color:var(--accent);color:var(--accent)}
.date-range-result{
  display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;
  padding:10px 12px;border:1px solid var(--border);border-radius:calc(var(--radius) * .7);
  background:color-mix(in srgb,var(--accent) 5%,var(--surface));
}
.date-range-result strong{font-size:.8rem}
.date-range-result span{font-family:var(--mono);font-size:.7rem;color:var(--muted)}
@media (max-width: 360px){.date-range-fields{grid-template-columns:1fr}}
`,
      html: () => `<div class="date-range" data-date-range>
  <div class="date-range-fields">
    <div class="field">
      <label class="label" for="date-range-start">开始日期</label>
      <input class="input" id="date-range-start" data-date-start type="date">
    </div>
    <div class="field">
      <label class="label" for="date-range-end">结束日期</label>
      <input class="input" id="date-range-end" data-date-end type="date">
    </div>
  </div>
  <div class="range-presets" role="group" aria-label="快捷日期范围">
    <button type="button" class="range-preset" data-date-preset="7">最近 7 天</button>
    <button type="button" class="range-preset" data-date-preset="30">最近 30 天</button>
    <button type="button" class="range-preset" data-date-preset="90">最近 90 天</button>
  </div>
  <div class="date-range-result">
    <strong data-date-range-label>尚未选择区间</strong>
    <span data-date-range-days>—</span>
  </div>
  <p class="status" data-date-range-status role="status">选择起止日期或使用快捷范围。</p>
</div>`,
      js: `
const start = $('[data-date-start]');
const end = $('[data-date-end]');
const label = $('[data-date-range-label]');
const days = $('[data-date-range-days]');
const status = $('[data-date-range-status]');
const iso = (date) => date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0') + '-' + String(date.getDate()).padStart(2, '0');
const update = () => {
  if (!start.value || !end.value) {
    label.textContent = '尚未选择完整区间';
    days.textContent = '—';
    status.textContent = '选择起止日期或使用快捷范围。';
    return;
  }
  if (end.value < start.value) {
    status.textContent = '结束日期早于开始日期，请调整。';
    label.textContent = '区间需要校正';
    days.textContent = '—';
    return;
  }
  const startDate = new Date(start.value + 'T00:00:00');
  const endDate = new Date(end.value + 'T00:00:00');
  const total = Math.round((endDate - startDate) / 86400000) + 1;
  label.textContent = '示例区间 ' + start.value + ' 至 ' + end.value;
  days.textContent = '共 ' + total + ' 天';
  status.textContent = '区间已更新，包含起止两天。';
};
[start, end].forEach((input) => input.addEventListener('change', () => { update(); announce(status.textContent); }));
$$('[data-date-preset]').forEach((button) => {
  button.addEventListener('click', () => {
    const span = Number(button.getAttribute('data-date-preset'));
    const finish = new Date();
    const begin = new Date(finish.getFullYear(), finish.getMonth(), finish.getDate() - (span - 1));
    start.value = iso(begin);
    end.value = iso(finish);
    update();
    announce('已套用最近 ' + span + ' 天范围。');
  });
});
update();
`,
    },
  ],
});

/* ------------------------------------------------------------------ *
 * upload
 * ------------------------------------------------------------------ */
defineComponent({
  id: 'upload',
  label: '文件上传',
  variants: [
    {
      id: 'primary',
      name: '文件按钮',
      description: '紧凑的按钮式选择入口只展示文件名与大小，清除动作立即恢复空态。',
      structure: '原生 file input 覆盖按钮层 + 文件名/大小文本 + 清除；不伪造上传进度。',
      useWhen: '表单中的单个附件选择，PC 与 APP 都希望占用最小垂直空间。',
      css: `
.upload-button{display:grid;gap:8px;max-width:540px}
.upload-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.upload-pick{position:relative;overflow:hidden;display:inline-flex}
.upload-pick input{
  position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:pointer;font-size:0;
}
.upload-pick:has(input:focus-visible){outline:var(--focus);outline-offset:2px}
.upload-file-line{display:flex;align-items:center;gap:7px;min-width:0;font-size:.78rem;color:var(--muted)}
.upload-file-line strong{color:var(--text);font-weight:560;overflow-wrap:anywhere;min-width:0}
`,
      html: () => `<div class="upload-button" data-upload-button>
  <span class="label" id="upload-button-label">示例附件</span>
  <div class="upload-row">
    <span class="upload-pick">
      <span class="btn btn--solid">${icon('upload', 'icon')}选择文件</span>
      <input type="file" data-upload-input aria-labelledby="upload-button-label" aria-describedby="upload-hint">
    </span>
    <button type="button" class="btn btn--sm" data-upload-clear disabled>清除</button>
  </div>
  <p class="upload-file-line" data-upload-file-line><span>未选择文件。</span></p>
  <p class="hint" id="upload-hint">文件只在浏览器内读取名称与大小，不会上传到网络。</p>
  <p class="status" data-upload-status role="status">等待选择示例文件。</p>
</div>`,
      js: `
const input = $('[data-upload-input]');
const line = $('[data-upload-file-line]');
const clear = $('[data-upload-clear]');
const status = $('[data-upload-status]');
const format = (bytes) => bytes < 1024 ? bytes + ' B' : (bytes / 1024).toFixed(1) + ' KB';
const update = () => {
  const file = input.files && input.files[0];
  line.textContent = '';
  if (!file) {
    const empty = document.createElement('span');
    empty.textContent = '未选择文件。';
    line.append(empty);
    clear.disabled = true;
    status.textContent = '等待选择示例文件。';
    return;
  }
  const name = document.createElement('strong');
  name.textContent = file.name;
  const meta = document.createElement('span');
  meta.textContent = '· ' + format(file.size);
  line.append(name, meta);
  clear.disabled = false;
  status.textContent = '已选择示例文件，未上传。';
  announce(status.textContent);
};
input.addEventListener('change', update);
clear.addEventListener('click', () => {
  input.value = '';
  update();
  announce('示例文件已清除。');
});
`,
    },
    {
      id: 'secondary',
      name: '拖放区域',
      description: '大面积虚线区域同时支持拖放与点击，选择或放下的本地文件逐条列出。',
      structure: 'label 包裹 file input 的拖放区 + 多文件列表 + 清除；拖放与选择都走本地 File API。',
      useWhen: 'APP 文件面板或 PC 批量附件区，触控目标需要明显大于普通按钮。',
      css: `
.dropzone-shell{display:grid;gap:9px;max-width:600px}
.dropzone{
  position:relative;display:grid;place-items:center;gap:6px;min-height:150px;padding:18px;
  border:1.5px dashed color-mix(in srgb,var(--border) 62%,var(--muted));
  border-radius:calc(var(--radius) * .9);background:color-mix(in srgb,var(--accent) 3%,var(--surface));
  text-align:center;cursor:pointer;transition:border-color .15s ease,background .15s ease;
}
.dropzone:hover,.dropzone[data-drag="true"]{border-color:var(--accent);background:color-mix(in srgb,var(--accent) 8%,var(--surface))}
.dropzone:has(input:focus-visible){outline:var(--focus);outline-offset:2px}
.dropzone input{position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:pointer}
.dropzone .drop-glyph{display:grid;place-items:center;width:42px;height:42px;border-radius:12px;background:color-mix(in srgb,var(--accent) 12%,var(--surface));color:var(--accent)}
.dropzone strong{font-size:.84rem;font-weight:620}
.dropzone small{font-size:.7rem;color:var(--muted)}
.drop-list{list-style:none;margin:0;padding:0;display:grid;gap:4px}
.drop-item{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:6px 8px;border:1px solid var(--border);border-radius:7px;font-size:.74rem;background:var(--surface)}
.drop-item span{min-width:0;overflow-wrap:anywhere}
.drop-item small{font-family:var(--mono);font-size:.62rem;color:var(--muted);flex:none}
.drop-foot{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
`,
      html: () => `<div class="dropzone-shell" data-dropzone-shell>
  <label class="dropzone" data-dropzone>
    <input type="file" multiple data-dropzone-input aria-label="拖放或选择示例文件">
    <span class="drop-glyph" aria-hidden="true">${icon('upload')}</span>
    <strong>拖放文件到这里，或点击选择</strong>
    <small>可一次选择多个示例文件；不发起上传请求。</small>
  </label>
  <ul class="drop-list" data-drop-list aria-label="已选择文件"></ul>
  <div class="drop-foot">
    <p class="status" data-drop-status role="status">尚未选择文件。</p>
    <button type="button" class="btn btn--sm" data-drop-clear disabled>清空列表</button>
  </div>
</div>`,
      js: `
const zone = $('[data-dropzone]');
const input = $('[data-dropzone-input]');
const list = $('[data-drop-list]');
const status = $('[data-drop-status]');
const clear = $('[data-drop-clear]');
let files = [];
const format = (bytes) => bytes < 1024 ? bytes + ' B' : (bytes / 1024).toFixed(1) + ' KB';
const render = () => {
  list.textContent = '';
  files.forEach((file) => {
    const item = document.createElement('li');
    item.className = 'drop-item';
    const name = document.createElement('span');
    name.textContent = file.name;
    const size = document.createElement('small');
    size.textContent = format(file.size);
    item.append(name, size);
    list.append(item);
  });
  status.textContent = files.length ? '已选择 ' + files.length + ' 个示例文件，未上传。' : '尚未选择文件。';
  clear.disabled = files.length === 0;
};
const accept = (fileList) => {
  files = Array.from(fileList || []);
  render();
  announce(files.length ? '已接收 ' + files.length + ' 个示例文件。' : '没有可读取的文件。');
};
input.addEventListener('change', () => accept(input.files));
zone.addEventListener('dragenter', (event) => { event.preventDefault(); zone.setAttribute('data-drag', 'true'); });
zone.addEventListener('dragover', (event) => { event.preventDefault(); zone.setAttribute('data-drag', 'true'); });
zone.addEventListener('dragleave', () => zone.setAttribute('data-drag', 'false'));
zone.addEventListener('drop', (event) => {
  event.preventDefault();
  zone.setAttribute('data-drag', 'false');
  accept(event.dataTransfer.files);
});
$('[data-drop-clear]').addEventListener('click', () => {
  files = [];
  input.value = '';
  render();
  announce('文件列表已清空。');
});
render();
`,
    },
    {
      id: 'expressive',
      name: '图片卡片',
      description: '插画预览占上半区，下半区只接收图片文件并展示名称、类型与大小。',
      structure: '原创 SVG 预览 + 图片 file input + 文件元信息；无图片时保持完整插画空态。',
      useWhen: '头像、封面等图片附件选择，希望空态本身也有明确视觉方向的 APP 卡片。',
      css: `
.upload-art{max-width:480px;border:1px solid var(--border);border-radius:calc(var(--radius) + 1px);overflow:hidden;background:var(--surface)}
.upload-art .art-wrap{padding:12px;background:color-mix(in srgb,var(--accent) 5%,var(--canvas))}
.upload-art-body{padding:14px;display:grid;gap:8px}
.upload-art-body h2{margin:0;font-size:.9rem}
.upload-art-body p{margin:0;font-size:.74rem;color:var(--muted);line-height:1.45}
.upload-art-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.upload-art-pick{position:relative;overflow:hidden;display:inline-flex}
.upload-art-pick input{position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:pointer;font-size:0}
.upload-art-pick:has(input:focus-visible){outline:var(--focus);outline-offset:2px}
.upload-meta{display:flex;gap:6px;flex-wrap:wrap}
`,
      html: () => `<div class="upload-art" data-upload-art>
  <div class="art-wrap">${artUpload()}</div>
  <div class="upload-art-body">
    <h2>添加示例封面</h2>
    <p>仅接收图片文件。选择后显示本地文件名与大小，不上传、不读取内容。</p>
    <div class="upload-art-actions">
      <span class="upload-art-pick">
        <span class="btn btn--sm btn--solid">${icon('camera', 'icon icon--sm')}选择图片</span>
        <input type="file" accept="image/*" data-upload-art-input aria-label="选择示例封面图片">
      </span>
      <button type="button" class="btn btn--sm" data-upload-art-clear disabled>移除</button>
    </div>
    <div class="upload-meta" data-upload-art-meta><span class="chip">尚未选择图片</span></div>
    <p class="status" data-upload-art-status role="status">空态插画为原创内联 SVG。</p>
  </div>
</div>`,
      js: `
const input = $('[data-upload-art-input]');
const clear = $('[data-upload-art-clear]');
const meta = $('[data-upload-art-meta]');
const status = $('[data-upload-art-status]');
const format = (bytes) => bytes < 1024 ? bytes + ' B' : (bytes / 1024).toFixed(1) + ' KB';
const update = () => {
  const file = input.files && input.files[0];
  meta.textContent = '';
  if (!file) {
    const chip = document.createElement('span');
    chip.className = 'chip';
    chip.textContent = '尚未选择图片';
    meta.append(chip);
    clear.disabled = true;
    status.textContent = '空态插画为原创内联 SVG。';
    return;
  }
  const chip = document.createElement('span');
  chip.className = 'chip';
  chip.textContent = file.name;
  const type = document.createElement('span');
  type.className = 'chip';
  type.textContent = file.type || '未知类型';
  const size = document.createElement('span');
  size.className = 'chip';
  size.textContent = format(file.size);
  meta.append(chip, type, size);
  clear.disabled = false;
  status.textContent = '已选择示例图片，文件仍停留在本地。';
  announce(status.textContent);
};
input.addEventListener('change', update);
clear.addEventListener('click', () => {
  input.value = '';
  update();
  announce('示例图片已移除。');
});
`,
    },
  ],
});

/* ------------------------------------------------------------------ *
 * tabs
 * ------------------------------------------------------------------ */
defineComponent({
  id: 'tabs',
  label: '标签页',
  variants: [
    {
      id: 'primary',
      name: '下划线页签',
      description: '横向页签用下划线标记当前位置，方向键在页签之间移动并同步切换面板。',
      structure: 'role=tablist + 下划线 tab 按钮 + role=tabpanel；roving tabindex，方向键/Home/End。',
      useWhen: 'PC 内容区的常规分区切换，页签数量少且标题为短词。',
      css: `
.tabs-underline{display:grid;gap:0;max-width:640px;min-width:0}
.tablist-underline{display:flex;gap:2px;border-bottom:1px solid var(--border);overflow-x:auto;scrollbar-width:none}
.tablist-underline::-webkit-scrollbar{display:none}
.tab-underline{
  position:relative;flex:none;min-height:40px;padding:0 13px;border:0;background:transparent;
  color:var(--muted);font-size:.8rem;font-weight:560;white-space:nowrap;
}
.tab-underline:hover{color:var(--text)}
.tab-underline[aria-selected="true"]{color:var(--text)}
.tab-underline[aria-selected="true"]::after{content:"";position:absolute;left:10px;right:10px;bottom:-1px;height:2px;border-radius:2px;background:var(--accent)}
.tab-panel-underline{padding:14px 2px 0;display:grid;gap:5px;min-width:0}
.tab-panel-underline h2{margin:0;font-size:.92rem}
.tab-panel-underline p{margin:0;font-size:.78rem;color:var(--muted);line-height:1.55;max-width:56ch}
.tab-panel-underline .panel-meta{display:flex;gap:6px;flex-wrap:wrap;margin-top:3px}
`,
      html: () => `<div class="tabs-underline" data-tabs-primary>
  <div class="tablist-underline" role="tablist" aria-label="示例内容分区">
    <button type="button" class="tab-underline" id="tab-underline-1" role="tab" aria-selected="true" aria-controls="panel-underline-1" data-tab-underline tabindex="0">概览</button>
    <button type="button" class="tab-underline" id="tab-underline-2" role="tab" aria-selected="false" aria-controls="panel-underline-2" data-tab-underline tabindex="-1">字段</button>
    <button type="button" class="tab-underline" id="tab-underline-3" role="tab" aria-selected="false" aria-controls="panel-underline-3" data-tab-underline tabindex="-1">记录</button>
  </div>
  <section class="tab-panel-underline" id="panel-underline-1" role="tabpanel" aria-labelledby="tab-underline-1" data-tab-panel="1" tabindex="0">
    <h2>概览</h2><p>用一句摘要和两个元数据标记当前示例的状态，页签只切换内容，不离开页面。</p>
    <div class="panel-meta"><span class="chip">3 个分区</span><span class="chip">键盘可用</span></div>
  </section>
  <section class="tab-panel-underline" id="panel-underline-2" role="tabpanel" aria-labelledby="tab-underline-2" data-tab-panel="2" tabindex="0" hidden>
    <h2>字段</h2><p>字段页签承载结构化信息：名称、状态与更新节奏。切换页签后焦点保持在页签本身。</p>
    <div class="panel-meta"><span class="chip">状态</span><span class="chip">条目数</span></div>
  </section>
  <section class="tab-panel-underline" id="panel-underline-3" role="tabpanel" aria-labelledby="tab-underline-3" data-tab-panel="3" tabindex="0" hidden>
    <h2>记录</h2><p>记录页签用更短的文本描述变化顺序，不展示虚构账号或真实业务数据。</p>
    <div class="panel-meta"><span class="chip">示例记录</span></div>
  </section>
</div>`,
      js: `
const tabs = $$('[data-tab-underline]');
const panels = $$('[data-tabs-primary] [data-tab-panel]');
let active = 0;
const select = (index, moveFocus) => {
  active = (index + tabs.length) % tabs.length;
  tabs.forEach((tab, i) => {
    const on = i === active;
    tab.setAttribute('aria-selected', String(on));
    tab.tabIndex = on ? 0 : -1;
  });
  panels.forEach((panel, i) => {
    panel.hidden = i !== active;
    if (i === active) panel.removeAttribute('hidden'); else panel.setAttribute('hidden', '');
  });
  if (moveFocus) tabs[active].focus();
  announce('已切换到' + tabs[active].textContent + '页签。');
};
tabs.forEach((tab, index) => {
  tab.addEventListener('click', () => select(index, false));
  tab.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowRight') { event.preventDefault(); select(index + 1, true); }
    if (event.key === 'ArrowLeft') { event.preventDefault(); select(index - 1, true); }
    if (event.key === 'Home') { event.preventDefault(); select(0, true); }
    if (event.key === 'End') { event.preventDefault(); select(tabs.length - 1, true); }
  });
});
`,
    },
    {
      id: 'secondary',
      name: '分段页签',
      description: '页签收进一枚分段胶囊，选中段填实，面板用编号与简短数据行呈现。',
      structure: '胶囊式 tablist + 带编号的数据行面板；视觉紧凑，保持同一 tab/tabpanel 语义。',
      useWhen: 'APP 内容流或 PC 侧栏的紧凑切换，需要在有限宽度内保持清晰选中态。',
      css: `
.tabs-segment{display:grid;gap:10px;max-width:620px}
.tablist-segment{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:3px;padding:3px;border:1px solid var(--border);border-radius:999px;background:color-mix(in srgb,var(--canvas) 60%,var(--surface))}
.tab-segment{border:0;border-radius:999px;min-height:36px;background:transparent;color:var(--muted);font-size:.78rem;font-weight:560;padding:0 8px}
.tab-segment[aria-selected="true"]{background:var(--surface);color:var(--text);box-shadow:0 4px 14px -8px rgba(20,30,22,.45)}
.tab-panel-segment{border:1px solid var(--border);border-radius:calc(var(--radius) * .7);padding:13px;display:grid;gap:7px;background:color-mix(in srgb,var(--canvas) 26%,var(--surface))}
.tab-panel-segment h2{margin:0;font-size:.86rem}
.segment-data{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px}
.segment-data div{display:flex;align-items:center;justify-content:space-between;gap:6px;padding:6px 8px;border:1px solid var(--border);border-radius:7px;background:var(--surface);font-size:.72rem}
.segment-data strong{font-family:var(--mono);color:var(--accent);font-size:.75rem}
.segment-note{font-size:.72rem;color:var(--muted);line-height:1.45;margin:0}
@media (max-width: 360px){.tab-segment{font-size:.7rem}.segment-data{grid-template-columns:1fr}}
`,
      html: () => `<div class="tabs-segment" data-tabs-segment>
  <div class="tablist-segment" role="tablist" aria-label="示例统计分区">
    <button type="button" class="tab-segment" id="tab-segment-1" role="tab" aria-selected="true" aria-controls="panel-segment-1" data-tab-segment tabindex="0">本周</button>
    <button type="button" class="tab-segment" id="tab-segment-2" role="tab" aria-selected="false" aria-controls="panel-segment-2" data-tab-segment tabindex="-1">本月</button>
    <button type="button" class="tab-segment" id="tab-segment-3" role="tab" aria-selected="false" aria-controls="panel-segment-3" data-tab-segment tabindex="-1">全部</button>
  </div>
  <section class="tab-panel-segment" id="panel-segment-1" role="tabpanel" aria-labelledby="tab-segment-1" data-seg-panel="1" tabindex="0">
    <h2>本周示例数据</h2>
    <div class="segment-data"><div><span>新增</span><strong>03</strong></div><div><span>完成</span><strong>07</strong></div></div>
    <p class="segment-note">数字是抽象示例值，仅用于展示分段页签的面板结构。</p>
  </section>
  <section class="tab-panel-segment" id="panel-segment-2" role="tabpanel" aria-labelledby="tab-segment-2" data-seg-panel="2" tabindex="0" hidden>
    <h2>本月示例数据</h2>
    <div class="segment-data"><div><span>新增</span><strong>12</strong></div><div><span>完成</span><strong>28</strong></div></div>
    <p class="segment-note">面板内容随页签替换，不产生网络请求。</p>
  </section>
  <section class="tab-panel-segment" id="panel-segment-3" role="tabpanel" aria-labelledby="tab-segment-3" data-seg-panel="3" tabindex="0" hidden>
    <h2>全部示例数据</h2>
    <div class="segment-data"><div><span>归档</span><strong>41</strong></div><div><span>总量</span><strong>96</strong></div></div>
    <p class="segment-note">最后一个页签保持相同的数据行结构，不夸大内容差异。</p>
  </section>
</div>`,
      js: `
const tabs = $$('[data-tab-segment]');
const panels = $$('[data-seg-panel]');
let active = 0;
const select = (index, focus) => {
  active = (index + tabs.length) % tabs.length;
  tabs.forEach((tab, i) => {
    tab.setAttribute('aria-selected', String(i === active));
    tab.tabIndex = i === active ? 0 : -1;
  });
  panels.forEach((panel, i) => {
    if (i === active) panel.removeAttribute('hidden'); else panel.setAttribute('hidden', '');
  });
  if (focus) tabs[active].focus();
  announce('已切换到' + tabs[active].textContent + '。');
};
tabs.forEach((tab, index) => {
  tab.addEventListener('click', () => select(index, false));
  tab.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') { event.preventDefault(); select(index + 1, true); }
    if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') { event.preventDefault(); select(index - 1, true); }
    if (event.key === 'Home') { event.preventDefault(); select(0, true); }
    if (event.key === 'End') { event.preventDefault(); select(tabs.length - 1, true); }
  });
});
`,
    },
    {
      id: 'expressive',
      name: '纵向页签',
      description: '左侧纵向页签显示标题与一句说明，右侧面板保持更大阅读宽度。',
      structure: '纵向 tablist（标题+说明）+ 右侧 tabpanel 两列；上下方向键切换，窄屏堆叠。',
      useWhen: '设置分组或文档章节的 PC 侧栏导航，APP 上自动变为顶部列表加内容。',
      css: `
.tabs-vertical{display:grid;grid-template-columns:180px minmax(0,1fr);gap:10px;max-width:680px;min-width:0}
.tablist-vertical{display:grid;gap:4px;align-content:start;border-right:1px solid var(--border);padding-right:8px}
.tab-vertical{display:grid;gap:2px;text-align:left;padding:8px 9px;border:1px solid transparent;border-radius:8px;background:transparent;color:var(--muted);min-width:0}
.tab-vertical strong{font-size:.78rem;font-weight:600}
.tab-vertical small{font-size:.66rem;line-height:1.3}
.tab-vertical:hover{background:color-mix(in srgb,var(--accent) 5%,var(--surface));color:var(--text)}
.tab-vertical[aria-selected="true"]{background:color-mix(in srgb,var(--accent) 8%,var(--surface));border-color:color-mix(in srgb,var(--accent) 24%,var(--border));color:var(--text)}
.tab-vertical[aria-selected="true"] strong{color:var(--accent)}
.tab-panel-vertical{border:1px solid var(--border);border-radius:calc(var(--radius) * .75);padding:15px;display:grid;gap:6px;min-width:0}
.tab-panel-vertical h2{margin:0;font-size:.94rem}
.tab-panel-vertical p{margin:0;font-size:.78rem;color:var(--muted);line-height:1.55;max-width:48ch}
.tab-panel-vertical .mini-list{list-style:none;margin:4px 0 0;padding:0;display:grid;gap:4px}
.tab-panel-vertical .mini-list li{display:flex;gap:7px;align-items:center;font-size:.73rem;color:var(--muted)}
.tab-panel-vertical .mini-list li::before{content:"";width:5px;height:5px;border-radius:50%;background:var(--accent);flex:none}
@media (max-width: 560px){.tabs-vertical{grid-template-columns:1fr}.tablist-vertical{border-right:0;border-bottom:1px solid var(--border);padding-right:0;padding-bottom:7px;grid-template-columns:1fr 1fr}.tab-vertical small{display:none}}
`,
      html: () => `<div class="tabs-vertical" data-tabs-vertical>
  <div class="tablist-vertical" role="tablist" aria-label="示例设置分区" aria-orientation="vertical">
    <button type="button" class="tab-vertical" id="tab-vertical-1" role="tab" aria-selected="true" aria-controls="panel-vertical-1" data-tab-vertical tabindex="0"><strong>基本信息</strong><small>名称与摘要</small></button>
    <button type="button" class="tab-vertical" id="tab-vertical-2" role="tab" aria-selected="false" aria-controls="panel-vertical-2" data-tab-vertical tabindex="-1"><strong>呈现方式</strong><small>密度与布局</small></button>
    <button type="button" class="tab-vertical" id="tab-vertical-3" role="tab" aria-selected="false" aria-controls="panel-vertical-3" data-tab-vertical tabindex="-1"><strong>操作记录</strong><small>页内变化顺序</small></button>
  </div>
  <section class="tab-panel-vertical" id="panel-vertical-1" role="tabpanel" aria-labelledby="tab-vertical-1" data-vert-panel="1" tabindex="0">
    <h2>基本信息</h2><p>标题、摘要和状态字段放在同一阅读层级，纵向页签让分组说明始终可见。</p>
    <ul class="mini-list"><li>示例名称保持简短</li><li>摘要不超过两句</li></ul>
  </section>
  <section class="tab-panel-vertical" id="panel-vertical-2" role="tabpanel" aria-labelledby="tab-vertical-2" data-vert-panel="2" tabindex="0" hidden>
    <h2>呈现方式</h2><p>密度、卡片轮廓与图像策略在此分组。切换只在页内进行，不写入偏好。</p>
    <ul class="mini-list"><li>紧凑或舒适密度</li><li>信息卡或图文卡</li></ul>
  </section>
  <section class="tab-panel-vertical" id="panel-vertical-3" role="tabpanel" aria-labelledby="tab-vertical-3" data-vert-panel="3" tabindex="0" hidden>
    <h2>操作记录</h2><p>用短列表记录当前页面的示例变化，不展示虚构账号、真实时间线或外部来源。</p>
    <ul class="mini-list"><li>切换页签不产生记录</li><li>状态仅存在于当前页面</li></ul>
  </section>
</div>`,
      js: `
const tabs = $$('[data-tab-vertical]');
const panels = $$('[data-vert-panel]');
let active = 0;
const select = (index, focus) => {
  active = (index + tabs.length) % tabs.length;
  tabs.forEach((tab, i) => {
    tab.setAttribute('aria-selected', String(i === active));
    tab.tabIndex = i === active ? 0 : -1;
  });
  panels.forEach((panel, i) => {
    if (i === active) panel.removeAttribute('hidden'); else panel.setAttribute('hidden', '');
  });
  if (focus) tabs[active].focus();
  announce('已切换到' + tabs[active].querySelector('strong').textContent + '分组。');
};
tabs.forEach((tab, index) => {
  tab.addEventListener('click', () => select(index, false));
  tab.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowRight') { event.preventDefault(); select(index + 1, true); }
    if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') { event.preventDefault(); select(index - 1, true); }
    if (event.key === 'Home') { event.preventDefault(); select(0, true); }
    if (event.key === 'End') { event.preventDefault(); select(tabs.length - 1, true); }
  });
});
`,
    },
  ],
});

/* ------------------------------------------------------------------ *
 * breadcrumb
 * ------------------------------------------------------------------ */
defineComponent({
  id: 'breadcrumb',
  label: '面包屑',
  variants: [
    {
      id: 'primary',
      name: '层级路径链',
      description: '斜线分隔的层级路径，当前节点用 aria-current 标记，点击任意层级回到该位置。',
      structure: 'nav aria-label + ol 路径 + 分隔符 + 当前节点；全部为页内按钮，不外跳。',
      useWhen: 'PC 深层内容页的层级定位，用户需要明确当前位置与可回退节点。',
      css: `
.crumb-shell{display:grid;gap:10px;max-width:620px}
.crumb-list{display:flex;align-items:center;flex-wrap:wrap;gap:2px;list-style:none;margin:0;padding:0;font-size:.78rem}
.crumb-list li{display:flex;align-items:center;gap:2px;min-width:0}
.crumb-button{min-height:30px;padding:2px 5px;border:0;border-radius:5px;background:transparent;color:var(--muted);font-size:.78rem}
.crumb-button:hover{background:color-mix(in srgb,var(--accent) 7%,var(--surface));color:var(--text)}
.crumb-button[aria-current="page"]{color:var(--text);font-weight:620}
.crumb-sep{color:color-mix(in srgb,var(--muted) 65%,transparent);font-size:.7rem;padding:0 2px;user-select:none}
.crumb-context{padding:11px 13px;border:1px solid var(--border);border-radius:calc(var(--radius) * .65);background:color-mix(in srgb,var(--accent) 4%,var(--surface));font-size:.78rem;color:var(--muted)}
.crumb-context strong{display:block;color:var(--text);font-size:.82rem;margin-bottom:1px}
`,
      html: () => `<div class="crumb-shell" data-crumb-primary>
  <nav class="crumb-list" aria-label="示例路径面包屑">
    <ol class="crumb-list" style="display:contents">
      <li><button type="button" class="crumb-button" data-crumb="工作区">工作区</button><span class="crumb-sep" aria-hidden="true">/</span></li>
      <li><button type="button" class="crumb-button" data-crumb="资料">资料</button><span class="crumb-sep" aria-hidden="true">/</span></li>
      <li><button type="button" class="crumb-button" data-crumb="示例条目" aria-current="page">示例条目</button></li>
    </ol>
  </nav>
  <div class="crumb-context" aria-live="polite"><strong data-crumb-title>示例条目</strong><span data-crumb-copy>当前位于资料下的示例条目视图。</span></div>
</div>`,
      js: `
const copies = {
  '工作区': '当前位于示例工作区根节点。',
  '资料': '当前位于工作区下的资料集合。',
  '示例条目': '当前位于资料下的示例条目视图。'
};
const title = $('[data-crumb-title]');
const copy = $('[data-crumb-copy]');
$$('[data-crumb]').forEach((button) => {
  button.addEventListener('click', () => {
    $$('[data-crumb]').forEach((entry) => entry.removeAttribute('aria-current'));
    button.setAttribute('aria-current', 'page');
    const value = button.getAttribute('data-crumb');
    title.textContent = value;
    copy.textContent = copies[value];
    announce('已切换到' + value + '层级。');
  });
});
`,
    },
    {
      id: 'secondary',
      name: '步骤路径',
      description: '带编号的步骤路径用连线串联，已过步骤、当前步骤与待完成步骤有不同轮廓。',
      structure: 'ol 步骤链 + 圆形编号 + 连接线 + 步骤摘要；aria-current=step 标记当前位置。',
      useWhen: '多步流程的进度定位，PC 向导与 APP 表单都希望清楚前后步骤。',
      css: `
.step-crumb-shell{display:grid;gap:12px;max-width:660px}
.step-crumb{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:4px}
.step-crumb li{position:relative;display:grid;gap:4px;min-width:0}
.step-crumb li::before{content:"";position:absolute;top:11px;left:24px;right:-4px;height:1px;background:var(--border)}
.step-crumb li:last-child::before{display:none}
.step-crumb li[data-state="done"]::before{background:var(--accent)}
.step-crumb-button{display:grid;grid-template-columns:auto 1fr;align-items:center;gap:6px;border:0;background:transparent;text-align:left;padding:0;min-width:0;color:var(--muted)}
.step-index{position:relative;z-index:1;display:grid;place-items:center;width:23px;height:23px;border-radius:999px;border:1px solid var(--border);background:var(--surface);font-family:var(--mono);font-size:.6rem}
.step-crumb li[data-state="done"] .step-index{background:var(--accent);border-color:var(--accent);color:#fff}
.step-crumb li[data-state="current"] .step-index{border-color:var(--accent);color:var(--accent);font-weight:700}
.step-crumb-button strong{font-size:.74rem;font-weight:580;overflow-wrap:anywhere;padding-right:6px}
.step-crumb li[data-state="current"] .step-crumb-button strong{color:var(--text)}
.step-detail{padding:11px 13px;border:1px solid var(--border);border-radius:calc(var(--radius) * .65);font-size:.78rem;color:var(--muted);background:var(--surface)}
.step-detail strong{color:var(--text);font-size:.82rem;display:block;margin-bottom:1px}
@media (max-width: 380px){.step-crumb-button{grid-template-columns:auto;justify-items:center;text-align:center}.step-crumb-button strong{font-size:.68rem}.step-crumb li::before{left:12px;right:-8px}}
`,
      html: () => `<div class="step-crumb-shell" data-step-crumb>
  <nav aria-label="示例步骤面包屑">
    <ol class="step-crumb">
      <li data-state="done"><button type="button" class="step-crumb-button" data-step-crumb-button="1"><span class="step-index" aria-hidden="true">1</span><strong>选择资料</strong></button></li>
      <li data-state="current"><button type="button" class="step-crumb-button" data-step-crumb-button="2" aria-current="step"><span class="step-index" aria-hidden="true">2</span><strong>确认字段</strong></button></li>
      <li data-state="pending"><button type="button" class="step-crumb-button" data-step-crumb-button="3"><span class="step-index" aria-hidden="true">3</span><strong>完成整理</strong></button></li>
    </ol>
  </nav>
  <div class="step-detail" aria-live="polite"><strong data-step-crumb-title>确认字段</strong><span data-step-crumb-copy>检查字段名称与示例状态，确认后进入下一步。</span></div>
</div>`,
      js: `
const steps = [
  { title: '选择资料', copy: '从示例资料中选择要处理的范围。' },
  { title: '确认字段', copy: '检查字段名称与示例状态，确认后进入下一步。' },
  { title: '完成整理', copy: '查看整理结果并在当前页面完成示例流程。' }
];
$$('[data-step-crumb-button]').forEach((button) => {
  button.addEventListener('click', () => {
    const index = Number(button.getAttribute('data-step-crumb-button')) - 1;
    $$('[data-step-crumb-button]').forEach((entry, i) => {
      const li = entry.closest('li');
      li.setAttribute('data-state', i < index ? 'done' : i === index ? 'current' : 'pending');
      if (i === index) entry.setAttribute('aria-current', 'step'); else entry.removeAttribute('aria-current');
    });
    $('[data-step-crumb-title]').textContent = steps[index].title;
    $('[data-step-crumb-copy]').textContent = steps[index].copy;
    announce('当前步骤：' + steps[index].title + '。');
  });
});
`,
    },
    {
      id: 'expressive',
      name: '折叠路径',
      description: '中间层级过多时折叠为省略按钮，展开后补全路径，同时保持当前节点清晰。',
      structure: 'ol 路径 + 省略按钮 aria-expanded/aria-controls + 隐藏中间节点 + 当前节点；可收起。',
      useWhen: '深层路径在窄屏上会挤占标题空间，需要按需展开中间层级的场景。',
      css: `
.crumb-collapse{display:grid;gap:9px;max-width:620px}
.crumb-collapse-list{display:flex;align-items:center;flex-wrap:wrap;gap:2px;list-style:none;margin:0;padding:0;font-size:.78rem}
.crumb-collapse-list li{display:flex;align-items:center;gap:1px;min-width:0}
.crumb-ellipsis{display:grid;place-items:center;min-width:26px;height:28px;border:1px dashed var(--border);border-radius:6px;background:transparent;color:var(--muted);font-family:var(--mono);font-size:.72rem}
.crumb-ellipsis[aria-expanded="true"]{border-style:solid;color:var(--accent)}
.crumb-collapse .crumb-button{min-height:30px;padding:2px 5px;border:0;border-radius:5px;background:transparent;color:var(--muted);font-size:.78rem}
.crumb-collapse .crumb-button[aria-current="page"]{color:var(--text);font-weight:620}
.crumb-hidden{display:contents}
.crumb-hidden[hidden]{display:none}
.crumb-filter-note{font-size:.72rem;color:var(--muted)}
`,
      html: () => `<div class="crumb-collapse" data-crumb-collapse>
  <nav aria-label="可折叠示例面包屑">
    <ol class="crumb-collapse-list">
      <li><button type="button" class="crumb-button" data-collapse-crumb="工作区">工作区</button><span class="crumb-sep" aria-hidden="true">/</span></li>
      <li><button type="button" class="crumb-ellipsis" data-crumb-more aria-expanded="false" aria-controls="crumb-hidden-levels" aria-label="展开中间层级">…</button><span class="crumb-sep" aria-hidden="true">/</span></li>
      <li class="crumb-hidden" id="crumb-hidden-levels" hidden>
        <button type="button" class="crumb-button" data-collapse-crumb="资料">资料</button><span class="crumb-sep" aria-hidden="true">/</span>
        <button type="button" class="crumb-button" data-collapse-crumb="草稿">草稿</button><span class="crumb-sep" aria-hidden="true">/</span>
      </li>
      <li><button type="button" class="crumb-button" data-collapse-crumb="示例条目" aria-current="page">示例条目</button></li>
    </ol>
  </nav>
  <p class="crumb-filter-note" data-crumb-collapse-note>中间层级已折叠；当前位于“示例条目”。</p>
  <p class="status" data-crumb-collapse-status role="status">点击省略号展开中间层级。</p>
</div>`,
      js: `
const more = $('[data-crumb-more]');
const hiddenLevels = $('[data-crumb-hidden-levels]');
const note = $('[data-crumb-collapse-note]');
const status = $('[data-crumb-collapse-status]');
more.addEventListener('click', () => {
  const open = more.getAttribute('aria-expanded') !== 'true';
  more.setAttribute('aria-expanded', String(open));
  hiddenLevels.hidden = !open;
  more.textContent = open ? '−' : '…';
  more.setAttribute('aria-label', open ? '收起中间层级' : '展开中间层级');
  status.textContent = open ? '中间层级已展开。' : '中间层级已收起。';
  announce(status.textContent);
});
$$('[data-collapse-crumb]').forEach((button) => {
  button.addEventListener('click', () => {
    $$('[data-collapse-crumb]').forEach((entry) => entry.removeAttribute('aria-current'));
    button.setAttribute('aria-current', 'page');
    note.textContent = '当前位于“' + button.getAttribute('data-collapse-crumb') + '”。';
    status.textContent = '路径已切换到' + button.getAttribute('data-collapse-crumb') + '。';
    announce(status.textContent);
  });
});
`,
    },
  ],
});

/* ------------------------------------------------------------------ *
 * pagination
 * ------------------------------------------------------------------ */
defineComponent({
  id: 'pagination',
  label: '分页',
  variants: [
    {
      id: 'primary',
      name: '数字翻页',
      description: '上一页、编号与下一页组成标准数字分页，当前页使用 aria-current 标记。',
      structure: 'nav + 前后按钮 + 五个数字按钮 + 页码状态；按钮全部有可读标签。',
      useWhen: 'PC 列表或检索结果页，用户需要直接跳到某一页。',
      css: `
.pagination-shell{display:grid;gap:9px;max-width:620px}
.pagination{display:flex;align-items:center;gap:5px;flex-wrap:wrap}
.page-arrow{display:grid;place-items:center;width:32px;height:32px;border:1px solid var(--border);border-radius:7px;background:var(--surface);color:var(--text)}
.page-arrow:hover:not(:disabled){border-color:var(--accent);color:var(--accent)}
.page-arrow:disabled{opacity:.35;cursor:not-allowed}
.page-numbers{display:flex;gap:3px;flex-wrap:wrap}
.page-number{
  display:grid;place-items:center;min-width:32px;height:32px;padding:0 5px;
  border:1px solid transparent;border-radius:7px;background:transparent;color:var(--muted);font-size:.76rem;
}
.page-number:hover{background:color-mix(in srgb,var(--accent) 7%,var(--surface));color:var(--text)}
.page-number[aria-current="page"]{background:var(--accent);color:#fff;font-weight:650}
.pagination-info{font-size:.72rem;color:var(--muted)}
`,
      html: () => `<div class="pagination-shell" data-pagination-primary>
  <nav class="pagination" aria-label="示例结果分页">
    <button type="button" class="page-arrow" data-page-prev aria-label="上一页">${icon('chevronLeft', 'icon icon--sm')}</button>
    <div class="page-numbers" role="group" aria-label="页码">
      <button type="button" class="page-number" data-page-num="1" aria-current="page" aria-label="第 1 页">1</button>
      <button type="button" class="page-number" data-page-num="2" aria-label="第 2 页">2</button>
      <button type="button" class="page-number" data-page-num="3" aria-label="第 3 页">3</button>
      <button type="button" class="page-number" data-page-num="4" aria-label="第 4 页">4</button>
      <button type="button" class="page-number" data-page-num="5" aria-label="第 5 页">5</button>
    </div>
    <button type="button" class="page-arrow" data-page-next aria-label="下一页">${icon('chevronRight', 'icon icon--sm')}</button>
  </nav>
  <p class="pagination-info" data-page-status role="status">第 1 / 5 页 · 每页 20 条示例。</p>
</div>`,
      js: `
let page = 1;
const total = 5;
const prev = $('[data-page-prev]');
const next = $('[data-page-next]');
const status = $('[data-page-status]');
const render = () => {
  $$('[data-page-num]').forEach((button) => {
    const value = Number(button.getAttribute('data-page-num'));
    if (value === page) button.setAttribute('aria-current', 'page'); else button.removeAttribute('aria-current');
  });
  prev.disabled = page === 1;
  next.disabled = page === total;
  status.textContent = '第 ' + page + ' / ' + total + ' 页 · 每页 20 条示例。';
};
const go = (value) => {
  page = Math.max(1, Math.min(total, value));
  render();
  announce(status.textContent);
};
prev.addEventListener('click', () => go(page - 1));
next.addEventListener('click', () => go(page + 1));
$$('[data-page-num]').forEach((button) => button.addEventListener('click', () => go(Number(button.getAttribute('data-page-num')))));
render();
`,
    },
    {
      id: 'secondary',
      name: '简版翻页',
      description: '只保留上一页、当前页文本、下一页与每页条数，减少窄屏按钮数量。',
      structure: '单行紧凑分页 + 每页条数 select + 状态；数字不展开，翻页动作明确。',
      useWhen: 'APP 列表底部或 PC 侧栏，水平空间有限且用户主要逐页浏览。',
      css: `
.pagination-compact{display:grid;gap:8px;max-width:540px}
.compact-bar{
  display:flex;align-items:center;gap:5px;flex-wrap:wrap;
  padding:5px;border:1px solid var(--border);border-radius:999px;background:var(--surface);
}
.compact-arrow{display:grid;place-items:center;width:32px;height:32px;border:0;border-radius:999px;background:transparent;color:var(--text)}
.compact-arrow:hover:not(:disabled){background:color-mix(in srgb,var(--accent) 9%,var(--surface));color:var(--accent)}
.compact-arrow:disabled{opacity:.32;cursor:not-allowed}
.compact-label{flex:1;text-align:center;font-family:var(--mono);font-size:.72rem;color:var(--muted);min-width:110px}
.compact-size{display:flex;align-items:center;gap:5px;font-size:.7rem;color:var(--muted);flex-wrap:wrap}
.compact-size .select{width:auto;min-height:30px;padding:2px 24px 2px 7px;font-size:.7rem}
@media (max-width: 360px){.compact-bar{border-radius:calc(var(--radius) * .7)}.compact-label{order:3;flex-basis:100%}}
`,
      html: () => `<div class="pagination-compact" data-pagination-compact>
  <nav class="compact-bar" aria-label="示例简版分页">
    <button type="button" class="compact-arrow" data-compact-prev aria-label="上一页">${icon('chevronLeft', 'icon icon--sm')}</button>
    <span class="compact-label" data-compact-page aria-live="polite">第 1 / 8 页</span>
    <button type="button" class="compact-arrow" data-compact-next aria-label="下一页">${icon('chevronRight', 'icon icon--sm')}</button>
  </nav>
  <div class="row" style="justify-content:space-between">
    <label class="compact-size" for="compact-page-size">每页
      <select class="select" id="compact-page-size" data-compact-size>
        <option value="10">10 条</option>
        <option value="20" selected>20 条</option>
        <option value="50">50 条</option>
      </select>
    </label>
    <p class="status" data-compact-status role="status">共 8 页示例。</p>
  </div>
</div>`,
      js: `
let page = 1;
const total = 8;
const prev = $('[data-compact-prev]');
const next = $('[data-compact-next]');
const label = $('[data-compact-page]');
const size = $('[data-compact-size]');
const status = $('[data-compact-status]');
const render = () => {
  label.textContent = '第 ' + page + ' / ' + total + ' 页';
  prev.disabled = page === 1;
  next.disabled = page === total;
  status.textContent = '共 ' + total + ' 页示例，每页 ' + size.value + ' 条。';
};
const go = (value) => {
  page = Math.max(1, Math.min(total, value));
  render();
  announce('已翻到第 ' + page + ' 页。');
};
prev.addEventListener('click', () => go(page - 1));
next.addEventListener('click', () => go(page + 1));
size.addEventListener('change', () => {
  page = 1;
  render();
  announce('每页条数已改为 ' + size.value + '。');
});
render();
`,
    },
    {
      id: 'expressive',
      name: '进度点页',
      description: '页码以点状节点沿一条细线展开，当前节点放大，并同步右侧页面摘要。',
      structure: '点状页码组 + 连接轴线 + 当前页摘要卡；翻页同时更新节点和摘要。',
      useWhen: 'APP 轮播式结果或 PC 步骤型内容，页码数量少且希望强调当前位置。',
      css: `
.dot-pagination{display:grid;gap:12px;max-width:620px}
.dot-nav{display:flex;align-items:center;gap:7px;min-width:0}
.dot-arrow{display:grid;place-items:center;width:32px;height:32px;flex:none;border:1px solid var(--border);border-radius:8px;background:var(--surface);color:var(--text)}
.dot-arrow:disabled{opacity:.35;cursor:not-allowed}
.dot-track{position:relative;display:flex;align-items:center;justify-content:space-between;gap:0;flex:1;min-width:0;padding:0 5px}
.dot-track::before{content:"";position:absolute;left:12px;right:12px;top:50%;height:1px;background:var(--border);z-index:0}
.dot-page{
  position:relative;z-index:1;display:grid;place-items:center;width:25px;height:25px;
  border:1px solid var(--border);border-radius:999px;background:var(--surface);color:var(--muted);
  font-family:var(--mono);font-size:.58rem;padding:0;flex:none;transition:transform .14s ease,border-color .14s ease,background .14s ease;
}
.dot-page[aria-current="page"]{background:var(--accent);border-color:var(--accent);color:#fff;transform:scale(1.16);font-weight:700}
.dot-page:hover:not([aria-current="page"]){border-color:var(--accent);color:var(--accent)}
.dot-summary{
  display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;
  padding:10px 12px;border:1px solid var(--border);border-radius:calc(var(--radius) * .7);
  background:color-mix(in srgb,var(--accent) 5%,var(--surface));
}
.dot-summary strong{font-size:.8rem}
.dot-summary span{font-size:.7rem;color:var(--muted)}
@media (max-width: 360px){.dot-page{width:22px;height:22px;font-size:.54rem}}
`,
      html: () => `<div class="dot-pagination" data-pagination-dots>
  <div class="dot-nav">
    <button type="button" class="dot-arrow" data-dots-prev aria-label="上一页">${icon('chevronLeft', 'icon icon--sm')}</button>
    <div class="dot-track" role="group" aria-label="示例页码">
      <button type="button" class="dot-page" data-dot-page="1" aria-label="第 1 页" aria-current="page">1</button>
      <button type="button" class="dot-page" data-dot-page="2" aria-label="第 2 页">2</button>
      <button type="button" class="dot-page" data-dot-page="3" aria-label="第 3 页">3</button>
      <button type="button" class="dot-page" data-dot-page="4" aria-label="第 4 页">4</button>
    </div>
    <button type="button" class="dot-arrow" data-dots-next aria-label="下一页">${icon('chevronRight', 'icon icon--sm')}</button>
  </div>
  <div class="dot-summary" aria-live="polite">
    <strong data-dots-title>第 1 页 · 起始段落</strong>
    <span data-dots-copy>示例内容按页切换。</span>
  </div>
  <p class="status" data-dots-status role="status">当前第 1 页。</p>
</div>`,
      js: `
const titles = ['第 1 页 · 起始段落', '第 2 页 · 结构说明', '第 3 页 · 交互细节', '第 4 页 · 收束说明'];
const copies = ['示例内容按页切换。', '这一页集中说明结构。', '这一页集中说明交互。', '这一页收束示例。'];
let page = 1;
const total = 4;
const prev = $('[data-dots-prev]');
const next = $('[data-dots-next]');
const status = $('[data-dots-status]');
const render = () => {
  $$('[data-dot-page]').forEach((button) => {
    const value = Number(button.getAttribute('data-dot-page'));
    if (value === page) button.setAttribute('aria-current', 'page'); else button.removeAttribute('aria-current');
  });
  $('[data-dots-title]').textContent = titles[page - 1];
  $('[data-dots-copy]').textContent = copies[page - 1];
  prev.disabled = page === 1;
  next.disabled = page === total;
  status.textContent = '当前第 ' + page + ' 页。';
};
const go = (value) => {
  page = Math.max(1, Math.min(total, value));
  render();
  announce('已翻到第 ' + page + ' 页。');
};
prev.addEventListener('click', () => go(page - 1));
next.addEventListener('click', () => go(page + 1));
$$('[data-dot-page]').forEach((button) => button.addEventListener('click', () => go(Number(button.getAttribute('data-dot-page')))));
render();
`,
    },
  ],
});

/* ------------------------------------------------------------------ *
 * menu
 * ------------------------------------------------------------------ */
defineComponent({
  id: 'menu',
  label: '菜单',
  variants: [
    {
      id: 'primary',
      name: '下拉动作',
      description: '一个触发按钮打开动作菜单，方向键移动、Enter 执行、Esc 关闭并回到触发点。',
      structure: '触发按钮 + role=menu 的绝对定位动作列表 + 状态；焦点在菜单项之间移动。',
      useWhen: 'PC 行内操作收纳，动作数量少且需要键盘可操作的下拉菜单。',
      css: `
.menu-wrap{display:grid;gap:9px;max-width:430px;min-width:0}
.menu-anchor{position:relative;display:grid;justify-items:start;min-width:0}
.menu-trigger{display:inline-flex;align-items:center;gap:6px;justify-self:start}
.menu-list{
  position:absolute;z-index:8;top:calc(100% + 4px);left:0;width:min(230px, calc(100vw - 34px));
  margin:0;padding:4px;list-style:none;border:1px solid var(--border);border-radius:calc(var(--radius) * .7);
  background:var(--surface);box-shadow:0 20px 40px -24px rgba(20,30,22,.45);
}
.menu-item{
  display:flex;align-items:center;gap:7px;width:100%;padding:7px 8px;border:0;border-radius:6px;
  background:transparent;color:var(--text);font-size:.78rem;text-align:left;
}
.menu-item:hover,.menu-item:focus-visible{background:color-mix(in srgb,var(--accent) 9%,var(--surface));outline:none}
.menu-item .icon{color:var(--muted)}
.menu-item[data-danger="true"]{color:#9c3d2e}
.menu-sep{height:1px;background:var(--border);margin:3px 2px;padding:0}
`,
      html: () => `<div class="menu-wrap" data-menu-wrap>
  <div class="menu-anchor">
    <button type="button" class="btn btn--sm menu-trigger" data-menu-trigger aria-haspopup="menu" aria-expanded="false" aria-controls="menu-primary-list">更多动作 ${icon('chevronDown', 'icon icon--sm')}</button>
    <ul class="menu-list" id="menu-primary-list" role="menu" data-menu-list aria-labelledby="menu-primary-label" hidden>
      <li role="none"><span class="sr-only" id="menu-primary-label">示例动作菜单</span></li>
      <li role="none"><button type="button" class="menu-item" role="menuitem" data-menu-action="查看详情">${icon('eye', 'icon icon--sm')}查看详情</button></li>
      <li role="none"><button type="button" class="menu-item" role="menuitem" data-menu-action="加入清单">${icon('plus', 'icon icon--sm')}加入示例清单</button></li>
      <li role="none"><button type="button" class="menu-item" role="menuitem" data-menu-action="重命名">${icon('code', 'icon icon--sm')}重命名示例</button></li>
      <li class="menu-sep" role="separator"></li>
      <li role="none"><button type="button" class="menu-item" role="menuitem" data-menu-action="移除" data-danger="true">${icon('trash', 'icon icon--sm')}移除示例</button></li>
    </ul>
  </div>
  <p class="status" data-menu-status role="status">菜单尚未打开。</p>
</div>`,
      js: `
const trigger = $('[data-menu-trigger]');
const list = $('[data-menu-list]');
const status = $('[data-menu-status]');
const items = $$('[data-menu-list] [role="menuitem"]');
const open = () => {
  list.hidden = false;
  trigger.setAttribute('aria-expanded', 'true');
  items[0].focus();
};
const close = (focusTrigger) => {
  list.hidden = true;
  trigger.setAttribute('aria-expanded', 'false');
  if (focusTrigger) trigger.focus();
};
trigger.addEventListener('click', () => {
  if (list.hidden) open(); else close(true);
});
trigger.addEventListener('keydown', (event) => {
  if (event.key === 'ArrowDown') { event.preventDefault(); open(); }
});
items.forEach((item, index) => {
  item.addEventListener('click', () => {
    status.textContent = '已执行示例动作：' + item.getAttribute('data-menu-action') + '。';
    close(true);
    announce(status.textContent);
  });
  item.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowDown') { event.preventDefault(); items[(index + 1) % items.length].focus(); }
    if (event.key === 'ArrowUp') { event.preventDefault(); items[(index - 1 + items.length) % items.length].focus(); }
    if (event.key === 'Escape') { event.preventDefault(); close(true); }
  });
});
document.addEventListener('click', (event) => {
  if (!list.hidden && !event.target.closest('[data-menu-wrap]')) close(false);
});
`,
    },
    {
      id: 'secondary',
      name: '工具菜单',
      description: '图标工具按钮直接改变示例文本格式，更多动作收进同一个菜单弹层。',
      structure: '图标工具条（独立 aria-pressed）+ 更多动作菜单 + 状态；两种动作层级清楚分开。',
      useWhen: 'PC 编辑器或内容工具栏，常用格式外露、低频动作收纳。',
      css: `
.toolbar-menu-shell{display:grid;gap:10px;max-width:600px}
.toolbar-row{display:flex;align-items:center;gap:4px;flex-wrap:wrap;position:relative}
.toolbar-icon{display:grid;place-items:center;width:34px;height:34px;border:1px solid transparent;border-radius:7px;background:transparent;color:var(--muted)}
.toolbar-icon:hover{background:color-mix(in srgb,var(--accent) 7%,var(--surface));color:var(--text)}
.toolbar-icon[aria-pressed="true"]{background:color-mix(in srgb,var(--accent) 12%,var(--surface));border-color:color-mix(in srgb,var(--accent) 28%,var(--border));color:var(--accent)}
.toolbar-divider{width:1px;height:20px;background:var(--border);margin:0 3px}
.toolbar-more{display:inline-flex;align-items:center;gap:4px;margin-left:auto}
.sample-text{
  border:1px solid var(--border);border-radius:calc(var(--radius) * .7);padding:12px 14px;
  min-height:70px;font-size:.84rem;line-height:1.6;background:color-mix(in srgb,var(--canvas) 25%,var(--surface));
}
.sample-text strong{font-weight:750}
.sample-text em{font-style:italic;color:var(--accent)}
.sample-text[data-underline="true"]{text-decoration:underline;text-underline-offset:3px}
.toolbar-menu-list{
  position:absolute;z-index:8;right:0;top:calc(100% + 4px);width:200px;margin:0;padding:4px;list-style:none;
  border:1px solid var(--border);border-radius:calc(var(--radius) * .7);background:var(--surface);
  box-shadow:0 20px 40px -24px rgba(20,30,22,.45);
}
`,
      html: () => `<div class="toolbar-menu-shell" data-toolbar-menu>
  <div class="toolbar-row">
    <button type="button" class="toolbar-icon" data-format="bold" aria-pressed="false" aria-label="切换加粗">B</button>
    <button type="button" class="toolbar-icon" data-format="italic" aria-pressed="false" aria-label="切换斜体">I</button>
    <button type="button" class="toolbar-icon" data-format="underline" aria-pressed="false" aria-label="切换下划线">U</button>
    <span class="toolbar-divider" aria-hidden="true"></span>
    <button type="button" class="toolbar-icon" data-format="clear" aria-label="清除全部格式">${icon('refresh', 'icon icon--sm')}</button>
    <span class="toolbar-more">
      <button type="button" class="btn btn--sm" data-tool-more aria-haspopup="menu" aria-expanded="false" aria-controls="tool-menu-list">更多 ${icon('chevronDown', 'icon icon--sm')}</button>
      <ul class="toolbar-menu-list" id="tool-menu-list" role="menu" data-tool-list aria-label="更多格式动作" hidden>
        <li role="none"><button type="button" class="menu-item" role="menuitem" data-tool-action="复制摘要">复制示例摘要</button></li>
        <li role="none"><button type="button" class="menu-item" role="menuitem" data-tool-action="重置文本">重置示例文本</button></li>
      </ul>
    </span>
  </div>
  <p class="sample-text" data-format-sample>这段示例文字会随工具栏动作改变格式，<strong>加粗</strong>、<em>斜体</em>与下划线都作用在同一段内容上。</p>
  <p class="status" data-toolbar-status role="status">格式工具就绪。</p>
</div>`,
      js: `
const sample = $('[data-format-sample]');
const status = $('[data-toolbar-status]');
const more = $('[data-tool-more]');
const list = $('[data-tool-list]');
const state = { bold: false, italic: false, underline: false };
const paint = () => {
  sample.style.fontWeight = state.bold ? '700' : '';
  sample.style.fontStyle = state.italic ? 'italic' : '';
  sample.setAttribute('data-underline', String(state.underline));
  $$('[data-format]').forEach((button) => {
    const key = button.getAttribute('data-format');
    if (key in state) button.setAttribute('aria-pressed', String(state[key]));
  });
};
$$('[data-format]').forEach((button) => {
  button.addEventListener('click', () => {
    const key = button.getAttribute('data-format');
    if (key === 'clear') {
      state.bold = false; state.italic = false; state.underline = false;
      paint();
      status.textContent = '已清除示例文本格式。';
      announce(status.textContent);
      return;
    }
    state[key] = !state[key];
    paint();
    status.textContent = '已切换' + (key === 'bold' ? '加粗' : key === 'italic' ? '斜体' : '下划线') + '。';
    announce(status.textContent);
  });
});
more.addEventListener('click', () => {
  list.hidden = !list.hidden;
  more.setAttribute('aria-expanded', String(!list.hidden));
  if (!list.hidden) list.querySelector('[role="menuitem"]').focus();
});
$$('[data-tool-action]').forEach((item) => item.addEventListener('click', () => {
  if (item.getAttribute('data-tool-action') === '重置文本') {
    sample.textContent = '这段示例文字会随工具栏动作改变格式，加粗、斜体与下划线都作用在同一段内容上。';
    state.bold = false; state.italic = false; state.underline = false; paint();
  }
  status.textContent = '已执行示例工具动作：' + item.getAttribute('data-tool-action') + '。';
  list.hidden = true;
  more.setAttribute('aria-expanded', 'false');
  more.focus();
  announce(status.textContent);
}));
document.addEventListener('click', (event) => {
  if (!list.hidden && !event.target.closest('[data-toolbar-menu]')) {
    list.hidden = true;
    more.setAttribute('aria-expanded', 'false');
  }
});
`,
    },
    {
      id: 'expressive',
      name: '横向菜单栏',
      description: '横向菜单栏并列三个入口，每个入口展开独立动作菜单，左右方向键可在入口间移动。',
      structure: 'role=menubar 横向入口 + 各自 role=menu 弹层 + 状态；桌面应用式菜单组织。',
      useWhen: 'PC 工作台需要把不同类别的低频动作放进一个紧凑菜单栏，APP 上自动换行。',
      css: `
.menubar-shell{display:grid;gap:10px;max-width:640px;min-width:0}
.menubar{
  display:flex;align-items:center;gap:2px;flex-wrap:wrap;position:relative;
  border:1px solid var(--border);border-radius:calc(var(--radius) * .7);padding:4px;
  background:color-mix(in srgb,var(--canvas) 32%,var(--surface));
}
.menubar-trigger{min-height:30px;padding:0 9px;border:0;border-radius:6px;background:transparent;color:var(--muted);font-size:.76rem}
.menubar-trigger:hover{background:color-mix(in srgb,var(--accent) 7%,var(--surface));color:var(--text)}
.menubar-trigger[aria-expanded="true"]{background:var(--surface);color:var(--text)}
.menubar-menu{
  position:absolute;z-index:8;top:calc(100% + 4px);left:5px;width:215px;margin:0;padding:4px;list-style:none;
  border:1px solid var(--border);border-radius:calc(var(--radius) * .65);background:var(--surface);
  box-shadow:0 20px 40px -24px rgba(20,30,22,.45);
}
.menubar-menu[data-owner="view"]{left:auto;right:5px}
.menubar-demo{
  padding:12px 14px;border:1px dashed var(--border);border-radius:calc(var(--radius) * .7);
  min-height:82px;display:grid;gap:3px;align-content:center;font-size:.78rem;color:var(--muted);
}
.menubar-demo strong{color:var(--text);font-size:.84rem}
@media (max-width: 380px){.menubar-menu{width:min(215px, calc(100vw - 42px));left:0;right:0;margin:0 auto}.menubar-grow{flex:1}}
`,
      html: () => `<div class="menubar-shell" data-menubar>
  <div class="menubar" role="menubar" aria-label="示例菜单栏">
    <button type="button" class="menubar-trigger" role="menuitem" aria-haspopup="true" aria-expanded="false" aria-controls="menubar-file-menu" data-menubar-trigger="file">文件</button>
    <button type="button" class="menubar-trigger" role="menuitem" aria-haspopup="true" aria-expanded="false" aria-controls="menubar-edit-menu" data-menubar-trigger="edit">整理</button>
    <button type="button" class="menubar-trigger" role="menuitem" aria-haspopup="true" aria-expanded="false" aria-controls="menubar-view-menu" data-menubar-trigger="view">查看</button>
    <ul class="menubar-menu" id="menubar-file-menu" role="menu" data-menubar-menu="file" hidden>
      <li role="none"><button type="button" class="menu-item" role="menuitem" data-menubar-action="打开示例">打开示例</button></li>
      <li role="none"><button type="button" class="menu-item" role="menuitem" data-menubar-action="新建示例">新建示例</button></li>
    </ul>
    <ul class="menubar-menu" id="menubar-edit-menu" role="menu" data-menubar-menu="edit" hidden>
      <li role="none"><button type="button" class="menu-item" role="menuitem" data-menubar-action="整理字段">整理字段</button></li>
      <li role="none"><button type="button" class="menu-item" role="menuitem" data-menubar-action="清理空项">清理空项</button></li>
    </ul>
    <ul class="menubar-menu" id="menubar-view-menu" role="menu" data-menubar-menu="view" hidden>
      <li role="none"><button type="button" class="menu-item" role="menuitem" data-menubar-action="切换网格">切换网格</button></li>
      <li role="none"><button type="button" class="menu-item" role="menuitem" data-menubar-action="切换列表">切换列表</button></li>
    </ul>
  </div>
  <div class="menubar-demo" aria-live="polite">
    <span class="kicker" style="margin:0">菜单结果</span>
    <strong data-menubar-result>尚未选择动作</strong>
    <span>菜单栏本身不跳转页面。</span>
  </div>
  <p class="status" data-menubar-status role="status">菜单栏已就绪。</p>
</div>`,
      js: `
const triggers = $$('[data-menubar-trigger]');
const result = $('[data-menubar-result]');
const status = $('[data-menubar-status]');
const closeAll = () => {
  $$('[data-menubar-menu]').forEach((menu) => { menu.hidden = true; });
  triggers.forEach((trigger) => trigger.setAttribute('aria-expanded', 'false'));
};
const open = (trigger) => {
  closeAll();
  const key = trigger.getAttribute('data-menubar-trigger');
  const menu = $('[data-menubar-menu="' + key + '"]');
  menu.hidden = false;
  trigger.setAttribute('aria-expanded', 'true');
  const first = menu.querySelector('[role="menuitem"]');
  if (first) first.focus();
};
triggers.forEach((trigger, index) => {
  trigger.addEventListener('click', () => {
    if (trigger.getAttribute('aria-expanded') === 'true') closeAll(); else open(trigger);
  });
  trigger.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowRight') { event.preventDefault(); triggers[(index + 1) % triggers.length].focus(); }
    if (event.key === 'ArrowLeft') { event.preventDefault(); triggers[(index - 1 + triggers.length) % triggers.length].focus(); }
    if (event.key === 'ArrowDown') { event.preventDefault(); open(trigger); }
    if (event.key === 'Escape') { closeAll(); }
  });
});
$$('[data-menubar-menu] [role="menuitem"]').forEach((item) => {
  item.addEventListener('click', () => {
    result.textContent = '已执行：' + item.getAttribute('data-menubar-action');
    status.textContent = '菜单动作已完成（仅当前页面）。';
    closeAll();
    announce(status.textContent);
  });
  item.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') { event.preventDefault(); closeAll(); triggers[0].focus(); }
  });
});
document.addEventListener('click', (event) => {
  if (!event.target.closest('[data-menubar]')) closeAll();
});
`,
    },
  ],
});

/* ------------------------------------------------------------------ *
 * tooltip
 * ------------------------------------------------------------------ */
defineComponent({
  id: 'tooltip',
  label: '提示气泡',
  variants: [
    {
      id: 'primary',
      name: '悬停提示',
      description: '悬停或聚焦触发按钮时出现短提示，触屏也可点按固定，Esc 关闭。',
      structure: '触发按钮 aria-describedby + role=tooltip 浮层 + 状态行；不夺取焦点。',
      useWhen: 'PC 上解释图标或短标签，提示文本只有一句且不包含交互。',
      css: `
.tooltip-demo{position:relative;display:grid;gap:9px;max-width:480px;padding-bottom:38px}
.tip-trigger{justify-self:start}
.tooltip-bubble{
  position:absolute;z-index:9;left:0;top:calc(100% - 20px);
  width:min(270px, calc(100vw - 34px));padding:7px 9px;
  border:1px solid var(--border);border-radius:7px;background:var(--text);color:var(--surface);
  font-size:.71rem;line-height:1.45;box-shadow:0 12px 24px -18px rgba(0,0,0,.5);
}
.tooltip-bubble::before{
  content:"";position:absolute;left:18px;top:-4px;width:7px;height:7px;
  background:var(--text);transform:rotate(45deg);
}
`,
      html: () => `<div class="tooltip-demo" data-tooltip>
  <span class="label" id="tooltip-label">示例操作</span>
  <button type="button" class="btn btn--sm tip-trigger" data-tip-trigger aria-describedby="tooltip-bubble" aria-labelledby="tooltip-label tooltip-trigger-copy"><span id="tooltip-trigger-copy">查看示例</span> ${icon('info', 'icon icon--sm')}</button>
  <div class="tooltip-bubble" id="tooltip-bubble" role="tooltip" data-tip-bubble hidden>打开当前示例的只读摘要；不会跳转或访问外部内容。</div>
  <p class="status" data-tip-status role="status">悬停或聚焦按钮查看提示。</p>
</div>`,
      js: `
const trigger = $('[data-tip-trigger]');
const bubble = $('[data-tip-bubble]');
const status = $('[data-tip-status]');
let pinned = false;
const show = (reason) => {
  bubble.hidden = false;
  status.textContent = reason === 'focus' ? '提示已通过键盘焦点显示。' : '提示已显示。';
};
const hide = () => {
  if (pinned) return;
  bubble.hidden = true;
  status.textContent = '提示已隐藏。';
};
trigger.addEventListener('mouseenter', () => show('hover'));
trigger.addEventListener('mouseleave', hide);
trigger.addEventListener('focus', () => show('focus'));
trigger.addEventListener('blur', () => { if (!pinned) hide(); });
trigger.addEventListener('click', () => {
  pinned = !pinned;
  bubble.hidden = !pinned;
  status.textContent = pinned ? '提示已固定，按 Esc 或再次点按关闭。' : '提示已关闭。';
  announce(status.textContent);
});
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && !bubble.hidden) {
    pinned = false;
    bubble.hidden = true;
    trigger.focus();
    status.textContent = '提示已关闭。';
  }
});
`,
    },
    {
      id: 'secondary',
      name: '点按提示',
      description: '信息图标按钮控制一段字段说明，点按展开，点击外部或 Esc 收起。',
      structure: '标签行 + 图标按钮 aria-expanded/controls + tooltip 浮层；专为触控和明确开关。',
      useWhen: 'APP 表单字段旁的短解释，用户需要主动点按并清楚提示是否打开。',
      css: `
.tip-click-row{position:relative;display:flex;align-items:center;gap:7px;max-width:480px;padding-bottom:62px;flex-wrap:wrap}
.tip-click-row .field-label{font-size:.82rem;font-weight:600}
.tip-icon-button{display:grid;place-items:center;width:30px;height:30px;border:1px solid var(--border);border-radius:999px;background:var(--surface);color:var(--muted)}
.tip-icon-button:hover,.tip-icon-button[aria-expanded="true"]{border-color:var(--accent);color:var(--accent)}
.tip-click-bubble{
  position:absolute;top:calc(100% - 54px);left:0;width:min(300px, calc(100vw - 34px));
  padding:9px 11px;border:1px solid var(--border);border-radius:calc(var(--radius) * .65);
  background:var(--surface);box-shadow:0 18px 36px -24px rgba(20,30,22,.5);font-size:.72rem;line-height:1.5;color:var(--muted);
}
`,
      html: () => `<div class="tip-click-row" data-tip-click>
  <span class="field-label" id="tip-field-label">示例字段名称</span>
  <button type="button" class="tip-icon-button" data-tip-click-button aria-label="查看示例字段说明" aria-expanded="false" aria-controls="tip-click-bubble">${icon('info', 'icon icon--sm')}</button>
  <div class="tip-click-bubble" id="tip-click-bubble" role="tooltip" data-tip-click-bubble hidden>
    字段名称用于区分同一组内的示例条目，不会同步到外部系统。
  </div>
  <p class="status" style="flex-basis:100%" data-tip-click-status role="status">提示未打开。</p>
</div>`,
      js: `
const button = $('[data-tip-click-button]');
const bubble = $('[data-tip-click-bubble]');
const status = $('[data-tip-click-status]');
const set = (open) => {
  bubble.hidden = !open;
  button.setAttribute('aria-expanded', String(open));
  status.textContent = open ? '字段说明已打开。' : '字段说明已关闭。';
};
button.addEventListener('click', () => {
  set(bubble.hidden);
  announce(status.textContent);
});
document.addEventListener('click', (event) => {
  if (!event.target.closest('[data-tip-click]')) set(false);
});
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && !bubble.hidden) {
    set(false);
    button.focus();
  }
});
`,
    },
    {
      id: 'expressive',
      name: '快捷键提示',
      description: '按钮上的 kbd 标记显示快捷键，悬停出现说明，按 K 会真正触发同一个示例动作。',
      structure: '带 kbd 的触发按钮 + 快捷键提示浮层 + 动作状态；键盘与鼠标共享一个处理函数。',
      useWhen: 'PC 工具按钮需要让用户发现快捷键，同时保留可点按的触控入口。',
      css: `
.shortcut-tip{position:relative;display:grid;gap:9px;max-width:460px;padding-bottom:56px}
.shortcut-trigger{justify-self:start}
.shortcut-trigger kbd{
  margin-left:3px;padding:1px 4px;border:1px solid var(--border);border-radius:4px;
  font-family:var(--mono);font-size:.6rem;color:var(--muted);background:var(--surface);
}
.shortcut-popover{
  position:absolute;z-index:9;left:0;top:calc(100% - 44px);width:min(280px, calc(100vw - 34px));
  padding:8px 10px;border:1px solid var(--border);border-radius:7px;background:var(--text);color:var(--surface);
  font-size:.71rem;line-height:1.5;box-shadow:0 14px 28px -20px rgba(0,0,0,.5);
}
.shortcut-popover kbd{font-family:var(--mono);border:1px solid color-mix(in srgb,var(--surface) 40%,transparent);border-radius:3px;padding:0 3px}
`,
      html: () => `<div class="shortcut-tip" data-shortcut-tip>
  <span class="label" id="shortcut-label">示例检查</span>
  <button type="button" class="btn btn--sm shortcut-trigger" data-shortcut-trigger aria-describedby="shortcut-bubble" aria-labelledby="shortcut-label shortcut-copy">运行示例检查 <kbd>K</kbd><span class="sr-only">快捷键 K</span></button>
  <div class="shortcut-popover" id="shortcut-bubble" role="tooltip" data-shortcut-bubble hidden>按 <kbd>K</kbd> 或点击按钮运行示例检查；不会访问网络。</div>
  <p class="status" data-shortcut-status role="status">尚未运行检查。</p>
</div>`,
      js: `
const trigger = $('[data-shortcut-trigger]');
const bubble = $('[data-shortcut-bubble]');
const status = $('[data-shortcut-status]');
let runs = 0;
const run = () => {
  runs += 1;
  status.textContent = '示例检查已完成 · 第 ' + runs + ' 次（仅当前页面）。';
  announce(status.textContent);
};
trigger.addEventListener('click', run);
trigger.addEventListener('mouseenter', () => { bubble.hidden = false; });
trigger.addEventListener('mouseleave', () => { bubble.hidden = true; });
trigger.addEventListener('focus', () => { bubble.hidden = false; });
trigger.addEventListener('blur', () => { bubble.hidden = true; });
document.addEventListener('keydown', (event) => {
  if (event.key.toLowerCase() !== 'k') return;
  if (event.target.matches('input, textarea, select')) return;
  event.preventDefault();
  run();
});
`,
    },
  ],
});

/* ------------------------------------------------------------------ *
 * popover
 * ------------------------------------------------------------------ */
defineComponent({
  id: 'popover',
  label: '浮层',
  variants: [
    {
      id: 'primary',
      name: '锚点浮层',
      description: '按钮在锚点下方打开非模态浮层，包含标题、说明与一个动作，点击外部可关闭。',
      structure: '触发按钮 + role=dialog 非模态浮层 + 关闭按钮 + 状态；打开后焦点进入浮层。',
      useWhen: 'PC 行内查看补充说明，不希望像 modal 一样阻断页面其余内容。',
      css: `
.popover-anchor{position:relative;display:grid;gap:9px;max-width:470px;padding-bottom:8px}
.popover-panel{
  position:absolute;z-index:9;top:calc(100% + 5px);left:0;
  width:min(320px, calc(100vw - 34px));padding:12px;
  border:1px solid var(--border);border-radius:calc(var(--radius) * .75);
  background:var(--surface);box-shadow:0 22px 46px -26px rgba(20,30,22,.5);
  display:grid;gap:7px;
}
.popover-panel[hidden]{display:none}
.popover-head{display:flex;align-items:start;justify-content:space-between;gap:8px}
.popover-head h2{margin:0;font-size:.86rem}
.popover-close{display:grid;place-items:center;width:26px;height:26px;border:0;border-radius:6px;background:transparent;color:var(--muted)}
.popover-close:hover{background:color-mix(in srgb,var(--accent) 8%,var(--surface));color:var(--text)}
.popover-panel p{margin:0;color:var(--muted);font-size:.74rem;line-height:1.5}
.popover-panel .row{margin-top:2px}
`,
      html: () => `<div class="popover-anchor" data-popover>
  <button type="button" class="btn btn--sm" data-popover-trigger aria-expanded="false" aria-controls="popover-panel" aria-haspopup="dialog">查看示例说明</button>
  <div class="popover-panel" id="popover-panel" data-popover-panel role="dialog" aria-labelledby="popover-title" hidden>
    <div class="popover-head">
      <h2 id="popover-title">示例说明</h2>
      <button type="button" class="popover-close" data-popover-close aria-label="关闭示例说明">${icon('close', 'icon icon--sm')}</button>
    </div>
    <p>浮层是非模态的：背景内容仍可阅读，但焦点会先进入此面板。</p>
    <div class="row">
      <button type="button" class="btn btn--sm btn--solid" data-popover-action>标记已读</button>
      <span class="status" data-popover-inline role="status">未标记</span>
    </div>
  </div>
  <p class="status" data-popover-status role="status">浮层尚未打开。</p>
</div>`,
      js: `
const trigger = $('[data-popover-trigger]');
const panel = $('[data-popover-panel]');
const closeButton = $('[data-popover-close]');
const status = $('[data-popover-status]');
const inline = $('[data-popover-inline]');
const open = () => {
  panel.hidden = false;
  trigger.setAttribute('aria-expanded', 'true');
  closeButton.focus();
  status.textContent = '示例浮层已打开。';
};
const close = (focusTrigger) => {
  panel.hidden = true;
  trigger.setAttribute('aria-expanded', 'false');
  status.textContent = '示例浮层已关闭。';
  if (focusTrigger) trigger.focus();
};
trigger.addEventListener('click', () => {
  if (panel.hidden) open(); else close(true);
});
closeButton.addEventListener('click', () => close(true));
$('[data-popover-action]').addEventListener('click', () => {
  inline.textContent = '已标记';
  status.textContent = '示例说明已标记为已读。';
  announce(status.textContent);
});
document.addEventListener('click', (event) => {
  if (!panel.hidden && !event.target.closest('[data-popover]')) close(false);
});
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && !panel.hidden) close(true);
});
`,
    },
    {
      id: 'secondary',
      name: '表单浮层',
      description: '快速重命名浮层内嵌输入与校验，提交成功后关闭并把新名称写回页面。',
      structure: '触发按钮 + 含表单的 role=dialog 浮层 + 错误提示 + 回写标签；Esc/取消关闭。',
      useWhen: 'PC 列表行内快速改名或补充短值，避免打开完整 modal 的中断。',
      css: `
.rename-anchor{position:relative;display:grid;gap:9px;max-width:480px;padding-bottom:6px}
.rename-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.rename-row strong{font-size:.86rem}
.rename-panel{
  position:absolute;z-index:9;top:calc(100% + 5px);left:0;width:min(330px, calc(100vw - 34px));
  padding:12px;border:1px solid var(--border);border-radius:calc(var(--radius) * .75);
  background:var(--surface);box-shadow:0 22px 46px -26px rgba(20,30,22,.5);display:grid;gap:8px;
}
.rename-panel[hidden]{display:none}
.rename-panel h2{margin:0;font-size:.84rem}
.rename-panel .input{min-height:36px;font-size:.8rem}
.rename-panel .rename-error{min-height:1em;margin:0;color:#9c3d2e;font-size:.7rem}
.rename-actions{display:flex;justify-content:flex-end;gap:6px;flex-wrap:wrap}
`,
      html: () => `<div class="rename-anchor" data-rename-popover>
  <div class="rename-row">
    <strong data-rename-value>示例条目 A</strong>
    <button type="button" class="btn btn--sm" data-rename-trigger aria-expanded="false" aria-controls="rename-panel" aria-haspopup="dialog">重命名</button>
  </div>
  <div class="rename-panel" id="rename-panel" data-rename-panel role="dialog" aria-labelledby="rename-title" hidden>
    <h2 id="rename-title">重命名示例条目</h2>
    <label class="sr-only" for="rename-input">新的示例条目名称</label>
    <input class="input" id="rename-input" data-rename-input type="text" autocomplete="off" maxlength="30" placeholder="输入新的名称">
    <p class="rename-error" data-rename-error role="alert"></p>
    <div class="rename-actions">
      <button type="button" class="btn btn--sm" data-rename-cancel>取消</button>
      <button type="button" class="btn btn--sm btn--solid" data-rename-save>保存</button>
    </div>
  </div>
  <p class="status" data-rename-status role="status">名称尚未修改。</p>
</div>`,
      js: `
const trigger = $('[data-rename-trigger]');
const panel = $('[data-rename-panel]');
const input = $('[data-rename-input]');
const error = $('[data-rename-error]');
const value = $('[data-rename-value]');
const status = $('[data-rename-status]');
const open = () => {
  panel.hidden = false;
  trigger.setAttribute('aria-expanded', 'true');
  input.value = value.textContent;
  error.textContent = '';
  input.focus();
  input.select();
};
const close = (focusTrigger) => {
  panel.hidden = true;
  trigger.setAttribute('aria-expanded', 'false');
  if (focusTrigger) trigger.focus();
};
trigger.addEventListener('click', () => { if (panel.hidden) open(); else close(true); });
$('[data-rename-cancel]').addEventListener('click', () => {
  close(true);
  status.textContent = '已取消重命名。';
});
$('[data-rename-save]').addEventListener('click', () => {
  const next = input.value.trim();
  if (next.length < 2) {
    error.textContent = '名称至少需要 2 个字符。';
    input.focus();
    return;
  }
  value.textContent = next;
  close(true);
  status.textContent = '示例条目已重命名为“' + next + '”。';
  announce(status.textContent);
});
document.addEventListener('click', (event) => {
  if (!panel.hidden && !event.target.closest('[data-rename-popover]')) close(false);
});
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && !panel.hidden) close(true);
});
`,
    },
    {
      id: 'expressive',
      name: '行内调整浮层',
      description: '在信息行旁打开带箭头的调整浮层，选择视图后应用到示例行本身。',
      structure: '信息行 + 锚定浮层（含 radio 与预览） + 应用按钮 + 箭头；上下文紧贴触发点。',
      useWhen: 'APP 列表行内快速调整展示方式，浮层需要明确来源并与被改写的行对应。',
      css: `
.context-popover{position:relative;display:grid;gap:9px;max-width:560px;padding-bottom:10px}
.context-row{
  display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;
  padding:10px 12px;border:1px solid var(--border);border-radius:calc(var(--radius) * .7);background:var(--surface);
}
.context-copy{display:grid;gap:1px;min-width:0}
.context-copy strong{font-size:.82rem}
.context-copy small{font-size:.7rem;color:var(--muted)}
.context-panel{
  position:absolute;z-index:9;top:calc(100% + 8px);right:0;width:min(310px, calc(100vw - 34px));
  padding:12px;border:1px solid var(--border);border-radius:calc(var(--radius) * .75);
  background:var(--surface);box-shadow:0 22px 46px -26px rgba(20,30,22,.5);display:grid;gap:8px;
}
.context-panel::before{content:"";position:absolute;right:24px;top:-4px;width:8px;height:8px;background:var(--surface);border-left:1px solid var(--border);border-top:1px solid var(--border);transform:rotate(45deg)}
.context-panel[hidden]{display:none}
.context-panel h2{margin:0;font-size:.84rem}
.context-choices{display:grid;gap:4px;border:0;padding:0;margin:0}
.context-choice{display:flex;align-items:center;gap:7px;padding:6px 7px;border:1px solid var(--border);border-radius:7px;font-size:.75rem;cursor:pointer}
.context-choice:has(input:checked){border-color:var(--accent);background:color-mix(in srgb,var(--accent) 6%,var(--surface))}
.context-choice input{width:16px;height:16px;accent-color:var(--accent);margin:0}
.context-actions{display:flex;justify-content:flex-end;gap:6px;flex-wrap:wrap}
.context-preview{padding:8px 10px;border-radius:7px;background:color-mix(in srgb,var(--accent) 5%,var(--surface));font-size:.72rem;color:var(--muted)}
@media (max-width: 380px){.context-panel{right:0}}
`,
      html: () => `<div class="context-popover" data-context-popover>
  <div class="context-row">
    <div class="context-copy">
      <strong data-context-value>示例列表 · 网格</strong>
      <small>行内调整只影响当前示例预览。</small>
    </div>
    <button type="button" class="btn btn--sm" data-context-trigger aria-expanded="false" aria-controls="context-panel" aria-haspopup="dialog">调整视图 ${icon('chevronDown', 'icon icon--sm')}</button>
  </div>
  <div class="context-panel" id="context-panel" data-context-panel role="dialog" aria-labelledby="context-title" hidden>
    <h2 id="context-title">调整示例视图</h2>
    <fieldset class="context-choices">
      <legend class="sr-only">选择示例视图</legend>
      <label class="context-choice"><input type="radio" name="context-view" value="网格" checked>网格视图</label>
      <label class="context-choice"><input type="radio" name="context-view" value="列表">列表视图</label>
      <label class="context-choice"><input type="radio" name="context-view" value="紧凑">紧凑视图</label>
    </fieldset>
    <div class="context-preview" data-context-preview>预览：并列卡片，适合比较。</div>
    <div class="context-actions">
      <button type="button" class="btn btn--sm" data-context-cancel>取消</button>
      <button type="button" class="btn btn--sm btn--solid" data-context-apply>应用</button>
    </div>
  </div>
  <p class="status" data-context-status role="status">视图尚未更改。</p>
</div>`,
      js: `
const trigger = $('[data-context-trigger]');
const panel = $('[data-context-panel]');
const value = $('[data-context-value]');
const preview = $('[data-context-preview]');
const status = $('[data-context-status]');
const descriptions = { '网格': '预览：并列卡片，适合比较。', '列表': '预览：逐行信息，适合连续阅读。', '紧凑': '预览：压缩行距，适合快速扫读。' };
const open = () => {
  panel.hidden = false;
  trigger.setAttribute('aria-expanded', 'true');
  const checked = $('input[name="context-view"]:checked');
  if (checked) checked.focus();
  status.textContent = '行内调整浮层已打开。';
};
const close = (focusTrigger) => {
  panel.hidden = true;
  trigger.setAttribute('aria-expanded', 'false');
  if (focusTrigger) trigger.focus();
};
trigger.addEventListener('click', () => { if (panel.hidden) open(); else close(true); });
$$('input[name="context-view"]').forEach((input) => input.addEventListener('change', () => {
  preview.textContent = descriptions[input.value];
}));
$('[data-context-cancel]').addEventListener('click', () => {
  close(true);
  status.textContent = '已取消视图调整。';
});
$('[data-context-apply]').addEventListener('click', () => {
  const checked = $('input[name="context-view"]:checked');
  const next = checked ? checked.value : '网格';
  value.textContent = '示例列表 · ' + next;
  close(true);
  status.textContent = '示例视图已切换为' + next + '（仅当前页面）。';
  announce(status.textContent);
});
document.addEventListener('click', (event) => {
  if (!panel.hidden && !event.target.closest('[data-context-popover]')) close(false);
});
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && !panel.hidden) close(true);
});
`,
    },
  ],
});

/* ------------------------------------------------------------------ *
 * accordion
 * ------------------------------------------------------------------ */
defineComponent({
  id: 'accordion',
  label: '折叠面板',
  variants: [
    {
      id: 'primary',
      name: '单开折叠',
      description: '原生 details 与 summary 组成单开折叠，打开一项时其余项自动收起。',
      structure: 'details/summary 折叠项 + 自定义加减号 + 单开逻辑；不拦截键盘原生行为。',
      useWhen: 'FAQ、帮助说明等内容不长的单开折叠，PC 与 APP 都可直接使用。',
      css: `
.accordion-native{display:grid;gap:6px;max-width:620px}
.accordion-native details{border:1px solid var(--border);border-radius:calc(var(--radius) * .7);background:var(--surface);overflow:hidden}
.accordion-native summary{
  display:flex;align-items:center;justify-content:space-between;gap:10px;
  padding:11px 13px;cursor:pointer;font-size:.82rem;font-weight:590;list-style:none;
}
.accordion-native summary::-webkit-details-marker{display:none}
.accordion-native summary::after{
  content:"+";display:grid;place-items:center;width:22px;height:22px;flex:none;
  border:1px solid var(--border);border-radius:6px;color:var(--muted);font-family:var(--mono);font-size:.8rem;
}
.accordion-native details[open] summary::after{content:"−";border-color:var(--accent);color:var(--accent)}
.accordion-native details[open]{border-color:color-mix(in srgb,var(--accent) 30%,var(--border))}
.accordion-body{padding:0 13px 12px;color:var(--muted);font-size:.76rem;line-height:1.55;max-width:56ch}
.accordion-native .status{margin-top:2px}
`,
      html: () => `<div class="accordion-native" data-accordion-native>
  <details name="native-accordion" open>
    <summary>示例折叠项一：先看结构</summary>
    <div class="accordion-body">这一项说明卡片如何拆分标题、摘要与动作。展开另一项时，这一项会收起，避免同时占用过多高度。</div>
  </details>
  <details name="native-accordion">
    <summary>示例折叠项二：再看交互</summary>
    <div class="accordion-body">交互动作只保留可验证的页内状态，不模拟真实账号或服务端写入。</div>
  </details>
  <details name="native-accordion">
    <summary>示例折叠项三：最后看边界</summary>
    <div class="accordion-body">窄屏下折叠项保持单列，标题可换行，正文不会被裁切。</div>
  </details>
  <p class="status" data-accordion-native-status role="status">当前展开第一项。</p>
</div>`,
      js: `
const details = $$('[data-accordion-native] details');
const status = $('[data-accordion-native-status]');
details.forEach((item, index) => {
  item.addEventListener('toggle', () => {
    if (!item.open) return;
    details.forEach((other) => { if (other !== item) other.open = false; });
    status.textContent = '当前展开第 ' + (index + 1) + ' 项。';
    announce(status.textContent);
  });
});
`,
    },
    {
      id: 'secondary',
      name: '多开折叠',
      description: '按钮控制区域展开与收起，允许多项同时打开，并提供一键全部展开。',
      structure: 'aria-expanded 按钮 + role=region 内容区 + 全部展开/收起；状态由按钮自身表达。',
      useWhen: '需要并列对照多个说明的 PC 设置页，用户可以保留多个区域打开。',
      css: `
.accordion-multi{display:grid;gap:6px;max-width:620px}
.accordion-multi-head{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
.accordion-multi-head h2{margin:0;font-size:.88rem}
.accordion-multi-item{border:1px solid var(--border);border-radius:calc(var(--radius) * .7);background:var(--surface);overflow:hidden}
.accordion-multi-trigger{
  display:flex;align-items:center;justify-content:space-between;gap:10px;width:100%;
  min-height:42px;padding:9px 12px;border:0;background:transparent;color:var(--text);
  font-size:.81rem;font-weight:580;text-align:left;
}
.accordion-multi-trigger .icon{color:var(--muted);transition:transform .14s ease}
.accordion-multi-trigger[aria-expanded="true"]{color:var(--accent)}
.accordion-multi-trigger[aria-expanded="true"] .icon{transform:rotate(180deg);color:var(--accent)}
.accordion-multi-panel{padding:0 12px 11px;color:var(--muted);font-size:.75rem;line-height:1.55;max-width:55ch}
.accordion-multi .status{margin-top:2px}
`,
      html: () => `<div class="accordion-multi" data-accordion-multi>
  <div class="accordion-multi-head">
    <h2>示例说明分组</h2>
    <button type="button" class="btn btn--sm" data-accordion-all>全部展开</button>
  </div>
  <div class="accordion-multi-item">
    <button type="button" class="accordion-multi-trigger" data-acc-trigger aria-expanded="true" aria-controls="acc-panel-1">字段如何呈现 ${icon('chevronDown', 'icon icon--sm')}</button>
    <div class="accordion-multi-panel" id="acc-panel-1" role="region" data-acc-panel>字段按标签与值成对展示，保持可扫读的短行结构。</div>
  </div>
  <div class="accordion-multi-item">
    <button type="button" class="accordion-multi-trigger" data-acc-trigger aria-expanded="false" aria-controls="acc-panel-2">动作如何收束 ${icon('chevronDown', 'icon icon--sm')}</button>
    <div class="accordion-multi-panel" id="acc-panel-2" role="region" data-acc-panel hidden>只保留当前可执行的动作，并把结果写进同一页面的状态行。</div>
  </div>
  <div class="accordion-multi-item">
    <button type="button" class="accordion-multi-trigger" data-acc-trigger aria-expanded="false" aria-controls="acc-panel-3">窄屏如何变化 ${icon('chevronDown', 'icon icon--sm')}</button>
    <div class="accordion-multi-panel" id="acc-panel-3" role="region" data-acc-panel hidden>面板宽度跟随容器，不出现水平滚动；标题可以自然换行。</div>
  </div>
  <p class="status" data-accordion-multi-status role="status">1 个区域已展开。</p>
</div>`,
      js: `
const triggers = $$('[data-acc-trigger]');
const status = $('[data-accordion-multi-status]');
const all = $('[data-accordion-all]');
const refresh = () => {
  const open = triggers.filter((trigger) => trigger.getAttribute('aria-expanded') === 'true').length;
  status.textContent = open + ' 个区域已展开。';
  all.textContent = open === triggers.length ? '全部收起' : '全部展开';
};
triggers.forEach((trigger) => {
  trigger.addEventListener('click', () => {
    const open = trigger.getAttribute('aria-expanded') !== 'true';
    trigger.setAttribute('aria-expanded', String(open));
    const panel = document.getElementById(trigger.getAttribute('aria-controls'));
    if (panel) panel.hidden = !open;
    refresh();
    announce(open ? '区域已展开。' : '区域已收起。');
  });
});
all.addEventListener('click', () => {
  const anyClosed = triggers.some((trigger) => trigger.getAttribute('aria-expanded') !== 'true');
  triggers.forEach((trigger) => {
    trigger.setAttribute('aria-expanded', String(anyClosed));
    const panel = document.getElementById(trigger.getAttribute('aria-controls'));
    if (panel) panel.hidden = !anyClosed;
  });
  refresh();
  announce(anyClosed ? '全部区域已展开。' : '全部区域已收起。');
});
refresh();
`,
    },
    {
      id: 'expressive',
      name: '分组手风琴',
      description: '折叠项按准备与交付两组组织，序号与侧边分组标题形成更明确的阅读顺序。',
      structure: '两个分组 + 编号折叠项 + 组内 aria-expanded 按钮 + 状态；每组独立单开。',
      useWhen: 'APP 帮助页或 PC 长说明，需要把内容分成少量主题组并逐组展开。',
      css: `
.accordion-groups{display:grid;gap:12px;max-width:660px}
.accordion-group{display:grid;gap:5px}
.accordion-group-head{display:flex;align-items:baseline;gap:8px;padding-bottom:3px}
.accordion-group-head h2{margin:0;font-size:.8rem;font-family:var(--mono);letter-spacing:.06em;text-transform:uppercase;color:var(--muted)}
.accordion-group-head span{font-size:.68rem;color:var(--muted)}
.accordion-group-item{border-left:2px solid var(--border);padding-left:0}
.accordion-group-item[data-open="true"]{border-left-color:var(--accent)}
.accordion-group-trigger{
  display:flex;align-items:center;gap:9px;width:100%;min-height:40px;padding:7px 9px;
  border:0;background:transparent;color:var(--text);font-size:.8rem;text-align:left;
}
.accordion-group-trigger:hover{background:color-mix(in srgb,var(--accent) 5%,var(--surface))}
.accordion-group-trigger .group-index{font-family:var(--mono);font-size:.6rem;color:var(--muted);min-width:18px}
.accordion-group-trigger .group-copy{flex:1;min-width:0}
.accordion-group-trigger .icon{color:var(--muted);transition:transform .14s ease}
.accordion-group-trigger[aria-expanded="true"] .icon{transform:rotate(180deg);color:var(--accent)}
.accordion-group-body{padding:0 9px 9px 36px;color:var(--muted);font-size:.74rem;line-height:1.5;max-width:52ch}
@media (max-width: 380px){.accordion-group-body{padding-left:28px}}
`,
      html: () => `<div class="accordion-groups" data-accordion-groups>
  <section class="accordion-group">
    <div class="accordion-group-head"><h2>准备</h2><span>2 个示例项</span></div>
    <div class="accordion-group-item" data-group-item data-open="true">
      <button type="button" class="accordion-group-trigger" data-group-trigger data-group="prepare" aria-expanded="true" aria-controls="group-prep-1"><span class="group-index">01</span><span class="group-copy">先确认示例范围</span>${icon('chevronDown', 'icon icon--sm')}</button>
      <div class="accordion-group-body" id="group-prep-1" role="region">明确标题、字段与动作各自的边界，避免把装饰性变化误当成新结构。</div>
    </div>
    <div class="accordion-group-item" data-group-item data-open="false">
      <button type="button" class="accordion-group-trigger" data-group-trigger data-group="prepare" aria-expanded="false" aria-controls="group-prep-2"><span class="group-index">02</span><span class="group-copy">再检查可读性</span>${icon('chevronDown', 'icon icon--sm')}</button>
      <div class="accordion-group-body" id="group-prep-2" role="region" hidden>检查 320px 与 390px 下的换行、触控高度和标签文本。</div>
    </div>
  </section>
  <section class="accordion-group">
    <div class="accordion-group-head"><h2>交付</h2><span>1 个示例项</span></div>
    <div class="accordion-group-item" data-group-item data-open="false">
      <button type="button" class="accordion-group-trigger" data-group-trigger data-group="deliver" aria-expanded="false" aria-controls="group-deliver-1"><span class="group-index">03</span><span class="group-copy">最后记录反馈</span>${icon('chevronDown', 'icon icon--sm')}</button>
      <div class="accordion-group-body" id="group-deliver-1" role="region" hidden>所有反馈都停留在当前页面，不写入存储，也不伪造外部系统回执。</div>
    </div>
  </section>
  <p class="status" data-group-status role="status">准备组第 1 项已展开。</p>
</div>`,
      js: `
const triggers = $$('[data-group-trigger]');
const status = $('[data-group-status]');
triggers.forEach((trigger) => {
  trigger.addEventListener('click', () => {
    const group = trigger.getAttribute('data-group');
    const open = trigger.getAttribute('aria-expanded') !== 'true';
    if (open) {
      triggers.forEach((other) => {
        if (other !== trigger && other.getAttribute('data-group') === group && other.getAttribute('aria-expanded') === 'true') {
          other.setAttribute('aria-expanded', 'false');
          const panel = document.getElementById(other.getAttribute('aria-controls'));
          if (panel) panel.hidden = true;
          const item = other.closest('[data-group-item]');
          if (item) item.setAttribute('data-open', 'false');
        }
      });
    }
    trigger.setAttribute('aria-expanded', String(open));
    const panel = document.getElementById(trigger.getAttribute('aria-controls'));
    if (panel) panel.hidden = !open;
    const item = trigger.closest('[data-group-item]');
    if (item) item.setAttribute('data-open', String(open));
    status.textContent = open ? '分组折叠项已展开。' : '分组折叠项已收起。';
    announce(status.textContent);
  });
});
`,
    },
  ],
});

/* ------------------------------------------------------------------ *
 * drawer
 * ------------------------------------------------------------------ */
defineComponent({
  id: 'drawer',
  label: '抽屉',
  variants: [
    {
      id: 'primary',
      name: '右侧筛选抽屉',
      description: '从右侧滑入的筛选抽屉承载复选条件，应用后回写当前筛选摘要。',
      structure: '原生 dialog 右侧贴边 + 复选条件 + 应用/取消；由浏览器管理 Esc 与焦点。',
      useWhen: 'PC 列表筛选条件较多但可暂存，用户完成一组条件后统一应用。',
      css: `
.drawer-trigger-row{display:grid;gap:9px;justify-items:start;max-width:560px}
.drawer{
  border:1px solid var(--border);background:var(--surface);color:var(--text);padding:0;
  box-shadow:0 30px 80px -30px rgba(20,26,20,.5);
}
.drawer::backdrop{background:rgba(28,32,28,.38)}
.drawer--right{
  position:fixed;inset:0 0 0 auto;margin:0;width:min(360px, 91vw);max-width:91vw;height:100vh;max-height:100vh;
  border-radius:0;border-right:0;display:grid;grid-template-rows:auto 1fr auto;
}
.drawer-head{display:flex;align-items:start;justify-content:space-between;gap:10px;padding:16px 16px 12px;border-bottom:1px solid var(--border)}
.drawer-head h2{margin:0;font-size:.96rem}
.drawer-head p{margin:2px 0 0;font-size:.7rem;color:var(--muted)}
.drawer-close{display:grid;place-items:center;width:30px;height:30px;border:0;border-radius:7px;background:transparent;color:var(--muted)}
.drawer-close:hover{background:color-mix(in srgb,var(--accent) 8%,var(--surface));color:var(--text)}
.drawer-body{padding:14px 16px;overflow:auto;display:grid;gap:10px;align-content:start}
.drawer-body fieldset{border:0;padding:0;margin:0;display:grid;gap:4px}
.drawer-body legend{padding:0;font-size:.74rem;color:var(--muted);margin-bottom:2px}
.drawer-option{display:flex;align-items:center;gap:8px;padding:7px 6px;border-radius:6px;font-size:.78rem;cursor:pointer}
.drawer-option:hover{background:color-mix(in srgb,var(--accent) 5%,var(--surface))}
.drawer-option input{width:17px;height:17px;accent-color:var(--accent);margin:0}
.drawer-foot{display:flex;justify-content:flex-end;gap:7px;flex-wrap:wrap;padding:12px 16px;border-top:1px solid var(--border);background:color-mix(in srgb,var(--canvas) 30%,var(--surface))}
.drawer-trigger-row .status{font-size:.72rem}
@media (prefers-reduced-motion: no-preference){.drawer--right[open]{animation:drawer-in .2s ease-out}@keyframes drawer-in{from{transform:translateX(18px);opacity:.6}to{transform:none;opacity:1}}}
`,
      html: () => `<div class="drawer-trigger-row" data-drawer-right>
  <p class="hint">抽屉从右侧贴边出现，适合暂存一组筛选条件；应用后只更新页内摘要。</p>
  <button type="button" class="btn btn--solid" data-drawer-right-open>打开筛选抽屉</button>
  <p class="status" data-drawer-right-status role="status">当前筛选：全部示例。</p>
  <dialog class="drawer drawer--right" data-drawer-right-dialog aria-labelledby="drawer-right-title">
    <header class="drawer-head">
      <div><h2 id="drawer-right-title">筛选示例</h2><p>条件在应用前不会生效</p></div>
      <button type="button" class="drawer-close" data-drawer-right-close aria-label="关闭筛选抽屉">${icon('close', 'icon icon--sm')}</button>
    </header>
    <div class="drawer-body">
      <fieldset>
        <legend>示例状态</legend>
        <label class="drawer-option"><input type="checkbox" name="drawer-status" value="待复核" checked>待复核</label>
        <label class="drawer-option"><input type="checkbox" name="drawer-status" value="进行中">进行中</label>
        <label class="drawer-option"><input type="checkbox" name="drawer-status" value="已完成">已完成</label>
      </fieldset>
      <fieldset>
        <legend>示例类型</legend>
        <label class="drawer-option"><input type="checkbox" name="drawer-type" value="资料" checked>资料</label>
        <label class="drawer-option"><input type="checkbox" name="drawer-type" value="记录">记录</label>
      </fieldset>
    </div>
    <footer class="drawer-foot">
      <button type="button" class="btn btn--sm" data-drawer-right-cancel>取消</button>
      <button type="button" class="btn btn--sm btn--solid" data-drawer-right-apply>应用筛选</button>
    </footer>
  </dialog>
</div>`,
      js: `
const dialog = $('[data-drawer-right-dialog]');
const status = $('[data-drawer-right-status]');
$('[data-drawer-right-open]').addEventListener('click', () => {
  dialog.showModal();
  status.textContent = '筛选抽屉已打开。';
});
const close = () => dialog.close('cancel');
$('[data-drawer-right-close]').addEventListener('click', close);
$('[data-drawer-right-cancel]').addEventListener('click', close);
$('[data-drawer-right-apply]').addEventListener('click', () => {
  const states = $$('input[name="drawer-status"]:checked').map((input) => input.value);
  const types = $$('input[name="drawer-type"]:checked').map((input) => input.value);
  dialog.close('apply');
  status.textContent = states.length || types.length
    ? '已应用筛选：状态 ' + (states.join('、') || '无') + '；类型 ' + (types.join('、') || '无') + '。'
    : '未选择条件，显示全部示例。';
  announce(status.textContent);
});
`,
    },
    {
      id: 'secondary',
      name: '底部操作面板',
      description: '从底部升起的操作面板把三个动作与取消并排，适合单手触控与窄屏。',
      structure: '原生 dialog 底部贴合 + 动作列表按钮 + 取消；APP 优先，PC 同样可键盘操作。',
      useWhen: 'APP 列表行的次级操作收纳，动作少且需要大面积点击目标。',
      css: `
.bottom-sheet-demo{display:grid;gap:9px;max-width:560px}
.drawer--bottom{
  position:fixed;inset:auto 0 0;margin:0;width:100%;max-width:none;max-height:82vh;
  border-radius:18px 18px 0 0;border-bottom:0;border-left:0;border-right:0;
}
.drawer--bottom::backdrop{background:rgba(28,32,28,.38)}
.sheet-grip{width:36px;height:4px;border-radius:999px;background:color-mix(in srgb,var(--border) 70%,var(--muted));margin:8px auto 0}
.sheet-head{padding:8px 16px 6px;display:grid;gap:2px;text-align:center}
.sheet-head h2{margin:0;font-size:.94rem}
.sheet-head p{margin:0;font-size:.7rem;color:var(--muted)}
.sheet-actions{display:grid;gap:5px;padding:8px 14px 12px}
.sheet-action{display:flex;align-items:center;gap:9px;width:100%;min-height:46px;padding:8px 10px;border:1px solid var(--border);border-radius:9px;background:var(--surface);color:var(--text);font-size:.8rem;text-align:left}
.sheet-action:hover{border-color:color-mix(in srgb,var(--accent) 30%,var(--border));background:color-mix(in srgb,var(--accent) 4%,var(--surface))}
.sheet-action .sheet-icon{display:grid;place-items:center;width:28px;height:28px;border-radius:8px;background:color-mix(in srgb,var(--accent) 9%,var(--surface));color:var(--accent);flex:none}
.sheet-action[data-danger="true"]{color:#9c3d2e}
.sheet-cancel{padding:0 14px 14px}
.sheet-cancel .btn{width:100%;min-height:42px}
@media (prefers-reduced-motion: no-preference){.drawer--bottom[open]{animation:sheet-in .2s ease-out}@keyframes sheet-in{from{transform:translateY(14px);opacity:.65}to{transform:none;opacity:1}}}
`,
      html: () => `<div class="bottom-sheet-demo" data-bottom-sheet>
  <p class="hint">底部面板把示例条目的次级操作集中起来；用 Esc 或取消关闭。</p>
  <button type="button" class="btn btn--solid" data-bottom-open>打开操作面板</button>
  <p class="status" data-bottom-status role="status">尚未选择动作。</p>
  <dialog class="drawer drawer--bottom" data-bottom-dialog aria-labelledby="bottom-title">
    <div class="sheet-grip" aria-hidden="true"></div>
    <header class="sheet-head"><h2 id="bottom-title">示例条目动作</h2><p>选择一个动作，或取消返回</p></header>
    <div class="sheet-actions">
      <button type="button" class="sheet-action" data-sheet-action="保存草稿"><span class="sheet-icon" aria-hidden="true">${icon('file', 'icon icon--sm')}</span>保存为示例草稿</button>
      <button type="button" class="sheet-action" data-sheet-action="加入清单"><span class="sheet-icon" aria-hidden="true">${icon('plus', 'icon icon--sm')}</span>加入示例清单</button>
      <button type="button" class="sheet-action" data-sheet-action="移除" data-danger="true"><span class="sheet-icon" aria-hidden="true">${icon('trash', 'icon icon--sm')}</span>移除示例</button>
    </div>
    <div class="sheet-cancel"><button type="button" class="btn" data-bottom-cancel>取消</button></div>
  </dialog>
</div>`,
      js: `
const dialog = $('[data-bottom-dialog]');
const status = $('[data-bottom-status]');
$('[data-bottom-open]').addEventListener('click', () => {
  dialog.showModal();
  status.textContent = '底部操作面板已打开。';
});
$('[data-bottom-cancel]').addEventListener('click', () => {
  dialog.close('cancel');
  status.textContent = '已取消操作。';
  announce(status.textContent);
});
$$('[data-sheet-action]').forEach((button) => {
  button.addEventListener('click', () => {
    const action = button.getAttribute('data-sheet-action');
    dialog.close('action');
    status.textContent = '已执行示例动作：' + action + '（仅当前页面）。';
    announce(status.textContent);
  });
});
`,
    },
    {
      id: 'expressive',
      name: '左侧导航抽屉',
      description: '从左侧滑入的导航抽屉列出分组入口，当前项用 aria-current 标记，选择后回写。',
      structure: '原生 dialog 左侧贴边 + 分组导航列表 + 当前项 + 关闭；结构与筛选抽屉明显不同。',
      useWhen: 'APP 汉堡导航或 PC 窄屏布局，需要把主导航临时收纳进抽屉。',
      css: `
.drawer--left{
  position:fixed;inset:0 auto 0 0;margin:0;width:min(300px, 86vw);max-width:86vw;height:100vh;max-height:100vh;
  border-radius:0;border-left:0;display:grid;grid-template-rows:auto 1fr auto;
}
.drawer--left::backdrop{background:rgba(28,32,28,.38)}
.nav-drawer-head{padding:16px 14px 12px;border-bottom:1px solid var(--border);display:flex;align-items:center;justify-content:space-between;gap:8px}
.nav-drawer-head strong{font-size:.9rem}
.nav-drawer-body{padding:10px;display:grid;gap:12px;align-content:start;overflow:auto}
.nav-drawer-group h2{margin:0 0 4px 7px;font-family:var(--mono);font-size:.58rem;letter-spacing:.1em;text-transform:uppercase;color:var(--muted)}
.nav-drawer-group ul{list-style:none;margin:0;padding:0;display:grid;gap:2px}
.nav-drawer-link{display:flex;align-items:center;gap:8px;width:100%;min-height:38px;padding:6px 8px;border:0;border-radius:7px;background:transparent;color:var(--muted);font-size:.78rem;text-align:left}
.nav-drawer-link:hover{background:color-mix(in srgb,var(--accent) 6%,var(--surface));color:var(--text)}
.nav-drawer-link[aria-current="page"]{background:color-mix(in srgb,var(--accent) 9%,var(--surface));color:var(--text);font-weight:600}
.nav-drawer-foot{padding:10px 14px;border-top:1px solid var(--border);font-size:.68rem;color:var(--muted)}
@media (prefers-reduced-motion: no-preference){.drawer--left[open]{animation:nav-in .2s ease-out}@keyframes nav-in{from{transform:translateX(-16px);opacity:.6}to{transform:none;opacity:1}}}
`,
      html: () => `<div class="bottom-sheet-demo" data-nav-drawer>
  <p class="hint">导航抽屉从左侧出现，分组链接只切换当前页面的示例视图。</p>
  <button type="button" class="btn" data-nav-drawer-open>${icon('menu', 'icon')}打开导航抽屉</button>
  <p class="status" data-nav-drawer-status role="status">当前视图：概览。</p>
  <dialog class="drawer drawer--left" data-nav-drawer-dialog aria-labelledby="nav-drawer-title">
    <header class="nav-drawer-head">
      <strong id="nav-drawer-title">示例工作区</strong>
      <button type="button" class="drawer-close" data-nav-drawer-close aria-label="关闭导航抽屉">${icon('close', 'icon icon--sm')}</button>
    </header>
    <div class="nav-drawer-body">
      <div class="nav-drawer-group">
        <h2>内容</h2>
        <ul>
          <li><button type="button" class="nav-drawer-link" data-nav-drawer-link="概览" aria-current="page">${icon('grid', 'icon icon--sm')}概览</button></li>
          <li><button type="button" class="nav-drawer-link" data-nav-drawer-link="条目">${icon('list', 'icon icon--sm')}条目</button></li>
        </ul>
      </div>
      <div class="nav-drawer-group">
        <h2>工具</h2>
        <ul>
          <li><button type="button" class="nav-drawer-link" data-nav-drawer-link="筛选">${icon('filter', 'icon icon--sm')}筛选</button></li>
          <li><button type="button" class="nav-drawer-link" data-nav-drawer-link="设置">${icon('sliders', 'icon icon--sm')}设置</button></li>
        </ul>
      </div>
    </div>
    <footer class="nav-drawer-foot">示例导航 · 不外跳、不持久化</footer>
  </dialog>
</div>`,
      js: `
const dialog = $('[data-nav-drawer-dialog]');
const status = $('[data-nav-drawer-status]');
$('[data-nav-drawer-open]').addEventListener('click', () => {
  dialog.showModal();
  status.textContent = '导航抽屉已打开。';
});
$('[data-nav-drawer-close]').addEventListener('click', () => {
  dialog.close('close');
  status.textContent = '导航抽屉已关闭。';
});
$$('[data-nav-drawer-link]').forEach((button) => {
  button.addEventListener('click', () => {
    $$('[data-nav-drawer-link]').forEach((entry) => entry.removeAttribute('aria-current'));
    button.setAttribute('aria-current', 'page');
    const value = button.getAttribute('data-nav-drawer-link');
    status.textContent = '当前视图：' + value + '。';
    announce(status.textContent);
  });
});
`,
    },
  ],
});

/* ------------------------------------------------------------------ *
 * badge
 * ------------------------------------------------------------------ */
defineComponent({
  id: 'badge',
  label: '徽标',
  variants: [
    {
      id: 'primary',
      name: '状态徽标',
      description: '三个状态徽标变成筛选按钮，选中后下方的示例条目按状态收敛。',
      structure: '状态色点 + 文本徽标按钮组（aria-pressed）+ 条目列表；徽标仍只表达状态。',
      useWhen: 'PC 列表顶部按状态快速过滤，徽标本身也承担筛选入口。',
      css: `
.status-badge-demo{display:grid;gap:10px;max-width:580px}
.badge-filter{display:flex;gap:6px;flex-wrap:wrap}
.badge-button{
  display:inline-flex;align-items:center;gap:5px;min-height:30px;padding:3px 9px;
  border:1px solid var(--border);border-radius:999px;background:var(--surface);color:var(--muted);
  font-size:.7rem;font-weight:560;
}
.badge-button:hover{border-color:color-mix(in srgb,var(--accent) 34%,var(--border));color:var(--text)}
.badge-button[aria-pressed="true"]{background:color-mix(in srgb,var(--accent) 10%,var(--surface));border-color:var(--accent);color:var(--text)}
.badge-dot{width:6px;height:6px;border-radius:50%;background:currentColor;flex:none}
.badge-button[data-tone="pending"]{color:#8a6a2b}
.badge-button[data-tone="active"]{color:var(--accent)}
.badge-button[data-tone="done"]{color:#4b6170}
.badge-list{list-style:none;margin:0;padding:0;display:grid;gap:4px}
.badge-list li{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:7px 9px;border:1px solid var(--border);border-radius:7px;background:var(--surface);font-size:.76rem}
.badge-list li small{font-size:.65rem;color:var(--muted)}
.badge-list li[hidden]{display:none}
`,
      html: () => `<div class="status-badge-demo" data-badge-status>
  <div class="badge-filter" role="group" aria-label="按状态筛选示例条目">
    <button type="button" class="badge-button" data-badge-filter="all" data-tone="active" aria-pressed="true"><span class="badge-dot" aria-hidden="true"></span>全部</button>
    <button type="button" class="badge-button" data-badge-filter="pending" data-tone="pending" aria-pressed="false"><span class="badge-dot" aria-hidden="true"></span>待复核</button>
    <button type="button" class="badge-button" data-badge-filter="done" data-tone="done" aria-pressed="false"><span class="badge-dot" aria-hidden="true"></span>已完成</button>
  </div>
  <ul class="badge-list" data-badge-list>
    <li data-badge-state="pending"><span>条目 A</span><small>待复核</small></li>
    <li data-badge-state="done"><span>条目 B</span><small>已完成</small></li>
    <li data-badge-state="pending"><span>条目 C</span><small>待复核</small></li>
  </ul>
  <p class="status" data-badge-status-text role="status">显示全部 3 个示例条目。</p>
</div>`,
      js: `
const buttons = $$('[data-badge-filter]');
const rows = $$('[data-badge-list] li');
const status = $('[data-badge-status-text]');
buttons.forEach((button) => {
  button.addEventListener('click', () => {
    const filter = button.getAttribute('data-badge-filter');
    buttons.forEach((entry) => entry.setAttribute('aria-pressed', String(entry === button)));
    let visible = 0;
    rows.forEach((row) => {
      const show = filter === 'all' || row.getAttribute('data-badge-state') === filter;
      row.hidden = !show;
      if (show) visible += 1;
    });
    status.textContent = '显示 ' + visible + ' 个示例条目（' + button.textContent.trim() + '）。';
    announce(status.textContent);
  });
});
`,
    },
    {
      id: 'secondary',
      name: '计数徽标',
      description: '图标按钮右上角挂计数徽标，点击后将计数清零，按钮标签同步改为已读。',
      structure: '图标按钮 + aria-hidden 计数徽标 + 清除动作；按钮 aria-label 承载完整含义。',
      useWhen: 'PC 顶栏或 APP 标签栏的未读计数，点击后需要真实的已读反馈。',
      css: `
.count-badge-demo{display:grid;gap:10px;max-width:520px}
.count-badge-row{display:flex;gap:8px;flex-wrap:wrap}
.count-button{
  position:relative;display:grid;place-items:center;width:44px;height:44px;
  border:1px solid var(--border);border-radius:calc(var(--radius) * .7);background:var(--surface);color:var(--text);
}
.count-button:hover{border-color:color-mix(in srgb,var(--accent) 32%,var(--border))}
.count-badge{
  position:absolute;top:-6px;right:-6px;min-width:18px;height:18px;padding:0 4px;
  display:grid;place-items:center;border-radius:999px;background:var(--accent);color:#fff;
  font-family:var(--mono);font-size:.58rem;border:2px solid var(--surface);
}
.count-badge[data-zero="true"]{display:none}
.count-legend{display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:.72rem;color:var(--muted)}
`,
      html: () => `<div class="count-badge-demo" data-count-badge>
  <div class="count-badge-row">
    <button type="button" class="count-button" data-count-button="notifications" aria-label="通知，3 条未读">
      ${icon('bell')}
      <span class="count-badge" data-count-badge="notifications" aria-hidden="true">3</span>
    </button>
    <button type="button" class="count-button" data-count-button="inbox" aria-label="收件箱，1 条未读">
      ${icon('inbox')}
      <span class="count-badge" data-count-badge="inbox" aria-hidden="true">1</span>
    </button>
  </div>
  <div class="count-legend">
    <span data-count-legend>2 个入口共有 4 条未读。</span>
    <button type="button" class="btn btn--sm" data-count-restore>恢复计数</button>
  </div>
  <p class="status" data-count-status role="status">点击图标标记已读。</p>
</div>`,
      js: `
const badges = { notifications: 3, inbox: 1 };
const labels = { notifications: '通知', inbox: '收件箱' };
const status = $('[data-count-status]');
const legend = $('[data-count-legend]');
const paint = () => {
  Object.keys(badges).forEach((key) => {
    const badge = $('[data-count-badge="' + key + '"]');
    const button = $('[data-count-button="' + key + '"]');
    const count = badges[key];
    badge.textContent = String(count);
    badge.setAttribute('data-zero', String(count === 0));
    button.setAttribute('aria-label', labels[key] + '，' + (count ? count + ' 条未读' : '已读'));
  });
  const total = Object.values(badges).reduce((sum, count) => sum + count, 0);
  legend.textContent = total ? '2 个入口共有 ' + total + ' 条未读。' : '2 个入口均已读。';
};
$$('[data-count-button]').forEach((button) => {
  button.addEventListener('click', () => {
    const key = button.getAttribute('data-count-button');
    badges[key] = 0;
    paint();
    status.textContent = labels[key] + '已标记为已读。';
    announce(status.textContent);
  });
});
$('[data-count-restore]').addEventListener('click', () => {
  badges.notifications = 3;
  badges.inbox = 1;
  paint();
  status.textContent = '示例计数已恢复。';
  announce(status.textContent);
});
paint();
`,
    },
    {
      id: 'expressive',
      name: '可移除标签',
      description: '橙色描边徽标承载可移除标签，每个标签都有独立移除按钮，并可恢复全部。',
      structure: '标签徽标行 + 每个徽标内嵌移除按钮 + 恢复动作 + 计数；命中区域独立。',
      useWhen: 'APP 表单已选筛选项、PC 多选标签回显，需要随时移除单个标签。',
      css: `
.removable-badges{display:grid;gap:10px;max-width:540px}
.removable-list{display:flex;flex-wrap:wrap;gap:6px;min-height:32px}
.removable-tag{
  display:inline-flex;align-items:center;gap:3px;padding:3px 4px 3px 9px;
  border:1px solid color-mix(in srgb,var(--accent) 30%,var(--border));border-radius:999px;
  background:color-mix(in srgb,var(--accent) 7%,var(--surface));color:var(--text);font-size:.72rem;
}
.removable-tag[hidden]{display:none}
.removable-tag button{display:grid;place-items:center;width:20px;height:20px;border:0;border-radius:999px;background:transparent;color:var(--muted)}
.removable-tag button:hover{background:color-mix(in srgb,var(--accent) 14%,var(--surface));color:var(--text)}
.removable-empty{padding:8px 10px;border:1px dashed var(--border);border-radius:8px;color:var(--muted);font-size:.74rem}
.removable-foot{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
`,
      html: () => `<div class="removable-badges" data-removable-badges>
  <div class="removable-list" data-removable-list aria-label="已选示例标签">
    <span class="removable-tag" data-removable-tag="示例标签 A">示例标签 A <button type="button" data-remove-tag="示例标签 A" aria-label="移除示例标签 A">${icon('close', 'icon icon--sm')}</button></span>
    <span class="removable-tag" data-removable-tag="示例标签 B">示例标签 B <button type="button" data-remove-tag="示例标签 B" aria-label="移除示例标签 B">${icon('close', 'icon icon--sm')}</button></span>
    <span class="removable-tag" data-removable-tag="示例标签 C">示例标签 C <button type="button" data-remove-tag="示例标签 C" aria-label="移除示例标签 C">${icon('close', 'icon icon--sm')}</button></span>
  </div>
  <p class="removable-empty" data-removable-empty hidden>当前没有已选标签，可恢复全部示例。</p>
  <div class="removable-foot">
    <button type="button" class="btn btn--sm" data-remove-all>移除全部</button>
    <button type="button" class="btn btn--sm" data-restore-tags>恢复标签</button>
    <p class="status" data-removable-status role="status">已选 3 个示例标签。</p>
  </div>
</div>`,
      js: `
const tags = $$('[data-removable-tag]');
const empty = $('[data-removable-empty]');
const status = $('[data-removable-status]');
const refresh = () => {
  const visible = tags.filter((tag) => !tag.hidden);
  empty.hidden = visible.length > 0;
  status.textContent = '已选 ' + visible.length + ' 个示例标签。';
};
tags.forEach((tag) => {
  const button = tag.querySelector('[data-remove-tag]');
  button.addEventListener('click', () => {
    tag.hidden = true;
    refresh();
    announce('已移除' + tag.getAttribute('data-removable-tag') + '。');
  });
});
$('[data-remove-all]').addEventListener('click', () => {
  tags.forEach((tag) => { tag.hidden = true; });
  refresh();
  announce('已移除全部示例标签。');
});
$('[data-restore-tags]').addEventListener('click', () => {
  tags.forEach((tag) => { tag.hidden = false; });
  refresh();
  announce('示例标签已恢复。');
});
refresh();
`,
    },
  ],
});

/* ------------------------------------------------------------------ *
 * avatar
 * ------------------------------------------------------------------ */
defineComponent({
  id: 'avatar',
  label: '头像',
  variants: [
    {
      id: 'primary',
      name: '状态头像',
      description: '单枚原创头像与状态点并列，切换状态按钮会同时改变圆点颜色和可读状态文本。',
      structure: '内联 SVG 头像 + 状态点 + 说明 + 切换按钮；头像本身保留图像语义。',
      useWhen: 'PC 成员摘要或 APP 个人卡，需要用一个动作切换在线/离开状态。',
      css: `
.avatar-status{display:flex;align-items:center;gap:12px;max-width:520px;flex-wrap:wrap;padding:12px;border:1px solid var(--border);border-radius:calc(var(--radius) * .8);background:var(--surface)}
.avatar-status .avatar-art{width:54px;height:54px;border-radius:16px;flex:none}
.avatar-status-copy{display:grid;gap:2px;min-width:0;flex:1}
.avatar-status-copy strong{font-size:.86rem}
.avatar-status-copy small{font-size:.72rem;color:var(--muted);line-height:1.4;display:flex;align-items:center;gap:5px}
.avatar-dot{width:7px;height:7px;border-radius:50%;background:var(--accent);flex:none}
.avatar-dot[data-state="away"]{background:#b08a3e}
.avatar-status .btn{flex:none}
@media (max-width: 380px){.avatar-status{align-items:flex-start}.avatar-status .btn{width:100%}}
`,
      html: () => `<div class="avatar-status" data-avatar-status>
  ${avatarSvg(0, '示例成员 A 的抽象头像')}
  <div class="avatar-status-copy">
    <strong>示例成员 A</strong>
    <small><span class="avatar-dot" data-avatar-dot aria-hidden="true"></span><span data-avatar-state>在线 · 可联系</span></small>
  </div>
  <button type="button" class="btn btn--sm" data-avatar-toggle aria-pressed="false">切换状态</button>
  <p class="status" style="flex-basis:100%" data-avatar-status-text role="status">当前状态：在线。</p>
</div>`,
      js: `
const button = $('[data-avatar-toggle]');
const dot = $('[data-avatar-dot]');
const state = $('[data-avatar-state]');
const status = $('[data-avatar-status-text]');
button.addEventListener('click', () => {
  const away = button.getAttribute('aria-pressed') !== 'true';
  button.setAttribute('aria-pressed', String(away));
  dot.setAttribute('data-state', away ? 'away' : 'online');
  state.textContent = away ? '离开 · 稍后回复' : '在线 · 可联系';
  status.textContent = away ? '当前状态：离开。' : '当前状态：在线。';
  announce(status.textContent);
});
`,
    },
    {
      id: 'secondary',
      name: '重叠头像组',
      description: '三枚头像重叠成组，末尾的加号按钮展开其余成员列表并可选择成员。',
      structure: '重叠头像按钮组 + 溢出加号弹层 + 选中成员状态；每枚头像按钮有完整标签。',
      useWhen: '协作空间成员概览，PC 侧栏与 APP 详情页都希望节省横向空间。',
      css: `
.avatar-group-shell{display:grid;gap:9px;max-width:560px;position:relative;padding-bottom:6px}
.avatar-group{display:flex;align-items:center;padding-left:7px}
.avatar-member{
  position:relative;display:block;padding:0;border:2px solid var(--surface);border-radius:17px;
  background:transparent;margin-left:-7px;line-height:0;
}
.avatar-member .avatar-art{width:42px;height:42px;border-radius:14px;display:block}
.avatar-member:hover{z-index:2;transform:translateY(-1px)}
.avatar-member[aria-pressed="true"]{z-index:3;outline:2px solid var(--accent);outline-offset:2px}
.avatar-overflow{
  display:grid;place-items:center;width:42px;height:42px;margin-left:-7px;border:2px solid var(--surface);
  border-radius:14px;background:color-mix(in srgb,var(--accent) 10%,var(--surface));color:var(--accent);
  font-family:var(--mono);font-size:.7rem;font-weight:650;
}
.avatar-overflow-panel{
  position:absolute;z-index:8;top:calc(100% - 2px);left:0;width:min(250px, calc(100vw - 34px));
  padding:8px;border:1px solid var(--border);border-radius:calc(var(--radius) * .7);background:var(--surface);
  box-shadow:0 18px 36px -24px rgba(20,30,22,.5);display:grid;gap:3px;
}
.avatar-overflow-panel[hidden]{display:none}
.avatar-overflow-item{display:flex;align-items:center;gap:7px;padding:5px 6px;border:0;border-radius:6px;background:transparent;color:var(--text);font-size:.75rem;text-align:left}
.avatar-overflow-item:hover{background:color-mix(in srgb,var(--accent) 7%,var(--surface))}
.avatar-overflow-item .avatar-art{width:26px;height:26px;border-radius:8px}
.avatar-group .status{font-size:.72rem;margin-left:2px}
@media (max-width: 360px){.avatar-member .avatar-art{width:38px;height:38px}.avatar-overflow{width:38px;height:38px}}
`,
      html: () => `<div class="avatar-group-shell" data-avatar-group>
  <div class="avatar-group" role="group" aria-label="示例协作成员">
    <button type="button" class="avatar-member" data-avatar-member="成员 A" aria-pressed="true" aria-label="查看成员 A">${avatarSvg(0, '成员 A 头像')}</button>
    <button type="button" class="avatar-member" data-avatar-member="成员 B" aria-pressed="false" aria-label="查看成员 B">${avatarSvg(1, '成员 B 头像')}</button>
    <button type="button" class="avatar-member" data-avatar-member="成员 C" aria-pressed="false" aria-label="查看成员 C">${avatarSvg(2, '成员 C 头像')}</button>
    <button type="button" class="avatar-overflow" data-avatar-more aria-expanded="false" aria-controls="avatar-overflow-panel" aria-label="展开其余示例成员">+2</button>
  </div>
  <div class="avatar-overflow-panel" id="avatar-overflow-panel" data-avatar-more-panel hidden>
    <button type="button" class="avatar-overflow-item" data-avatar-member="成员 D" aria-pressed="false">${avatarSvg(3, '成员 D 头像')}成员 D</button>
    <button type="button" class="avatar-overflow-item" data-avatar-member="成员 E" aria-pressed="false">${avatarSvg(4, '成员 E 头像')}成员 E</button>
  </div>
  <p class="status" data-avatar-group-status role="status">当前查看：成员 A。</p>
</div>`,
      js: `
const more = $('[data-avatar-more]');
const panel = $('[data-avatar-more-panel]');
const status = $('[data-avatar-group-status]');
more.addEventListener('click', () => {
  panel.hidden = !panel.hidden;
  more.setAttribute('aria-expanded', String(!panel.hidden));
});
$$('[data-avatar-member]').forEach((button) => {
  button.addEventListener('click', () => {
    $$('[data-avatar-member]').forEach((entry) => entry.setAttribute('aria-pressed', String(entry === button)));
    const name = button.getAttribute('data-avatar-member');
    status.textContent = '当前查看：' + name + '。';
    panel.hidden = true;
    more.setAttribute('aria-expanded', 'false');
    announce(status.textContent);
  });
});
document.addEventListener('click', (event) => {
  if (!panel.hidden && !event.target.closest('[data-avatar-group]')) {
    panel.hidden = true;
    more.setAttribute('aria-expanded', 'false');
  }
});
`,
    },
    {
      id: 'expressive',
      name: '名片头像',
      description: '大头像与姓名、角色和状态组成名片，切换可用状态后整张名片同步更新。',
      structure: '原创头像大图 + 名片信息 + 状态动作 + 关键词徽标；版式更接近用户卡。',
      useWhen: 'APP 个人页或 PC 详情侧栏，需要用头像建立身份并展示当前可用状态。',
      css: `
.avatar-card{max-width:460px;border:1px solid var(--border);border-radius:calc(var(--radius) + 2px);background:var(--surface);overflow:hidden}
.avatar-card-top{display:flex;align-items:center;gap:13px;padding:17px 16px 12px;background:color-mix(in srgb,var(--accent) 6%,var(--surface))}
.avatar-card-top .avatar-art{width:72px;height:72px;border-radius:22px;flex:none}
.avatar-card-id{display:grid;gap:2px;min-width:0}
.avatar-card-id h2{margin:0;font-size:1rem;line-height:1.25}
.avatar-card-id p{margin:0;font-size:.73rem;color:var(--muted)}
.avatar-card-id .chip{justify-self:start;margin-top:3px;font-size:.66rem}
.avatar-card-body{padding:12px 16px 14px;display:grid;gap:9px}
.avatar-card-body p{margin:0;font-size:.75rem;color:var(--muted);line-height:1.5}
.avatar-actions{display:flex;gap:7px;flex-wrap:wrap}
.avatar-meta{display:flex;gap:6px;flex-wrap:wrap}
@media (max-width: 380px){.avatar-card-top{align-items:flex-start}.avatar-card-top .avatar-art{width:64px;height:64px}}
`,
      html: () => `<article class="avatar-card" data-avatar-card aria-labelledby="avatar-card-name">
  <div class="avatar-card-top">
    ${avatarSvg(3, '示例成员 D 的抽象头像')}
    <div class="avatar-card-id">
      <h2 id="avatar-card-name">示例成员 D</h2>
      <p>组件示例 · 内容整理</p>
      <span class="chip" data-avatar-card-chip>可联系</span>
    </div>
  </div>
  <div class="avatar-card-body">
    <p>这是离线的示例名片，不包含真实账号、联系方式或外部资料。</p>
    <div class="avatar-meta"><span class="chip">示例角色</span><span class="chip">已认证示例</span></div>
    <div class="avatar-actions">
      <button type="button" class="btn btn--sm btn--solid" data-avatar-card-toggle aria-pressed="false">切换可用状态</button>
      <button type="button" class="btn btn--sm" data-avatar-card-note>查看说明</button>
    </div>
    <p class="status" data-avatar-card-status role="status">当前状态：可联系。</p>
  </div>
</article>`,
      js: `
const toggle = $('[data-avatar-card-toggle]');
const chip = $('[data-avatar-card-chip]');
const status = $('[data-avatar-card-status]');
toggle.addEventListener('click', () => {
  const away = toggle.getAttribute('aria-pressed') !== 'true';
  toggle.setAttribute('aria-pressed', String(away));
  chip.textContent = away ? '专注中' : '可联系';
  status.textContent = away ? '当前状态：专注中，稍后回复。' : '当前状态：可联系。';
  announce(status.textContent);
});
$('[data-avatar-card-note]').addEventListener('click', () => {
  status.textContent = '名片说明已显示：所有内容均为抽象示例。';
  announce(status.textContent);
});
`,
    },
  ],
});

/* ------------------------------------------------------------------ *
 * progress helpers (shared only where the demonstration needs identical
 * values; each hero and page composition below is structurally different)
 * ------------------------------------------------------------------ */
function progressRangeHtml(): string {
  return `<div class="progress-control">
    <div class="progress-control-head">
      <label class="label" for="progress-range">拖动示例数值</label>
      <output for="progress-range" data-progress-output aria-live="polite">42%</output>
    </div>
    <input class="progress-range" id="progress-range" data-progress-range type="range" min="0" max="100" step="1" value="42" aria-describedby="progress-hint">
    <p class="hint" id="progress-hint">拖动滑块或用方向键调整；横轴、圆环与跑动图标会同步到同一个数值。</p>
  </div>`;
}

function progressSyncHtml(): string {
  return `<div class="progress-sync" role="group" aria-label="三种表达同值对照">
    <div class="sync-cell">
      <span class="sync-label">横轴</span>
      <div class="sync-linear" aria-hidden="true"><span data-mini-fill style="width:42%"></span></div>
      <span class="sync-value"><span data-mini-value="linear">42</span><span class="sync-unit">%</span></span>
    </div>
    <div class="sync-cell">
      <span class="sync-label">圆环</span>
      <svg class="sync-ring" viewBox="0 0 44 44" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">
        <circle cx="22" cy="22" r="17" fill="none" stroke="var(--border)" stroke-width="5"/>
        <circle data-mini-ring cx="22" cy="22" r="17" fill="none" stroke="var(--accent)" stroke-width="5" stroke-linecap="round" pathLength="100" stroke-dasharray="42 100" transform="rotate(-90 22 22)"/>
      </svg>
      <span class="sync-value"><span data-mini-value="ring">42</span><span class="sync-unit">%</span></span>
    </div>
    <div class="sync-cell">
      <span class="sync-label">跑动</span>
      <div class="sync-runner" aria-hidden="true"><span class="sync-runner-icon" data-mini-runner style="left:42%">${miniRunnerSvg()}</span></div>
      <span class="sync-value"><span data-mini-value="runner">42</span><span class="sync-unit">%</span></span>
    </div>
  </div>`;
}

const progressJs = `
const range = $('[data-progress-range]');
const output = $('[data-progress-output]');
const hero = $('[data-hero-progress]');
const apply = () => {
  const value = Math.max(0, Math.min(100, Number(range.value) || 0));
  hero.setAttribute('aria-valuenow', String(value));
  hero.setAttribute('aria-valuetext', value + '%');
  $$('[data-progress-number]').forEach((entry) => { entry.textContent = String(value); });
  $$('[data-ring-percent]').forEach((entry) => { entry.textContent = value + '%'; });
  $$('[data-linear-fill]').forEach((entry) => { entry.style.width = value + '%'; });
  $$('[data-linear-marker]').forEach((entry) => { entry.style.left = value + '%'; });
  $$('[data-ring-value]').forEach((entry) => { entry.setAttribute('stroke-dasharray', value + ' 100'); });
  $$('[data-runner-icon]').forEach((entry) => { entry.style.left = value + '%'; });
  $$('[data-mini-fill]').forEach((entry) => { entry.style.width = value + '%'; });
  $$('[data-mini-ring]').forEach((entry) => { entry.setAttribute('stroke-dasharray', value + ' 100'); });
  $$('[data-mini-runner]').forEach((entry) => { entry.style.left = value + '%'; });
  $$('[data-mini-value="linear"]').forEach((entry) => { entry.textContent = String(value); });
  $$('[data-mini-value="ring"]').forEach((entry) => { entry.textContent = String(value); });
  $$('[data-mini-value="runner"]').forEach((entry) => { entry.textContent = String(value); });
  output.textContent = value + '%';
};
range.addEventListener('input', apply);
range.addEventListener('change', () => announce('示例进度已调整为 ' + range.value + '%。'));
apply();
`;

const PROGRESS_COMMON_CSS = `
.progress-page{display:grid;gap:14px;max-width:780px;min-width:0}
.progress-hero{
  position:relative;border:1px solid var(--border);border-radius:calc(var(--radius) + 1px);
  background:color-mix(in srgb,var(--canvas) 25%,var(--surface));padding:16px;min-width:0;overflow:hidden;
}
.progress-hero::before{
  content:"";position:absolute;right:-44px;top:-44px;width:130px;height:130px;border-radius:50%;
  background:color-mix(in srgb,var(--accent) 7%,transparent);pointer-events:none;
}
.progress-hero-head{display:flex;align-items:end;justify-content:space-between;gap:12px;flex-wrap:wrap;position:relative}
.progress-number{font-family:var(--mono);font-size:clamp(1.8rem, 5vw, 2.7rem);line-height:.95;font-weight:600;color:var(--accent);letter-spacing:-.04em}
.progress-number small{font-size:.36em;color:var(--muted);font-weight:500;letter-spacing:0}
.progress-label{display:grid;gap:2px}
.progress-label strong{font-size:.88rem}
.progress-label span{font-size:.7rem;color:var(--muted)}
.progress-linear-track{
  position:relative;height:10px;border-radius:999px;margin-top:16px;
  background:color-mix(in srgb,var(--border) 72%,transparent);overflow:visible;
}
.progress-linear-fill{
  position:absolute;inset:0 auto 0 0;width:42%;border-radius:inherit;
  background:linear-gradient(90deg,var(--accent),color-mix(in srgb,var(--accent) 70%,#7aa88f));
}
.progress-linear-marker{
  position:absolute;top:50%;left:42%;width:18px;height:18px;border-radius:50%;
  transform:translate(-50%,-50%);background:var(--surface);border:3px solid var(--accent);
  box-shadow:0 2px 6px -1px rgba(20,30,22,.3);
}
.progress-axis{display:flex;justify-content:space-between;margin-top:8px;color:var(--muted);font-family:var(--mono);font-size:.6rem}
.progress-caption{margin:8px 0 0;font-size:.72rem;color:var(--muted);line-height:1.5;max-width:52ch}
.progress-sync{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:7px}
.sync-cell{
  display:grid;grid-template-columns:1fr auto;grid-template-rows:auto auto;align-items:center;gap:5px 6px;
  padding:8px 9px;border:1px solid var(--border);border-radius:9px;background:var(--surface);min-width:0;
}
.sync-label{grid-column:1/-1;font-size:.64rem;color:var(--muted)}
.sync-linear{position:relative;height:5px;border-radius:999px;background:color-mix(in srgb,var(--border) 75%,transparent);overflow:hidden}
.sync-linear span{display:block;height:100%;border-radius:inherit;background:var(--accent)}
.sync-ring{width:28px;height:28px;display:block}
.sync-runner{position:relative;height:24px;min-width:0;padding:0 6px}
.sync-runner::before{content:"";position:absolute;left:6px;right:6px;top:50%;height:1px;background:var(--border)}
.sync-runner-icon{position:absolute;top:50%;left:42%;width:20px;height:20px;transform:translate(-50%,-50%);color:var(--accent)}
.sync-runner-icon svg{display:block;width:100%;height:100%}
.sync-value{grid-column:1/-1;justify-self:end;font-family:var(--mono);font-size:.8rem;font-weight:600;color:var(--accent);line-height:1}
.sync-unit{font-size:.58em;color:var(--muted);margin-left:1px}
.progress-control{display:grid;gap:6px;min-width:0;border-top:1px solid var(--border);padding-top:10px}
.progress-control-head{display:flex;align-items:center;justify-content:space-between;gap:10px}
.progress-control-head output{font-family:var(--mono);font-size:.72rem;color:var(--accent)}
.progress-range{width:100%;accent-color:var(--accent);min-height:28px;margin:0;cursor:pointer}
@media (prefers-reduced-motion: reduce){
  .runner-leg,.runner-bob,.runner-dust,.progress-linear-fill,.progress-linear-marker,.sync-linear span,.sync-runner-icon{animation:none !important;transition:none !important}
}
`;

defineComponent({
  id: 'progress',
  label: '进度',
  variants: [
    {
      id: 'linear',
      name: '线性进度',
      description: '横向轴线承载填充与当前位置标记，拖动示例数值时轴线、圆环与跑动图标同步。',
      structure: '横轴 track/fill/marker + 0/50/100 刻度 + 三表达同值带 + 拖动控件；横轴是视觉主角。',
      useWhen: 'PC 表单或任务列表的连续完成度，用户需要沿横向轴线快速估算位置。',
      css: `${PROGRESS_COMMON_CSS}
.linear-hero .progress-hero-head{margin-bottom:2px}
.linear-note{display:grid;gap:4px;margin-top:9px}
`,
      html: () => `<div class="progress-page">
  <section class="progress-hero linear-hero" data-hero-progress role="progressbar" aria-label="示例线性进度" aria-valuemin="0" aria-valuemax="100" aria-valuenow="42" aria-valuetext="42%">
    <div class="progress-hero-head">
      <div class="progress-label"><span class="kicker">线性进度 · 横轴</span><strong>示例任务完成度</strong><span>沿横轴读取当前位置</span></div>
      <span class="progress-number"><span data-progress-number>42</span><small>%</small></span>
    </div>
    <div class="progress-linear-track" data-linear-track>
      <span class="progress-linear-fill" data-linear-fill></span>
      <span class="progress-linear-marker" data-linear-marker aria-hidden="true"></span>
    </div>
    <div class="progress-axis" aria-hidden="true"><span>0</span><span>25</span><span>50</span><span>75</span><span>100</span></div>
    <div class="linear-note">
      <p class="progress-caption">横轴填充表示已完成比例；圆点标记当前位置，刻度提供粗略参照。</p>
    </div>
  </section>
  ${progressSyncHtml()}
  ${progressRangeHtml()}
</div>`,
      js: progressJs,
    },
    {
      id: 'ring',
      name: '圆环进度',
      description: 'SVG 圆环以真实 stroke-dasharray 画出百分比，中心数字与圆环保持同一数值。',
      structure: '左右双栏：SVG circle 环 + 中心百分比 + 右侧说明与拖动控件；三表达同值带收尾。',
      useWhen: 'APP 仪表盘、PC 指标卡等需要一眼看到单一完成比例的场合。',
      css: `${PROGRESS_COMMON_CSS}
.ring-layout{display:grid;grid-template-columns:auto minmax(0,1fr);gap:18px;align-items:center;padding:16px;border:1px solid var(--border);border-radius:calc(var(--radius) + 1px);background:color-mix(in srgb,var(--canvas) 22%,var(--surface))}
.ring-visual{position:relative;width:clamp(138px, 20vw, 182px);aspect-ratio:1;flex:none}
.ring-svg{display:block;width:100%;height:100%;overflow:visible}
.ring-track{fill:none;stroke:color-mix(in srgb,var(--border) 76%,transparent);stroke-width:12}
.ring-value{fill:none;stroke:var(--accent);stroke-width:12;stroke-linecap:round}
.ring-center{position:absolute;inset:0;display:grid;place-content:center;text-align:center;gap:1px;pointer-events:none}
.ring-center strong{font-family:var(--mono);font-size:clamp(1.25rem, 3.4vw, 1.65rem);line-height:1;color:var(--accent);letter-spacing:-.04em}
.ring-center span{font-size:.6rem;color:var(--muted)}
.ring-copy{display:grid;gap:8px;min-width:0}
.ring-copy h2{margin:0;font-size:.95rem;line-height:1.3}
.ring-copy p{margin:0;font-size:.75rem;color:var(--muted);line-height:1.55;max-width:44ch}
.ring-copy .chip{justify-self:start}
.ring-copy .progress-control{border-top:0;padding-top:2px}
@media (max-width: 560px){.ring-layout{grid-template-columns:1fr;justify-items:center;text-align:left}.ring-copy{width:100%}.ring-visual{width:150px}}
`,
      html: () => `<div class="progress-page">
  <section class="ring-layout" data-hero-progress role="progressbar" aria-label="示例圆环百分比进度" aria-valuemin="0" aria-valuemax="100" aria-valuenow="42" aria-valuetext="42%">
    <div class="ring-visual">
      <svg class="ring-svg" data-ring-svg viewBox="0 0 180 180" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">
        <circle class="ring-track" cx="90" cy="90" r="70"/>
        <circle class="ring-value" data-ring-value cx="90" cy="90" r="70" pathLength="100" stroke-dasharray="42 100" transform="rotate(-90 90 90)"/>
      </svg>
      <div class="ring-center"><strong data-ring-percent>42%</strong><span>示例完成度</span></div>
    </div>
    <div class="ring-copy">
      <span class="chip">圆环 · SVG circle</span>
      <h2>把百分比收进一个完整圆形</h2>
      <p>圆环由两个真实 SVG circle 叠成：底环给出总量，彩环用百分比长度的 dasharray 表示数值。</p>
      ${progressRangeHtml()}
    </div>
  </section>
  ${progressSyncHtml()}
</div>`,
      js: progressJs,
    },
    {
      id: 'runner',
      name: '跑动进度',
      description: '横向跑道上，原创跑步 SVG 图标随百分比移动，四肢在正常动态下摆动。',
      structure: '跑道 + 绝对定位 runner SVG + 完成度数字 + 三表达同值带；减少动态偏好时停止四肢摆动。',
      useWhen: 'APP 训练、导入或成长型任务的进度表达，需要比静态进度条更有方向感。',
      css: `${PROGRESS_COMMON_CSS}
.runner-hero{padding:16px 16px 12px}
.runner-hero .progress-hero-head{align-items:start}
.runner-track-wrap{margin-top:12px;padding:0 4px;border:1px solid color-mix(in srgb,var(--border) 75%,transparent);border-radius:calc(var(--radius) * .8);background:color-mix(in srgb,var(--canvas) 30%,var(--surface))}
.runner-lane{position:relative;height:68px;overflow:visible}
.runner-lane::before{content:"";position:absolute;left:26px;right:26px;top:50%;height:2px;border-radius:2px;background:color-mix(in srgb,var(--accent) 28%,var(--border))}
.runner-lane::after{content:"";position:absolute;left:26px;right:26px;top:calc(50% + 7px);height:1px;background:repeating-linear-gradient(90deg,var(--border) 0 6px,transparent 6px 12px)}
.runner-path{position:relative;height:100%;margin:0 26px}
.runner-icon{
  position:absolute;left:42%;top:50%;width:48px;height:48px;color:var(--accent);
  transform:translate(-50%,-50%);z-index:2;display:block;
  filter:drop-shadow(0 4px 4px rgba(20,30,22,.12));
}
.runner-icon svg{display:block;width:100%;height:100%}
.runner-leg{transform-box:fill-box;transform-origin:50% 20%;animation:runner-stride .56s ease-in-out infinite alternate}
.runner-leg--back{animation-delay:.12s;animation-direction:alternate-reverse}
.runner-bob{animation:runner-bob .56s ease-in-out infinite alternate;transform-box:fill-box;transform-origin:50% 100%}
.runner-dust{animation:runner-dust .56s ease-in-out infinite alternate;opacity:.35}
@keyframes runner-stride{from{transform:rotate(-18deg)}to{transform:rotate(19deg)}}
@keyframes runner-bob{from{transform:translateY(1px)}to{transform:translateY(-2px)}}
@keyframes runner-dust{from{transform:translateX(0);opacity:.15}to{transform:translateX(-5px);opacity:.4}}
.runner-finish{position:absolute;right:24px;top:calc(50% - 19px);color:var(--muted);opacity:.55}
.runner-axis{display:flex;justify-content:space-between;margin:2px 26px 0;color:var(--muted);font-family:var(--mono);font-size:.6rem}
.runner-readout{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-top:8px}
.runner-readout span{font-size:.7rem;color:var(--muted)}
@media (max-width: 380px){.runner-icon{width:42px;height:42px}.runner-lane{height:62px}}
`,
      html: () => `<div class="progress-page">
  <section class="runner-hero progress-hero" data-hero-progress role="progressbar" aria-label="示例跑动进度" aria-valuemin="0" aria-valuemax="100" aria-valuenow="42" aria-valuetext="42%">
    <div class="progress-hero-head">
      <div class="progress-label"><span class="kicker">跑动进度 · 横向跑道</span><strong>示例内容迁移</strong><span>跑动图标随百分比前进</span></div>
      <span class="progress-number"><span data-progress-number>42</span><small>%</small></span>
    </div>
    <div class="runner-track-wrap">
      <div class="runner-lane" data-runner-track>
        <div class="runner-path">
          <span class="runner-dust" aria-hidden="true"><svg width="26" height="10" viewBox="0 0 26 10" xmlns="http://www.w3.org/2000/svg"><path d="M1 5h8M4 2h7M7 8h6" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg></span>
          <svg class="runner-icon" data-runner-icon style="left:42%" viewBox="0 0 48 48" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">
            <g class="runner-bob">
              <circle cx="30" cy="9" r="4.5" fill="currentColor"/>
              <path d="M28 15 21 24l7 6-2 11M27 18l8 4 6-2M23 29l-9 6" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>
              <g class="runner-leg" data-runner-leg>
                <path d="M26 29l5 6-2 9" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>
              </g>
              <g class="runner-leg runner-leg--back">
                <path d="M24 30 14 35l-2 7" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>
              </g>
            </g>
          </svg>
          <span class="runner-finish" aria-hidden="true"><svg width="18" height="26" viewBox="0 0 18 26" xmlns="http://www.w3.org/2000/svg"><path d="M3 24V3M3 3h12l-3 5 3 5H3" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg></span>
        </div>
      </div>
      <div class="runner-axis" aria-hidden="true"><span>起点</span><span>半程</span><span>终点</span></div>
    </div>
    <div class="runner-readout"><span>跑动图标位置 = 当前百分比；减少动态偏好时四肢停止摆动。</span><span class="mono" data-runner-label>42%</span></div>
    ${progressRangeHtml()}
  </section>
  ${progressSyncHtml()}
</div>`,
      js: `${progressJs}
const runnerLabel = $('[data-runner-label]');
const labelRange = $('[data-progress-range]');
const syncLabel = () => { runnerLabel.textContent = labelRange.value + '%'; };
labelRange.addEventListener('input', syncLabel);
syncLabel();
`,
    },
  ],
});

/* ------------------------------------------------------------------ *
 * skeleton
 * ------------------------------------------------------------------ */
defineComponent({
  id: 'skeleton',
  label: '骨架屏',
  variants: [
    {
      id: 'primary',
      name: '卡片骨架',
      description: '卡片轮廓先以线条与方块占位，点击加载后替换为一段抽象的示例正文。',
      structure: '触发按钮 + aria-busy 卡片区域 + 骨架占位块 + 延迟替换的内容块；减少动态时关闭微光。',
      useWhen: 'PC 详情卡或 APP 内容卡加载占位，需要保持最终卡片的大致尺寸。',
      css: `
.skeleton-card-demo{display:grid;gap:9px;max-width:600px}
.skeleton-actions{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
.skeleton-card{
  border:1px solid var(--border);border-radius:calc(var(--radius) * .85);padding:14px;
  background:var(--surface);min-height:170px;display:grid;gap:10px;
}
.sk-card-top{display:flex;align-items:center;gap:9px}
.sk-block{
  border-radius:7px;
  background:linear-gradient(100deg,color-mix(in srgb,var(--border) 65%,var(--surface)) 20%,color-mix(in srgb,var(--border) 30%,var(--surface)) 40%,color-mix(in srgb,var(--border) 65%,var(--surface)) 60%);
  background-size:220% 100%;
  animation:skeleton-shimmer 1.4s linear infinite;
}
.sk-avatar{width:34px;height:34px;border-radius:11px;flex:none}
.sk-line{height:9px;width:100%}
.sk-line--short{width:56%}
.sk-line--mid{width:82%}
.sk-box{height:54px;width:100%;border-radius:9px}
@keyframes skeleton-shimmer{from{background-position:160% 0}to{background-position:-80% 0}}
@media (prefers-reduced-motion: reduce){.sk-block{animation:none;background:color-mix(in srgb,var(--border) 55%,var(--surface))}}
.skeleton-loaded{display:grid;gap:7px;min-height:150px;align-content:start}
.skeleton-loaded h2{margin:0;font-size:.98rem}
.skeleton-loaded p{margin:0;font-size:.76rem;color:var(--muted);line-height:1.55;max-width:52ch}
.skeleton-loaded .row{margin-top:3px}
.skeleton-card .status{font-size:.7rem}
`,
      html: () => `<div class="skeleton-card-demo" data-skeleton-card>
  <div class="skeleton-actions">
    <p class="hint">占位块保持最终卡片的大致尺寸，加载完成后替换为抽象示例内容。</p>
    <button type="button" class="btn btn--sm" data-skeleton-toggle aria-pressed="false">加载示例内容</button>
  </div>
  <div class="skeleton-card" data-skeleton-region aria-busy="true">
    <div data-skeleton-placeholder class="stack" aria-hidden="true">
      <div class="sk-card-top"><span class="sk-block sk-avatar"></span><span class="sk-block sk-line sk-line--short"></span></div>
      <span class="sk-block sk-line"></span>
      <span class="sk-block sk-line sk-line--mid"></span>
      <span class="sk-block sk-box"></span>
      <span class="sk-block sk-line sk-line--short"></span>
    </div>
    <div data-skeleton-loaded class="skeleton-loaded" hidden>
      <span class="chip">示例内容</span>
      <h2>示例卡片已就绪</h2>
      <p>这是加载完成后的抽象正文，用来说明骨架屏只替代占位形态，不展示真实业务数据。</p>
      <div class="row"><button type="button" class="btn btn--sm btn--solid">查看示例</button><span class="status">仅当前页面</span></div>
    </div>
    <p class="status" data-skeleton-status role="status">正在展示占位骨架。</p>
  </div>
</div>`,
      js: `
const toggle = $('[data-skeleton-toggle]');
const region = $('[data-skeleton-region]');
const placeholder = $('[data-skeleton-placeholder]');
const loaded = $('[data-skeleton-loaded]');
const status = $('[data-skeleton-status]');
let loading = false;
const showLoaded = () => {
  loading = false;
  placeholder.hidden = true;
  loaded.hidden = false;
  region.setAttribute('aria-busy', 'false');
  toggle.disabled = false;
  toggle.textContent = '重新加载';
  toggle.setAttribute('aria-pressed', 'true');
  status.textContent = '示例内容已加载。';
  announce(status.textContent);
};
toggle.addEventListener('click', () => {
  if (loading) return;
  loading = true;
  placeholder.hidden = false;
  loaded.hidden = true;
  region.setAttribute('aria-busy', 'true');
  toggle.disabled = true;
  toggle.textContent = '加载中…';
  status.textContent = '正在加载示例内容，占位骨架保持尺寸。';
  setTimeout(showLoaded, 620);
});
`,
    },
    {
      id: 'secondary',
      name: '列表骨架',
      description: '多行头像与文本占位组成列表骨架，加载完成后一次性出现三条示例记录。',
      structure: '列表区域 aria-busy + 三行头像/双行文本占位 + 完成后的列表项；行高保持稳定。',
      useWhen: 'PC 消息列表或 APP 记录流的初始加载，希望减少布局跳动。',
      css: `
.skeleton-list-demo{display:grid;gap:9px;max-width:620px}
.skeleton-list-head{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
.skeleton-list{border:1px solid var(--border);border-radius:calc(var(--radius) * .8);overflow:hidden;background:var(--surface)}
.sk-row{display:grid;grid-template-columns:34px minmax(0,1fr) auto;align-items:center;gap:9px;padding:11px 12px;border-bottom:1px solid var(--border)}
.sk-row:last-child{border-bottom:0}
.sk-lines{display:grid;gap:5px;min-width:0}
.sk-pill{width:44px;height:16px;border-radius:999px}
.sk-loaded-row{display:grid;grid-template-columns:34px minmax(0,1fr) auto;align-items:center;gap:9px;padding:11px 12px;border-bottom:1px solid var(--border)}
.sk-loaded-row:last-child{border-bottom:0}
.sk-loaded-row .row-avatar{display:grid;place-items:center;width:34px;height:34px;border-radius:10px;background:color-mix(in srgb,var(--accent) 9%,var(--surface));color:var(--accent)}
.sk-loaded-row .row-copy{display:grid;gap:1px;min-width:0}
.sk-loaded-row strong{font-size:.79rem;font-weight:600}
.sk-loaded-row small{font-size:.68rem;color:var(--muted)}
.sk-loaded-row .chip{font-size:.61rem}
@media (max-width: 380px){.sk-row,.sk-loaded-row{grid-template-columns:30px minmax(0,1fr)}.sk-row .sk-pill,.sk-loaded-row .chip{display:none}}
`,
      html: () => `<div class="skeleton-list-demo" data-skeleton-list>
  <div class="skeleton-list-head">
    <p class="hint">列表先展示三行占位，完成后替换为同样的三行示例记录。</p>
    <button type="button" class="btn btn--sm" data-skeleton-list-toggle aria-pressed="false">加载示例列表</button>
  </div>
  <div class="skeleton-list" data-skeleton-list-region aria-busy="true">
    <div data-skeleton-list-placeholder aria-hidden="true">
      <div class="sk-row"><span class="sk-block sk-avatar"></span><span class="sk-lines"><span class="sk-block sk-line"></span><span class="sk-block sk-line sk-line--short"></span></span><span class="sk-block sk-pill"></span></div>
      <div class="sk-row"><span class="sk-block sk-avatar"></span><span class="sk-lines"><span class="sk-block sk-line sk-line--mid"></span><span class="sk-block sk-line sk-line--short"></span></span><span class="sk-block sk-pill"></span></div>
      <div class="sk-row"><span class="sk-block sk-avatar"></span><span class="sk-lines"><span class="sk-block sk-line"></span><span class="sk-block sk-line sk-line--mid"></span></span><span class="sk-block sk-pill"></span></div>
    </div>
    <div data-skeleton-list-loaded hidden>
      <div class="sk-loaded-row"><span class="row-avatar">${icon('file', 'icon icon--sm')}</span><span class="row-copy"><strong>示例记录 A</strong><small>结构信息已整理</small></span><span class="chip">示例</span></div>
      <div class="sk-loaded-row"><span class="row-avatar">${icon('folder', 'icon icon--sm')}</span><span class="row-copy"><strong>示例记录 B</strong><small>资料分组已就绪</small></span><span class="chip">示例</span></div>
      <div class="sk-loaded-row"><span class="row-avatar">${icon('clock', 'icon icon--sm')}</span><span class="row-copy"><strong>示例记录 C</strong><small>等待下一次更新</small></span><span class="chip">示例</span></div>
    </div>
  </div>
  <p class="status" data-skeleton-list-status role="status">正在展示列表占位。</p>
</div>`,
      js: `
const toggle = $('[data-skeleton-list-toggle]');
const region = $('[data-skeleton-list-region]');
const placeholder = $('[data-skeleton-list-placeholder]');
const loaded = $('[data-skeleton-list-loaded]');
const status = $('[data-skeleton-list-status]');
let loading = false;
toggle.addEventListener('click', () => {
  if (loading) return;
  loading = true;
  placeholder.hidden = false;
  loaded.hidden = true;
  region.setAttribute('aria-busy', 'true');
  toggle.disabled = true;
  toggle.textContent = '加载中…';
  status.textContent = '正在加载示例列表。';
  setTimeout(() => {
    loading = false;
    placeholder.hidden = true;
    loaded.hidden = false;
    region.setAttribute('aria-busy', 'false');
    toggle.disabled = false;
    toggle.textContent = '重新加载';
    toggle.setAttribute('aria-pressed', 'true');
    status.textContent = '示例列表已加载。';
    announce(status.textContent);
  }, 620);
});
`,
    },
    {
      id: 'expressive',
      name: '对话骨架',
      description: '左右分布的消息气泡占位模拟一段对话加载，完成后替换为两条抽象示例消息。',
      structure: '对话容器 aria-busy + 左右气泡骨架 + 输入区禁用态 + 完成后的示例消息；布局更像聊天。',
      useWhen: 'APP 对话或 PC 消息详情加载，需要保留气泡方向与输入区位置。',
      css: `
.skeleton-chat-demo{display:grid;gap:9px;max-width:600px}
.skeleton-chat-head{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
.skeleton-chat{
  border:1px solid var(--border);border-radius:calc(var(--radius) * .85);background:var(--surface);
  padding:12px;display:grid;gap:9px;min-height:240px;
}
.sk-bubble{max-width:78%;padding:9px;border-radius:12px;display:grid;gap:5px}
.sk-bubble--left{justify-self:start;border-bottom-left-radius:3px;background:color-mix(in srgb,var(--canvas) 55%,var(--surface))}
.sk-bubble--right{justify-self:end;border-bottom-right-radius:3px;background:color-mix(in srgb,var(--accent) 8%,var(--surface))}
.sk-bubble .sk-line{height:7px}
.sk-bubble .sk-line:last-child{width:68%}
.chat-loaded-bubble{max-width:82%;padding:9px 11px;border-radius:12px;font-size:.77rem;line-height:1.5}
.chat-loaded-bubble--left{justify-self:start;border-bottom-left-radius:3px;background:color-mix(in srgb,var(--canvas) 55%,var(--surface));color:var(--muted)}
.chat-loaded-bubble--right{justify-self:end;border-bottom-right-radius:3px;background:color-mix(in srgb,var(--accent) 10%,var(--surface));color:var(--text)}
.chat-composer{display:flex;align-items:center;gap:6px;border-top:1px solid var(--border);padding-top:9px;color:var(--muted);font-size:.72rem}
.chat-composer .composer-box{flex:1;min-width:0;padding:7px 9px;border:1px solid var(--border);border-radius:8px;background:color-mix(in srgb,var(--canvas) 28%,var(--surface))}
.chat-composer .btn{min-height:32px}
`,
      html: () => `<div class="skeleton-chat-demo" data-skeleton-chat>
  <div class="skeleton-chat-head">
    <p class="hint">二条消息方向不同的骨架，加载完成后替换为抽象示例对话。</p>
    <button type="button" class="btn btn--sm" data-skeleton-chat-toggle aria-pressed="false">加载示例对话</button>
  </div>
  <div class="skeleton-chat" data-skeleton-chat-region aria-busy="true">
    <div data-skeleton-chat-placeholder aria-hidden="true">
      <div class="sk-bubble sk-bubble--left"><span class="sk-block sk-line"></span><span class="sk-block sk-line"></span></div>
      <div class="sk-bubble sk-bubble--right"><span class="sk-block sk-line"></span><span class="sk-block sk-line"></span></div>
      <div class="sk-bubble sk-bubble--left"><span class="sk-block sk-line"></span><span class="sk-block sk-line"></span></div>
    </div>
    <div data-skeleton-chat-loaded hidden>
      <p class="chat-loaded-bubble chat-loaded-bubble--left">示例对话：这里只展示抽象的对话气泡，不包含真实联系人内容。</p>
      <p class="chat-loaded-bubble chat-loaded-bubble--right">示例回复：加载完成后的文本用于验证占位替换，不写入网络或存储。</p>
    </div>
    <div class="chat-composer"><span class="composer-box" aria-hidden="true">输入消息（示例）</span><button type="button" class="btn btn--sm" data-skeleton-chat-send disabled>发送</button></div>
    <p class="status" data-skeleton-chat-status role="status">正在展示对话占位。</p>
  </div>
</div>`,
      js: `
const toggle = $('[data-skeleton-chat-toggle]');
const region = $('[data-skeleton-chat-region]');
const placeholder = $('[data-skeleton-chat-placeholder]');
const loaded = $('[data-skeleton-chat-loaded]');
const send = $('[data-skeleton-chat-send]');
const status = $('[data-skeleton-chat-status]');
let loading = false;
toggle.addEventListener('click', () => {
  if (loading) return;
  loading = true;
  placeholder.hidden = false;
  loaded.hidden = true;
  region.setAttribute('aria-busy', 'true');
  send.disabled = true;
  toggle.disabled = true;
  toggle.textContent = '加载中…';
  status.textContent = '正在加载示例对话。';
  setTimeout(() => {
    loading = false;
    placeholder.hidden = true;
    loaded.hidden = false;
    region.setAttribute('aria-busy', 'false');
    send.disabled = false;
    toggle.disabled = false;
    toggle.textContent = '重新加载';
    toggle.setAttribute('aria-pressed', 'true');
    status.textContent = '示例对话已加载。';
    announce(status.textContent);
  }, 620);
});
`,
    },
  ],
});

/* ------------------------------------------------------------------ *
 * empty-state
 * ------------------------------------------------------------------ */
defineComponent({
  id: 'empty-state',
  label: '空状态',
  variants: [
    {
      id: 'primary',
      name: '搜索无果',
      description: '检索没有匹配时展示放大镜插画、原始查询与清除动作，输入“示例”可回到结果。',
      structure: '检索表单 + 结果区 + 空状态插画/查询回显/清除按钮；空状态由真实本地过滤触发。',
      useWhen: 'PC 检索结果页或 APP 搜索页，需要清楚告诉用户为何没有内容并给出恢复路径。',
      css: `
.empty-search{display:grid;gap:11px;max-width:620px}
.empty-search-form{display:flex;gap:6px;align-items:center;flex-wrap:wrap}
.empty-search-form .input{flex:1;min-width:150px}
.empty-panel{
  border:1px solid var(--border);border-radius:calc(var(--radius) * .85);padding:13px;
  background:var(--surface);display:grid;gap:9px;justify-items:center;text-align:center;
}
.empty-panel .art{max-width:280px}
.empty-panel h2{margin:0;font-size:.95rem}
.empty-panel p{margin:0;color:var(--muted);font-size:.75rem;line-height:1.5;max-width:42ch}
.empty-query{font-family:var(--mono);color:var(--text);background:color-mix(in srgb,var(--accent) 8%,var(--surface));padding:1px 5px;border-radius:4px;overflow-wrap:anywhere}
.empty-result{
  border:1px solid var(--border);border-radius:calc(var(--radius) * .7);padding:10px 12px;
  background:var(--surface);display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;font-size:.78rem;
}
.empty-result strong{font-size:.8rem}
.empty-result span{color:var(--muted);font-size:.7rem}
`,
      html: () => `<div class="empty-search" data-empty-search>
  <form class="empty-search-form" data-empty-form>
    <label class="sr-only" for="empty-search-input">示例检索关键词</label>
    <input class="input" id="empty-search-input" data-empty-input type="search" autocomplete="off" placeholder="输入关键词，例如“示例”" aria-describedby="empty-search-hint">
    <button type="submit" class="btn btn--sm btn--solid">检索示例</button>
  </form>
  <p class="hint" id="empty-search-hint">本地过滤演示：输入“示例”会出现一条结果，其他关键词会触发空状态。</p>
  <div class="empty-result" data-empty-result hidden>
    <div><strong>示例结果 1</strong><br><span>与关键词匹配的抽象条目</span></div>
    <button type="button" class="btn btn--sm" data-empty-clear>清除检索</button>
  </div>
  <div class="empty-panel" data-empty-panel hidden>
    ${artSearchEmpty()}
    <h2>没有找到匹配的示例</h2>
    <p>“<span class="empty-query" data-empty-query></span>”没有对应内容。可以清除关键词，或换一个示例词再试。</p>
    <button type="button" class="btn btn--sm btn--solid" data-empty-clear>清除检索</button>
  </div>
  <p class="status" data-empty-status role="status">尚未开始检索。</p>
</div>`,
      js: `
const form = $('[data-empty-form]');
const input = $('[data-empty-input]');
const result = $('[data-empty-result]');
const panel = $('[data-empty-panel]');
const query = $('[data-empty-query]');
const status = $('[data-empty-status]');
const show = (which) => {
  result.hidden = which !== 'result';
  panel.hidden = which !== 'empty';
};
form.addEventListener('submit', (event) => {
  event.preventDefault();
  const value = input.value.trim();
  if (!value) {
    show('none');
    status.textContent = '请输入示例检索关键词。';
    input.focus();
    return;
  }
  query.textContent = value;
  show(value.includes('示例') ? 'result' : 'empty');
  status.textContent = value.includes('示例') ? '找到 1 条示例结果。' : '没有匹配内容，已显示空状态。';
  announce(status.textContent);
});
$$('[data-empty-clear]').forEach((button) => button.addEventListener('click', () => {
  input.value = '';
  show('none');
  status.textContent = '已清除检索，返回初始状态。';
  input.focus();
  announce(status.textContent);
}));
`,
    },
    {
      id: 'secondary',
      name: '初次空白',
      description: '首次进入时用原创插画说明可以创建第一张示例卡，创建表单在同一区域展开。',
      structure: '空状态插画 + 主行动 + 内联创建表单 + 可删除的示例列表；空态随列表有无切换。',
      useWhen: 'APP 新空间或 PC 新项目首次进入，需要从零创建第一条内容。',
      css: `
.first-empty{display:grid;gap:11px;max-width:560px}
.first-empty-panel{
  border:1px dashed var(--border);border-radius:calc(var(--radius) * .9);padding:15px;
  display:grid;gap:8px;justify-items:center;text-align:center;background:color-mix(in srgb,var(--canvas) 25%,var(--surface));
}
.first-empty-panel .art{max-width:270px}
.first-empty-panel h2{margin:0;font-size:.96rem}
.first-empty-panel p{margin:0;color:var(--muted);font-size:.75rem;line-height:1.5;max-width:40ch}
.first-create{border:1px solid var(--border);border-radius:calc(var(--radius) * .75);padding:12px;background:var(--surface);display:grid;gap:8px}
.first-create h2{margin:0;font-size:.86rem}
.first-create-actions{display:flex;gap:6px;flex-wrap:wrap}
.first-list{list-style:none;margin:0;padding:0;display:grid;gap:5px}
.first-item{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 10px;border:1px solid var(--border);border-radius:8px;background:var(--surface);font-size:.78rem}
.first-item .row-avatar{display:grid;place-items:center;width:26px;height:26px;border-radius:8px;background:color-mix(in srgb,var(--accent) 9%,var(--surface));color:var(--accent);flex:none}
.first-item span{display:flex;align-items:center;gap:7px;min-width:0}
.first-item button{display:grid;place-items:center;width:26px;height:26px;border:0;border-radius:6px;background:transparent;color:var(--muted)}
.first-item button:hover{background:color-mix(in srgb,var(--accent) 8%,var(--surface));color:var(--text)}
`,
      html: () => `<div class="first-empty" data-first-empty>
  <div class="first-empty-panel" data-first-empty-panel>
    ${artFirstUse()}
    <h2>从第一张示例卡开始</h2>
    <p>这个示例空间还没有内容。创建一条抽象条目，或稍后继续浏览。</p>
    <button type="button" class="btn btn--solid" data-first-create-open>创建示例条目</button>
  </div>
  <div class="first-create" data-first-create hidden>
    <h2>新建示例条目</h2>
    <label class="label" for="first-name">示例名称</label>
    <input class="input" id="first-name" data-first-name type="text" maxlength="30" autocomplete="off" placeholder="输入示例名称">
    <div class="first-create-actions">
      <button type="button" class="btn btn--sm btn--solid" data-first-save>创建</button>
      <button type="button" class="btn btn--sm" data-first-cancel>取消</button>
    </div>
  </div>
  <ul class="first-list" data-first-list aria-label="已创建的示例条目"></ul>
</div>`,
      js: `
const emptyPanel = $('[data-first-empty-panel]');
const form = $('[data-first-create]');
const input = $('[data-first-name]');
const list = $('[data-first-list]');
$('[data-first-create-open]').addEventListener('click', () => {
  form.hidden = false;
  input.focus();
});
$('[data-first-cancel]').addEventListener('click', () => { form.hidden = true; });
$('[data-first-save]').addEventListener('click', () => {
  const value = input.value.trim();
  if (!value) { input.focus(); return; }
  const item = document.createElement('li');
  item.className = 'first-item';
  const label = document.createElement('span');
  const iconWrap = document.createElement('span');
  iconWrap.className = 'row-avatar';
  iconWrap.setAttribute('aria-hidden', 'true');
  iconWrap.innerHTML = '<svg class="icon icon--sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M7 3.5h7l4 4V21H7z"/><path d="M14 3.5V8h4"/></svg>';
  const text = document.createElement('strong');
  text.textContent = value;
  label.append(iconWrap, text);
  const remove = document.createElement('button');
  remove.type = 'button';
  remove.setAttribute('aria-label', '删除示例条目 ' + value);
  remove.innerHTML = '<svg class="icon icon--sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg>';
  remove.addEventListener('click', () => {
    item.remove();
    emptyPanel.hidden = list.children.length > 0;
    announce('示例条目已删除。');
  });
  item.append(label, remove);
  list.append(item);
  emptyPanel.hidden = true;
  form.hidden = true;
  input.value = '';
  announce('已创建示例条目：' + value + '。');
});
`,
    },
    {
      id: 'expressive',
      name: '筛选空态',
      description: '筛选到没有示例的分组时，空状态在列表右侧给出漏斗插画与重置筛选动作。',
      structure: '筛选 select + 列表/空状态并排；空状态保持版式位置不跳走，重置后恢复列表。',
      useWhen: 'APP 筛选页或 PC 数据列表，需要让用户理解空结果来自筛选而非无数据。',
      css: `
.filter-empty{display:grid;gap:10px;max-width:680px}
.filter-empty-head{display:flex;align-items:end;justify-content:space-between;gap:8px;flex-wrap:wrap}
.filter-empty-head .field{gap:3px}
.filter-empty-head select{min-height:34px;padding:4px 9px;font-size:.76rem}
.filter-empty-body{display:grid;grid-template-columns:minmax(0,1.1fr) minmax(0,.9fr);gap:9px;align-items:stretch}
.filter-items{list-style:none;margin:0;padding:0;display:grid;gap:5px;align-content:start}
.filter-item{display:flex;align-items:center;gap:8px;padding:8px 10px;border:1px solid var(--border);border-radius:8px;background:var(--surface);font-size:.76rem}
.filter-item .filter-icon{display:grid;place-items:center;width:24px;height:24px;border-radius:7px;background:color-mix(in srgb,var(--accent) 8%,var(--surface));color:var(--accent);flex:none}
.filter-empty-panel{
  border:1px dashed var(--border);border-radius:calc(var(--radius) * .75);padding:12px;
  display:grid;gap:7px;place-items:center;text-align:center;background:color-mix(in srgb,var(--canvas) 24%,var(--surface));
}
.filter-empty-panel .art{max-width:230px}
.filter-empty-panel h2{margin:0;font-size:.86rem}
.filter-empty-panel p{margin:0;font-size:.7rem;color:var(--muted);line-height:1.45;max-width:30ch}
.filter-empty-panel[hidden]{display:none}
@media (max-width: 520px){.filter-empty-body{grid-template-columns:1fr}}
`,
      html: () => `<div class="filter-empty" data-filter-empty>
  <div class="filter-empty-head">
    <div class="field">
      <label class="label" for="filter-empty-select">筛选示例分组</label>
      <select class="select" id="filter-empty-select" data-filter-select>
        <option value="all">全部示例</option>
        <option value="a">示例组 A</option>
        <option value="b">示例组 B</option>
        <option value="archived">已归档（为空）</option>
      </select>
    </div>
    <p class="status" data-filter-status role="status">显示全部 3 项示例。</p>
  </div>
  <div class="filter-empty-body">
    <ul class="filter-items" data-filter-items>
      <li class="filter-item" data-filter-group="a"><span class="filter-icon" aria-hidden="true">${icon('file', 'icon icon--sm')}</span>条目 A · 示例组 A</li>
      <li class="filter-item" data-filter-group="a"><span class="filter-icon" aria-hidden="true">${icon('folder', 'icon icon--sm')}</span>条目 B · 示例组 A</li>
      <li class="filter-item" data-filter-group="b"><span class="filter-icon" aria-hidden="true">${icon('list', 'icon icon--sm')}</span>条目 C · 示例组 B</li>
    </ul>
    <div class="filter-empty-panel" data-filter-panel hidden>
      ${artFilterEmpty()}
      <h2>该筛选下暂无示例</h2>
      <p>筛选条件本身有效，只是这个分组还没有内容。</p>
      <button type="button" class="btn btn--sm" data-filter-reset>重置筛选</button>
    </div>
  </div>
</div>`,
      js: `
const select = $('[data-filter-select]');
const items = $$('[data-filter-items] .filter-item');
const panel = $('[data-filter-panel]');
const status = $('[data-filter-status]');
const update = () => {
  let visible = 0;
  items.forEach((item) => {
    const show = select.value === 'all' || item.getAttribute('data-filter-group') === select.value;
    item.hidden = !show;
    if (show) visible += 1;
  });
  panel.hidden = visible > 0;
  status.textContent = visible > 0 ? '显示 ' + visible + ' 项示例。' : '当前筛选没有匹配的示例。';
};
select.addEventListener('change', update);
$('[data-filter-reset]').addEventListener('click', () => {
  select.value = 'all';
  update();
  announce('筛选已重置，显示全部示例。');
});
update();
`,
    },
  ],
});

/* ------------------------------------------------------------------ *
 * tree
 * ------------------------------------------------------------------ */
defineComponent({
  id: 'tree',
  label: '树',
  variants: [
    {
      id: 'primary',
      name: '文件目录树',
      description: '文件目录以 role=tree 呈现，方向键展开、收起和移动，文件夹与文件状态分开。',
      structure: '嵌套 role=tree/treeitem/group + roving tabindex + 展开收起按钮状态 + 选中文件；全键盘。',
      useWhen: 'PC 资料目录或代码文件浏览，需要方向键高效移动与展开的多层结构。',
      css: `
.tree-shell{display:grid;gap:9px;max-width:600px;min-width:0}
.tree-toolbar{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
.tree-toolbar .row{gap:5px}
.tree-panel{border:1px solid var(--border);border-radius:calc(var(--radius) * .8);padding:7px;background:var(--surface);min-width:0}
.tree-panel [role="tree"]{list-style:none;margin:0;padding:0;display:grid;gap:1px}
.tree-panel [role="group"]{list-style:none;margin:0;padding:0 0 0 16px;display:grid;gap:1px}
.tree-panel [role="group"][hidden]{display:none}
.tree-item{
  display:flex;align-items:center;gap:6px;min-height:31px;padding:3px 6px;border-radius:6px;
  font-size:.78rem;color:var(--text);cursor:pointer;outline:none;min-width:0;
}
.tree-item:hover{background:color-mix(in srgb,var(--accent) 5%,var(--surface))}
.tree-item:focus-visible{outline:var(--focus);outline-offset:-1px}
.tree-item[aria-selected="true"]{background:color-mix(in srgb,var(--accent) 10%,var(--surface));color:var(--accent)}
.tree-item .tree-twist{display:grid;place-items:center;width:16px;height:16px;flex:none;color:var(--muted);transition:transform .12s ease}
.tree-item[aria-expanded="true"] .tree-twist{transform:rotate(90deg)}
.tree-item .tree-icon{display:grid;place-items:center;width:18px;height:18px;flex:none;color:var(--muted)}
.tree-item[data-folder="true"] .tree-icon{color:var(--accent)}
.tree-item span:last-child{min-width:0;overflow-wrap:anywhere}
.tree-panel .status{font-size:.7rem;padding:4px 2px 0}
`,
      html: () => `<div class="tree-shell" data-tree-primary>
  <div class="tree-toolbar">
    <p class="hint">点击文件夹或按 → 展开；方向键在节点间移动。</p>
    <div class="row">
      <button type="button" class="btn btn--sm" data-tree-expand>展开全部</button>
      <button type="button" class="btn btn--sm" data-tree-collapse>收起全部</button>
    </div>
  </div>
  <div class="tree-panel">
    <ul role="tree" aria-label="示例文件树" data-tree-root>
      <li role="treeitem" aria-level="1" aria-expanded="false" tabindex="0" class="tree-item" data-tree-node data-folder="true">
        <span class="tree-twist" aria-hidden="true">${icon('chevronRight', 'icon icon--sm')}</span>
        <span class="tree-icon" aria-hidden="true">${icon('folder', 'icon icon--sm')}</span>
        <span>示例资料</span>
        <ul role="group" data-tree-group hidden>
          <li role="treeitem" aria-level="2" tabindex="-1" class="tree-item" data-tree-node data-file="true">
            <span class="tree-twist" aria-hidden="true"></span>
            <span class="tree-icon" aria-hidden="true">${icon('file', 'icon icon--sm')}</span>
            <span>结构说明.md</span>
          </li>
          <li role="treeitem" aria-level="2" tabindex="-1" class="tree-item" data-tree-node data-file="true">
            <span class="tree-twist" aria-hidden="true"></span>
            <span class="tree-icon" aria-hidden="true">${icon('file', 'icon icon--sm')}</span>
            <span>字段清单.csv</span>
          </li>
          <li role="treeitem" aria-level="2" aria-expanded="false" tabindex="-1" class="tree-item" data-tree-node data-folder="true">
            <span class="tree-twist" aria-hidden="true">${icon('chevronRight', 'icon icon--sm')}</span>
            <span class="tree-icon" aria-hidden="true">${icon('folder', 'icon icon--sm')}</span>
            <span>草稿</span>
            <ul role="group" data-tree-group hidden>
              <li role="treeitem" aria-level="3" tabindex="-1" class="tree-item" data-tree-node data-file="true">
                <span class="tree-twist" aria-hidden="true"></span>
                <span class="tree-icon" aria-hidden="true">${icon('file', 'icon icon--sm')}</span>
                <span>说明草稿.txt</span>
              </li>
            </ul>
          </li>
        </ul>
      </li>
    </ul>
    <p class="status" data-tree-status role="status">示例资料文件夹已收起。</p>
  </div>
</div>`,
      js: `
const tree = $('[data-tree-root]');
const status = $('[data-tree-status]');
const items = () => $$('[role="treeitem"]', tree);
const visible = () => items().filter((item) => item.offsetParent !== null);
const setTab = (target) => {
  items().forEach((item) => { item.tabIndex = item === target ? 0 : -1; });
  if (target) target.focus();
};
const setExpanded = (item, open) => {
  const group = item.querySelector('[data-tree-group]');
  if (!group) return false;
  item.setAttribute('aria-expanded', String(open));
  group.hidden = !open;
  status.textContent = open ? '已展开：' + item.querySelector('span:last-of-type').textContent : '已收起：' + item.querySelector('span:last-of-type').textContent;
  announce(status.textContent);
  return true;
};
const select = (item) => {
  items().forEach((entry) => entry.removeAttribute('aria-selected'));
  item.setAttribute('aria-selected', 'true');
  status.textContent = '已选中：' + item.querySelector('span:last-of-type').textContent;
  announce(status.textContent);
};
tree.addEventListener('click', (event) => {
  const item = event.target.closest('[role="treeitem"]');
  if (!item) return;
  event.stopPropagation();
  setTab(item);
  if (item.hasAttribute('data-folder')) {
    const open = item.getAttribute('aria-expanded') !== 'true';
    setExpanded(item, open);
  } else {
    select(item);
  }
});
tree.addEventListener('focusin', (event) => {
  const item = event.target.closest('[role="treeitem"]');
  if (!item) return;
  items().forEach((entry) => { entry.tabIndex = entry === item ? 0 : -1; });
});
tree.addEventListener('keydown', (event) => {
  const item = event.target.closest('[role="treeitem"]');
  if (!item) return;
  const all = visible();
  const index = all.indexOf(item);
  if (event.key === 'ArrowDown') {
    event.preventDefault();
    setTab(all[Math.min(all.length - 1, index + 1)]);
  } else if (event.key === 'ArrowUp') {
    event.preventDefault();
    setTab(all[Math.max(0, index - 1)]);
  } else if (event.key === 'Home') {
    event.preventDefault();
    setTab(all[0]);
  } else if (event.key === 'End') {
    event.preventDefault();
    setTab(all[all.length - 1]);
  } else if (event.key === 'ArrowRight') {
    event.preventDefault();
    if (item.getAttribute('aria-expanded') === 'false') {
      setExpanded(item, true);
    } else {
      const group = item.querySelector('[data-tree-group]');
      const first = group ? group.querySelector('[role="treeitem"]') : null;
      if (first) setTab(first);
    }
  } else if (event.key === 'ArrowLeft') {
    event.preventDefault();
    if (item.getAttribute('aria-expanded') === 'true') {
      setExpanded(item, false);
    } else {
      const parent = item.parentElement.closest('[role="treeitem"]');
      if (parent) setTab(parent);
    }
  } else if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault();
    if (item.hasAttribute('data-folder')) setExpanded(item, item.getAttribute('aria-expanded') !== 'true');
    else select(item);
  }
});
$('[data-tree-expand]').addEventListener('click', () => {
  $$('[data-tree-group]', tree).forEach((group) => { group.hidden = false; });
  $$('[role="treeitem"][aria-expanded]', tree).forEach((item) => item.setAttribute('aria-expanded', 'true'));
  status.textContent = '全部文件夹已展开。';
  announce(status.textContent);
});
$('[data-tree-collapse]').addEventListener('click', () => {
  $$('[data-tree-group]', tree).forEach((group) => { group.hidden = true; });
  $$('[role="treeitem"][aria-expanded]', tree).forEach((item) => item.setAttribute('aria-expanded', 'false'));
  status.textContent = '全部文件夹已收起。';
  announce(status.textContent);
});
`,
    },
    {
      id: 'secondary',
      name: '复选目录树',
      description: '分组树带父子复选框，父项显示全选与半选状态，实时汇总叶子节点数量。',
      structure: 'role=tree + 父级 tri-state checkbox + 叶子 checkbox + 计数；不改变原生复选语义。',
      useWhen: 'PC 权限、字段导出等分组多选，需要一次选择整组或部分字段。',
      css: `
.check-tree{display:grid;gap:9px;max-width:560px}
.check-tree-box{border:1px solid var(--border);border-radius:calc(var(--radius) * .8);padding:8px 10px;background:var(--surface)}
.check-tree ul{list-style:none;margin:0;padding:0}
.check-tree [role="group"]{padding-left:20px;border-left:1px dashed var(--border);margin-left:8px}
.check-tree-row{display:flex;align-items:center;gap:8px;min-height:32px;padding:3px 5px;border-radius:6px;font-size:.78rem;cursor:pointer}
.check-tree-row:hover{background:color-mix(in srgb,var(--accent) 5%,var(--surface))}
.check-tree-row input{width:17px;height:17px;accent-color:var(--accent);margin:0;flex:none}
.check-tree-row .tree-folder{color:var(--accent);display:grid;place-items:center;width:17px;height:17px;flex:none}
.check-tree-row span:last-child{min-width:0;overflow-wrap:anywhere}
.check-tree-foot{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
`,
      html: () => `<div class="check-tree" data-tree-checks>
  <div class="check-tree-box">
    <ul role="tree" aria-label="示例字段复选树">
      <li role="treeitem" aria-level="1" aria-expanded="true">
        <label class="check-tree-row"><input type="checkbox" data-check-parent aria-label="全选示例字段组"><span class="tree-folder" aria-hidden="true">${icon('folder', 'icon icon--sm')}</span><span>字段组</span></label>
        <ul role="group">
          <li role="treeitem" aria-level="2"><label class="check-tree-row"><input type="checkbox" data-check-leaf value="标题"><span>标题</span></label></li>
          <li role="treeitem" aria-level="2"><label class="check-tree-row"><input type="checkbox" data-check-leaf value="摘要"><span>摘要</span></label></li>
          <li role="treeitem" aria-level="2"><label class="check-tree-row"><input type="checkbox" data-check-leaf value="元数据"><span>元数据</span></label></li>
        </ul>
      </li>
      <li role="treeitem" aria-level="1" aria-expanded="true">
        <label class="check-tree-row"><input type="checkbox" data-check-parent aria-label="全选示例附件组"><span class="tree-folder" aria-hidden="true">${icon('folder', 'icon icon--sm')}</span><span>附件组</span></label>
        <ul role="group">
          <li role="treeitem" aria-level="2"><label class="check-tree-row"><input type="checkbox" data-check-leaf value="插图"><span>插图</span></label></li>
          <li role="treeitem" aria-level="2"><label class="check-tree-row"><input type="checkbox" data-check-leaf value="附件"><span>附件</span></label></li>
        </ul>
      </li>
    </ul>
  </div>
  <div class="check-tree-foot">
    <p class="status" data-tree-check-status role="status">尚未选择字段。</p>
    <button type="button" class="btn btn--sm" data-tree-check-clear>清空选择</button>
  </div>
</div>`,
      js: `
const parents = $$('[data-check-parent]');
const leaves = $$('[data-check-leaf]');
const status = $('[data-tree-check-status]');
const leavesOf = (parent) => $$('[data-check-leaf]', parent.closest('li'));
const refresh = () => {
  parents.forEach((parent) => {
    const group = leavesOf(parent);
    const selected = group.filter((leaf) => leaf.checked).length;
    parent.checked = group.length > 0 && selected === group.length;
    parent.indeterminate = selected > 0 && selected < group.length;
  });
  const selected = leaves.filter((leaf) => leaf.checked).map((leaf) => leaf.value);
  status.textContent = selected.length ? '已选 ' + selected.length + ' 个字段：' + selected.join('、') + '。' : '尚未选择字段。';
};
parents.forEach((parent) => parent.addEventListener('change', () => {
  leavesOf(parent).forEach((leaf) => { leaf.checked = parent.checked; });
  refresh();
  announce(parent.checked ? '已选择该组全部字段。' : '已取消该组字段。');
}));
leaves.forEach((leaf) => leaf.addEventListener('change', refresh));
$('[data-tree-check-clear]').addEventListener('click', () => {
  leaves.forEach((leaf) => { leaf.checked = false; });
  refresh();
  announce('示例字段选择已清空。');
});
refresh();
`,
    },
    {
      id: 'expressive',
      name: '手风琴树',
      description: '文档目录以按钮树呈现，展开一个节点并在右侧显示对应说明，形成大纲式浏览。',
      structure: '按钮型 role=treeitem + 分组区域 + 右侧详情卡；单开式目录与详情联动。',
      useWhen: 'PC 帮助中心或 APP 文档目录，阅读比重高于文件操作，需要随节点切换说明。',
      css: `
.doc-tree{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,.9fr);gap:10px;max-width:700px;min-width:0}
.doc-tree-panel{border:1px solid var(--border);border-radius:calc(var(--radius) * .8);padding:8px;background:var(--surface);min-width:0}
.doc-tree [role="tree"]{margin:0;padding:0}
.doc-tree-node{margin:0}
.doc-tree-trigger{
  display:flex;align-items:center;gap:7px;width:100%;min-height:34px;padding:5px 7px;border:0;border-radius:6px;
  background:transparent;color:var(--text);font-size:.78rem;text-align:left;
}
.doc-tree-trigger:hover{background:color-mix(in srgb,var(--accent) 6%,var(--surface))}
.doc-tree-trigger[aria-expanded="true"],.doc-tree-trigger[aria-selected="true"]{color:var(--accent);background:color-mix(in srgb,var(--accent) 7%,var(--surface))}
.doc-tree-trigger .twist{display:grid;place-items:center;width:15px;height:15px;flex:none;color:var(--muted);transition:transform .12s ease}
.doc-tree-trigger[aria-expanded="true"] .twist{transform:rotate(90deg)}
.doc-tree-group{padding-left:20px;margin-left:8px;border-left:1px dashed var(--border);display:grid;gap:1px}
.doc-tree-group[hidden]{display:none}
.doc-tree-detail{
  border:1px solid var(--border);border-radius:calc(var(--radius) * .8);padding:13px;
  background:color-mix(in srgb,var(--accent) 5%,var(--surface));display:grid;gap:5px;align-content:start;min-width:0;
}
.doc-tree-detail .kicker{margin:0}
.doc-tree-detail h2{margin:0;font-size:.9rem}
.doc-tree-detail p{margin:0;font-size:.74rem;color:var(--muted);line-height:1.5}
.doc-tree-detail ul{margin:3px 0 0;padding-left:17px;font-size:.72rem;color:var(--muted);display:grid;gap:2px}
@media (max-width: 560px){.doc-tree{grid-template-columns:1fr}}
`,
      html: () => `<div class="doc-tree" data-tree-doc>
  <div class="doc-tree-panel">
    <div role="tree" aria-label="示例文档目录">
      <div class="doc-tree-node" role="none">
        <button type="button" role="treeitem" aria-level="1" aria-expanded="true" aria-controls="doc-group-1" class="doc-tree-trigger" data-doc-trigger data-doc-title="结构说明" data-doc-body="先说明组件由哪些区域组成，再解释每个区域的职责。" data-doc-points="标题与摘要|字段与状态|动作与反馈"><span class="twist" aria-hidden="true">${icon('chevronRight', 'icon icon--sm')}</span>结构说明</button>
        <div class="doc-tree-group" id="doc-group-1" role="group">
          <button type="button" role="treeitem" aria-level="2" class="doc-tree-trigger" data-doc-trigger data-doc-title="布局" data-doc-body="布局决定信息以什么顺序进入视线，窄屏与 PC 可以共享结构但调整列数。" data-doc-points="主信息|次要信息|动作区"><span class="twist" aria-hidden="true"></span>布局</button>
          <button type="button" role="treeitem" aria-level="2" class="doc-tree-trigger" data-doc-trigger data-doc-title="状态" data-doc-body="状态变化必须由真实操作或可验证的本地状态驱动，而不是装饰动画。" data-doc-points="当前值|空状态|错误态"><span class="twist" aria-hidden="true"></span>状态</button>
        </div>
      </div>
      <div class="doc-tree-node" role="none">
        <button type="button" role="treeitem" aria-level="1" aria-expanded="false" aria-controls="doc-group-2" class="doc-tree-trigger" data-doc-trigger data-doc-title="交互说明" data-doc-body="交互说明聚焦键盘、触控与反馈，不把视觉差异当成交互差异。" data-doc-points="键盘顺序|触控尺寸|反馈位置"><span class="twist" aria-hidden="true">${icon('chevronRight', 'icon icon--sm')}</span>交互说明</button>
        <div class="doc-tree-group" id="doc-group-2" role="group" hidden>
          <button type="button" role="treeitem" aria-level="2" class="doc-tree-trigger" data-doc-trigger data-doc-title="键盘" data-doc-body="所有自定义控件都保留明确焦点与可预期的方向键行为。" data-doc-points="焦点环|方向键|Esc 关闭"><span class="twist" aria-hidden="true"></span>键盘</button>
          <button type="button" role="treeitem" aria-level="2" class="doc-tree-trigger" data-doc-trigger data-doc-title="触控" data-doc-body="APP 平台的最小触控高度提升，按钮与开关不压缩到难以命中。" data-doc-points="44px 以上|可换行|不依赖悬停"><span class="twist" aria-hidden="true"></span>触控</button>
        </div>
      </div>
    </div>
  </div>
  <aside class="doc-tree-detail" data-doc-detail aria-live="polite">
    <span class="kicker">目录详情</span>
    <h2 data-doc-detail-title>结构说明</h2>
    <p data-doc-detail-body>先说明组件由哪些区域组成，再解释每个区域的职责。</p>
    <ul data-doc-detail-points><li>标题与摘要</li><li>字段与状态</li><li>动作与反馈</li></ul>
  </aside>
</div>`,
      js: `
const triggers = $$('[data-doc-trigger]');
const detailTitle = $('[data-doc-detail-title]');
const detailBody = $('[data-doc-detail-body]');
const detailPoints = $('[data-doc-detail-points]');
const select = (trigger) => {
  triggers.forEach((entry) => entry.removeAttribute('aria-selected'));
  trigger.setAttribute('aria-selected', 'true');
  detailTitle.textContent = trigger.getAttribute('data-doc-title');
  detailBody.textContent = trigger.getAttribute('data-doc-body');
  detailPoints.textContent = '';
  (trigger.getAttribute('data-doc-points') || '').split('|').forEach((point) => {
    const item = document.createElement('li');
    item.textContent = point;
    detailPoints.append(item);
  });
  announce('已打开' + trigger.getAttribute('data-doc-title') + '说明。');
};
triggers.forEach((trigger) => {
  trigger.addEventListener('click', () => {
    const group = document.getElementById(trigger.getAttribute('aria-controls'));
    if (group) {
      const open = trigger.getAttribute('aria-expanded') !== 'true';
      trigger.setAttribute('aria-expanded', String(open));
      group.hidden = !open;
    }
    select(trigger);
  });
});
select(triggers[0]);
`,
    },
  ],
});

/* __COMPONENT_GROUPS__ */

const recipeList: ComponentRecipe[] = [];
for (const component of Object.values(COMPONENTS)) {
  for (const variant of component.variants) {
    recipeList.push(
      Object.freeze({
        componentId: component.id,
        id: variant.id,
        name: variant.name,
        description: variant.description,
        structure: variant.structure,
        useWhen: variant.useWhen,
        platforms: Object.freeze(['pc', 'app']) as unknown as RecipePlatform[],
      }),
    );
  }
}

export const componentRecipes: readonly ComponentRecipe[] = Object.freeze(recipeList);
