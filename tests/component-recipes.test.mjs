import test from 'node:test';
import assert from 'node:assert/strict';
import { stat } from 'node:fs/promises';
import path from 'node:path';
import { captureScreens, launchBrowser, startServer } from './helpers/recipe-harness.mjs';

const COMPONENTS = [
  'button', 'input', 'choice', 'navigation', 'card', 'table', 'dialog', 'feedback',
  'interview', 'checkbox', 'radio', 'switch', 'select', 'combobox', 'textarea', 'slider',
  'date-picker', 'upload', 'tabs', 'breadcrumb', 'pagination', 'menu', 'tooltip',
  'popover', 'accordion', 'drawer', 'badge', 'avatar', 'progress', 'skeleton',
  'empty-state', 'tree',
];

const SPECIAL_VARIANTS = {
  progress: ['linear', 'ring', 'runner'],
  card: ['plain', 'illustrated', 'ticket'],
};
const DEFAULT_VARIANTS = ['primary', 'secondary', 'expressive'];
const variantsFor = (componentId) => SPECIAL_VARIANTS[componentId] || DEFAULT_VARIANTS;
const ALL_RECIPES = COMPONENTS.flatMap((componentId) =>
  variantsFor(componentId).map((recipeId) => ({ componentId, recipeId })),
);

let modulePromise;
function loadModule() {
  if (!modulePromise) modulePromise = import('../src/host/component-recipes.ts');
  return modulePromise;
}

function findRecipe(mod, componentId, recipeId) {
  return mod.componentRecipes.find(
    (recipe) => recipe.componentId === componentId && recipe.id === recipeId,
  );
}

function assertNoInjectedCode(html, label) {
  assert.ok(html.startsWith('<!doctype html>'), `${label}: missing doctype`);
  assert.match(html, /<html lang="zh-CN">/, `${label}: missing language`);
  assert.match(html, /data-recipe-body/, `${label}: missing data-recipe-body`);
  const forbidden = [
    /\bfetch\s*\(/,
    /\bXMLHttpRequest\b/,
    /\blocalStorage\b/,
    /\bsessionStorage\b/,
    /window\.(top|parent)\b/,
    /\btarget\s*=\s*["']_blank["']/i,
    /\bsrc\s*=\s*["']https?:/i,
    /\bhref\s*=\s*["']https?:/i,
    /url\(\s*["']?https?:/i,
    /@import\b/i,
  ];
  for (const pattern of forbidden) {
    assert.doesNotMatch(html, pattern, `${label}: forbidden pattern ${pattern}`);
  }
}

test('module exists and exports the fixed API', async () => {
  const mod = await loadModule();
  assert.equal(typeof mod.renderComponentRecipe, 'function');
  assert.ok(Array.isArray(mod.componentRecipes), 'componentRecipes must be an array');
  assert.equal(typeof mod.componentRecipes[0]?.componentId, 'string');
  assert.ok(Object.isFrozen(mod.componentRecipes), 'componentRecipes should be readonly at runtime');
});

test('all 32 components have exactly three distinct recipes with fixed ids', async () => {
  const { componentRecipes } = await loadModule();
  assert.equal(componentRecipes.length, 96, 'expected 32 × 3 recipe descriptors');
  assert.deepEqual([...new Set(componentRecipes.map((recipe) => recipe.componentId))].sort(), [...COMPONENTS].sort());
  for (const componentId of COMPONENTS) {
    const entries = componentRecipes.filter((recipe) => recipe.componentId === componentId);
    assert.equal(entries.length, 3, `${componentId}: expected 3 recipes`);
    assert.deepEqual(entries.map((entry) => entry.id), variantsFor(componentId), `${componentId}: wrong variant ids`);
    assert.equal(new Set(entries.map((entry) => entry.name)).size, 3, `${componentId}: names must be concrete and distinct`);
    assert.equal(new Set(entries.map((entry) => entry.structure)).size, 3, `${componentId}: structures must differ`);
    for (const entry of entries) {
      assert.equal(entry.platforms.length, 2, `${componentId}/${entry.id}: must support pc and app`);
      assert.deepEqual([...entry.platforms].sort(), ['app', 'pc']);
      for (const key of ['name', 'description', 'structure', 'useWhen']) {
        assert.equal(typeof entry[key], 'string', `${componentId}/${entry.id}: ${key} type`);
        assert.ok(entry[key].trim().length >= 4, `${componentId}/${entry.id}: ${key} too short`);
      }
      assert.doesNotMatch(entry.name, /清晰|柔和|深色|浅色|多彩|简约风格$/, `${componentId}/${entry.id}: vague name`);
    }
  }
});

test('every recipe renders a complete isolated document for pc and app', async () => {
  const mod = await loadModule();
  for (const { componentId, recipeId } of ALL_RECIPES) {
    for (const platform of ['pc', 'app']) {
      const label = `${componentId}/${recipeId}/${platform}`;
      const html = mod.renderComponentRecipe(componentId, recipeId, platform);
      assertNoInjectedCode(html, label);
      assert.match(html, new RegExp(`data-component="${componentId}"`), `${label}: data-component`);
      assert.match(html, new RegExp(`data-recipe="${recipeId}"`), `${label}: data-recipe`);
      assert.match(html, new RegExp(`data-platform="${platform}"`), `${label}: data-platform`);
      assert.match(html, /<style>[\s\S]*<\/style>/, `${label}: inline styles`);
      assert.match(html, /<script>[\s\S]*<\/script>/, `${label}: inline scripts`);
      assert.match(html, /示例说明/, `${label}: notes should be present at the end`);
      assert.ok(html.indexOf('data-recipe-body') < html.lastIndexOf('示例说明'), `${label}: notes must trail the component`);
      assert.ok(html.length > 3000, `${label}: suspiciously small document`);
    }
  }
});

test('tokens accept safe values and reject every injectable or mistyped value', async () => {
  const mod = await loadModule();
  const custom = mod.renderComponentRecipe('button', 'primary', 'pc', {
    canvas: '#faf7ef',
    surface: '#ffffff',
    text: '#111111',
    muted: '#666666',
    accent: '#0f5132',
    border: '#cccccc',
    radius: 6,
    space: 12,
  });
  assert.match(custom, /--canvas:\s*#faf7ef/i);
  assert.match(custom, /--accent:\s*#0f5132/i);
  assert.match(custom, /--radius:\s*6px/);
  assert.match(custom, /--space:\s*12px/);

  const badTokens = [
    { accent: '#fff;}</style><script>alert(1)</script>' },
    { text: 'red' },
    { accent: 'url(https://example.invalid/x)' },
    { accent: '#fff/*' },
    { canvas: 'expression(alert(1))' },
    { radius: '12' },
    { radius: -1 },
    { radius: 1000 },
    { radius: Number.NaN },
    { space: Number.POSITIVE_INFINITY },
    { space: 1000 },
    { unknownKey: '#fff' },
    { border: '#12345' },
  ];
  for (const tokens of badTokens) {
    assert.throws(
      () => mod.renderComponentRecipe('button', 'primary', 'pc', tokens),
      /token|颜色|数值|未知|invalid/i,
      `should reject ${JSON.stringify(tokens)}`,
    );
  }
  assert.throws(() => mod.renderComponentRecipe('button', 'primary', 'pc', null), /token/i);
});

test('unknown component, variant and platform throw instead of falling back', async () => {
  const mod = await loadModule();
  assert.throws(() => mod.renderComponentRecipe('not-a-component', 'primary', 'pc'), /unknown|未知/i);
  assert.throws(() => mod.renderComponentRecipe('button', 'not-a-variant', 'pc'), /unknown|未知/i);
  assert.throws(() => mod.renderComponentRecipe('button', 'primary', 'tablet'), /platform|平台/i);
  assert.throws(() => mod.renderComponentRecipe('card', 'primary', 'pc'), /unknown|未知/i);
});

test('progress recipes expose real linear, SVG ring and moving runner structures', async () => {
  const mod = await loadModule();
  const linear = mod.renderComponentRecipe('progress', 'linear', 'pc');
  const ring = mod.renderComponentRecipe('progress', 'ring', 'pc');
  const runner = mod.renderComponentRecipe('progress', 'runner', 'pc');

  for (const [id, html] of [['linear', linear], ['ring', ring], ['runner', runner]]) {
    assert.match(html, /role="progressbar"/, `${id}: aria progressbar`);
    assert.match(html, /aria-valuemin="0"/, `${id}: aria-valuemin`);
    assert.match(html, /aria-valuemax="100"/, `${id}: aria-valuemax`);
    assert.match(html, /aria-valuenow="42"/, `${id}: initial aria-valuenow`);
    assert.match(html, /data-progress-range/, `${id}: real drag control`);
    assert.match(html, /data-mini-value="linear"/, `${id}: shared-value linear view`);
    assert.match(html, /data-mini-value="ring"/, `${id}: shared-value ring view`);
    assert.match(html, /data-mini-value="runner"/, `${id}: shared-value runner view`);
    assert.match(html, /prefers-reduced-motion:\s*reduce/, `${id}: reduced motion policy`);
  }

  assert.match(linear, /class="progress-linear-track"/);
  assert.match(linear, /data-linear-fill/);
  assert.match(ring, /<circle[^>]+data-ring-value/);
  assert.match(ring, /stroke-dasharray=/);
  assert.match(runner, /data-runner-icon/);
  assert.match(runner, /<svg[^>]+data-runner-icon[\s\S]*?<path\s+d="M/);
  assert.match(runner, /data-runner-leg/);
  assert.match(runner, /@keyframes\s+[\w-]*stride/i);
});

test('card recipes differ structurally and ticket has a genuine notched outline', async () => {
  const mod = await loadModule();
  const plain = mod.renderComponentRecipe('card', 'plain', 'pc');
  const illustrated = mod.renderComponentRecipe('card', 'illustrated', 'pc');
  const ticket = mod.renderComponentRecipe('card', 'ticket', 'pc');

  assert.match(plain, /<article[^>]+data-card-plain/);
  assert.doesNotMatch(plain, /<figure/);
  assert.match(illustrated, /<figure[^>]+data-card-figure/);
  assert.match(illustrated, /<svg[\s\S]*?<\/svg>/, 'illustrated card needs an original inline SVG');
  assert.match(illustrated, /<figcaption/);
  assert.match(ticket, /data-ticket-content/);
  assert.match(ticket, /data-barcode/);
  assert.match(ticket, /<svg[\s\S]*?data-barcode[\s\S]*?<path/);
  assert.match(ticket, /mask-image:[^;]*radial-gradient/s, 'ticket must be cut by a real mask');
  assert.match(ticket, /mask-composite:\s*intersect/);
  assert.match(ticket, /-webkit-mask-composite:\s*source-in/);
  assert.match(ticket, /--notch:/);
});

test('browser: real HTTP interactions, safety, responsive overflow and screenshots', { timeout: 300000 }, async (t) => {
  const mod = await loadModule();
  let server;
  let browser;
  try {
    server = await startServer(mod.renderComponentRecipe);
    browser = await launchBrowser();
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    const pageErrors = [];
    page.on('pageerror', (error) => pageErrors.push(String(error)));

    const open = async (component, recipe, platform, width) => {
      await page.setViewportSize({ width, height: 900 });
      const query = new URLSearchParams({ component, recipe, platform });
      await page.goto(`${server.base}/recipe?${query.toString()}`, { waitUntil: 'load' });
      await page.locator('[data-recipe-body]').waitFor({ state: 'visible' });
    };

    await t.test('sandboxed iframe (allow-scripts allow-forms) runs real interactions', async () => {
      await page.setViewportSize({ width: 390, height: 844 });
      const query = new URLSearchParams({ component: 'progress', recipe: 'runner', platform: 'app' });
      await page.goto(`${server.base}/frame?${query.toString()}`, { waitUntil: 'load' });
      const frame = page.frameLocator('iframe');
      await frame.locator('[data-recipe-body]').waitFor({ state: 'visible' });
      const range = frame.locator('[data-progress-range]');
      await range.evaluate((element) => {
        element.value = '67';
        element.dispatchEvent(new Event('input', { bubbles: true }));
      });
      assert.equal(await frame.locator('[data-hero-progress]').getAttribute('aria-valuenow'), '67');
      assert.equal((await frame.locator('[data-mini-value="ring"]').textContent()).trim(), '67');
    });

    await t.test('progress drag/keyboard keeps linear, ring and runner on the same value', async () => {
      await open('progress', 'runner', 'pc', 1440);
      const range = page.locator('[data-progress-range]');
      const hero = page.locator('[data-hero-progress]');
      assert.equal(await hero.getAttribute('aria-valuenow'), '42');

      await range.evaluate((element) => {
        element.value = '12';
        element.dispatchEvent(new Event('input', { bubbles: true }));
      });
      await page.waitForTimeout(280);
      const lowBox = await page.locator('[data-runner-icon]').boundingBox();
      await range.evaluate((element) => {
        element.value = '88';
        element.dispatchEvent(new Event('input', { bubbles: true }));
      });
      await page.waitForTimeout(280);
      const highBox = await page.locator('[data-runner-icon]').boundingBox();
      assert.ok(lowBox && highBox, 'runner icon must be measurable');
      assert.ok(highBox.x > lowBox.x + 80, `runner must move to the right (${lowBox.x} -> ${highBox.x})`);
      assert.equal(await hero.getAttribute('aria-valuenow'), '88');
      assert.match(await hero.getAttribute('aria-valuetext'), /88/);
      for (const key of ['linear', 'ring', 'runner']) {
        assert.equal((await page.locator(`[data-mini-value="${key}"]`).textContent()).trim(), '88', `${key} mini view syncs`);
      }
      const runnerTrack = await page.locator('[data-runner-track]').boundingBox();
      assert.ok(runnerTrack && runnerTrack.width > runnerTrack.height * 4, 'runner needs a horizontal axis');

      await range.focus();
      await page.keyboard.press('ArrowLeft');
      assert.equal(await hero.getAttribute('aria-valuenow'), '87', 'keyboard lowers progress');

      await page.emulateMedia({ reducedMotion: 'reduce' });
      const legAnimation = await page.locator('[data-runner-leg]').evaluate((element) => {
        const style = getComputedStyle(element);
        return { name: style.animationName, duration: style.animationDuration };
      });
      assert.equal(legAnimation.name, 'none', 'reduced motion stops the runner limb animation');
      await page.emulateMedia({ reducedMotion: 'no-preference' });

      await open('progress', 'ring', 'app', 390);
      const ringBefore = await page.locator('[data-ring-value]').getAttribute('stroke-dasharray');
      await page.locator('[data-progress-range]').evaluate((element) => {
        element.value = '73';
        element.dispatchEvent(new Event('input', { bubbles: true }));
      });
      const ringAfter = await page.locator('[data-ring-value]').getAttribute('stroke-dasharray');
      assert.notEqual(ringAfter, ringBefore, 'SVG circle dash array must update');
      assert.match(ringAfter, /^73/);
      assert.equal(await page.locator('[data-hero-progress]').getAttribute('aria-valuenow'), '73');
      const ringBox = await page.locator('[data-ring-svg]').boundingBox();
      assert.ok(ringBox && Math.abs(ringBox.width - ringBox.height) < 3, 'ring should be circular');

      await open('progress', 'linear', 'pc', 1440);
      await page.locator('[data-progress-range]').evaluate((element) => {
        element.value = '64';
        element.dispatchEvent(new Event('input', { bubbles: true }));
      });
      await page.waitForTimeout(280);
      assert.equal(await page.locator('[data-hero-progress]').getAttribute('aria-valuenow'), '64');
      const fillWidth = await page.locator('[data-linear-fill]').evaluate((element) => element.getBoundingClientRect().width);
      const trackWidth = await page.locator('[data-linear-track]').evaluate((element) => element.getBoundingClientRect().width);
      assert.ok(fillWidth > trackWidth * 0.6 && fillWidth < trackWidth * 0.68, 'linear fill reflects 64%');
      const linearTrack = await page.locator('[data-linear-track]').boundingBox();
      assert.ok(linearTrack && linearTrack.width > linearTrack.height * 4, 'linear progress is a horizontal axis');
    });

    await t.test('button, input, checkbox and tabs respond to mouse and keyboard', async () => {
      await open('button', 'expressive', 'pc', 1440);
      await page.locator('[data-segment]').nth(1).click();
      assert.equal(await page.locator('[data-segment]').nth(1).getAttribute('aria-pressed'), 'true');
      assert.ok((await page.locator('[data-seg-status]').textContent()).trim().length > 0);

      await open('input', 'primary', 'app', 390);
      await page.locator('[data-input-primary]').fill('示例输入值');
      await page.locator('[data-input-form]').evaluate((form) => form.requestSubmit());
      assert.match(await page.locator('[data-input-status]').textContent(), /示例输入值/);

      await open('checkbox', 'primary', 'app', 390);
      const checkbox = page.locator('[data-check-primary] input[type="checkbox"]').first();
      await checkbox.focus();
      await page.keyboard.press('Space');
      assert.equal(await checkbox.isChecked(), true);
      assert.match(await page.locator('[data-check-count]').textContent(), /1/);

      await open('tabs', 'primary', 'pc', 1440);
      const tabs = page.locator('[data-tabs-primary] [role="tab"]');
      await tabs.first().focus();
      await page.keyboard.press('ArrowRight');
      assert.equal(await tabs.nth(1).getAttribute('aria-selected'), 'true');
      assert.equal(await tabs.nth(1).getAttribute('tabindex'), '0');
      await page.locator('[data-tab-panel="2"]').waitFor({ state: 'visible' });
    });

    await t.test('dialog, combobox and tree expose real accessible state', async () => {
      await open('dialog', 'primary', 'pc', 1440);
      await page.locator('[data-dialog-open]').click();
      await page.locator('dialog[data-dialog-primary]').waitFor({ state: 'visible' });
      assert.equal(await page.locator('dialog[data-dialog-primary]').evaluate((dialog) => dialog.open), true);
      await page.keyboard.press('Escape');
      assert.equal(await page.locator('dialog[data-dialog-primary]').evaluate((dialog) => dialog.open), false);
      assert.match(await page.locator('[data-dialog-status]').textContent(), /取消|关闭/);

      await open('combobox', 'primary', 'app', 390);
      const combo = page.locator('[data-combo-input]');
      await combo.fill('示例 B');
      const visibleOptions = page.locator('[data-combo-list] [role="option"]:visible');
      await visibleOptions.first().waitFor({ state: 'visible' });
      assert.equal(await visibleOptions.count(), 1, 'filter should leave exactly one option');
      assert.match(await visibleOptions.first().textContent(), /示例 B/);
      await combo.press('Enter');
      assert.match(await combo.inputValue(), /示例 B/);
      assert.equal(await page.locator('[data-combo-list]').isVisible(), false);

      await open('tree', 'primary', 'pc', 1440);
      const firstItem = page.locator('[data-tree-primary] [role="treeitem"]').first();
      await firstItem.focus();
      await page.keyboard.press('ArrowRight');
      assert.equal(await firstItem.getAttribute('aria-expanded'), 'true');
      await page.keyboard.press('ArrowLeft');
      assert.equal(await firstItem.getAttribute('aria-expanded'), 'false');
    });

    await t.test('ticket notches are real and content stays inside the shape at 320px', async () => {
      await open('card', 'ticket', 'app', 320);
      const result = await page.evaluate(() => {
        const ticket = document.querySelector('.ticket');
        const content = document.querySelector('[data-ticket-content]');
        const style = getComputedStyle(ticket);
        const tr = ticket.getBoundingClientRect();
        const cr = content.getBoundingClientRect();
        return {
          mask: style.maskImage || style.webkitMaskImage || '',
          inside:
            cr.left >= tr.left - 0.5 &&
            cr.right <= tr.right + 0.5 &&
            cr.top >= tr.top - 0.5 &&
            cr.bottom <= tr.bottom + 0.5,
          barcode: Boolean(document.querySelector('[data-barcode] svg, svg[data-barcode]')),
          overflow: document.documentElement.scrollWidth > innerWidth + 1,
        };
      });
      assert.match(result.mask, /radial-gradient/, 'computed mask must contain the notch cutouts');
      assert.equal(result.inside, true, 'ticket content must not be clipped by the notched shape');
      assert.equal(result.barcode, true, 'ticket needs an inline SVG barcode');
      assert.equal(result.overflow, false, 'ticket must not overflow 320px');
    });

    await t.test('open overlays stay inside a 320px app viewport', async () => {
      await open('menu', 'primary', 'app', 320);
      await page.locator('[data-menu-trigger]').click();
      const menu = await page.locator('[data-menu-list]').boundingBox();
      const menuOverflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
      assert.equal(menuOverflow, false, 'open menu must not overflow');
      assert.ok(menu && menu.x >= 0 && menu.x + menu.width <= 320 + 1, 'menu must stay inside 320px');

      await open('combobox', 'secondary', 'app', 320);
      await page.locator('[data-token-input]').fill('示例');
      const tokenList = await page.locator('[data-token-list]').boundingBox();
      const tokenOverflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
      assert.equal(tokenOverflow, false, 'open token list must not overflow');
      assert.ok(tokenList && tokenList.x >= 0 && tokenList.x + tokenList.width <= 320 + 1, 'token list must stay inside 320px');

      await open('drawer', 'primary', 'app', 320);
      await page.locator('[data-drawer-right-open]').click();
      const drawer = page.locator('[data-drawer-right-dialog]');
      assert.equal(await drawer.evaluate((dialog) => dialog.open), true);
      await drawer.evaluate(async el=>{await Promise.all(el.getAnimations().map(a=>a.finished))});
      const drawerBox = await drawer.boundingBox();
      assert.ok(drawerBox && drawerBox.x >= -1 && drawerBox.x + drawerBox.width <= 320 + 1, 'drawer fits inside 320px');
      await page.keyboard.press('Escape');
      assert.equal(await drawer.evaluate((dialog) => dialog.open), false);
    });

    await t.test('all 96 recipes have no horizontal overflow, page errors or unnamed controls', async () => {
      const problems = [];
      const checkPage = async (componentId, recipeId, platform, width) => {
        const beforeErrors = pageErrors.length;
        try {
          await open(componentId, recipeId, platform, width);
        } catch (error) {
          problems.push(`${componentId}/${recipeId}/${platform}@${width}: navigation failed: ${error.message}`);
          return;
        }
        const result = await page.evaluate(() => {
          const html = document.documentElement;
          const body = document.body;
          let maxRight = 0;
          let offender = '';
          for (const element of document.querySelectorAll('[data-recipe-body] *')) {
            const rect = element.getBoundingClientRect();
            const style = getComputedStyle(element);
            if (style.display === 'none' || style.visibility === 'hidden') continue;
            if (rect.width === 0 || rect.height === 0) continue;
            if (rect.right > maxRight) {
              maxRight = rect.right;
              offender = `${element.tagName.toLowerCase()}.${element.className || ''}`;
            }
          }
          const nameFor = (element) => {
            const aria = (element.getAttribute('aria-label') || '').trim();
            if (aria) return aria;
            const labelledby = (element.getAttribute('aria-labelledby') || '').trim();
            if (labelledby) {
              const text = labelledby
                .split(/\s+/)
                .map((id) => document.getElementById(id)?.textContent || '')
                .join(' ')
                .trim();
              if (text) return text;
            }
            if (element.labels && element.labels.length) {
              const text = [...element.labels].map((label) => label.textContent || '').join(' ').trim();
              if (text) return text;
            }
            if (element.tagName === 'INPUT' && ['submit', 'button', 'reset'].includes(element.type)) {
              return (element.value || '').trim();
            }
            const text = (element.innerText || element.textContent || '').trim();
            if (text) return text;
            return (element.getAttribute('title') || '').trim();
          };
          const unnamed = [...document.querySelectorAll(
            'button,input:not([type="hidden"]),select,textarea,[role="switch"],[role="slider"],[role="tab"],[role="treeitem"],[role="combobox"]',
          )]
            .filter((element) => {
              const rect = element.getBoundingClientRect();
              return rect.width > 0 && rect.height > 0 && !nameFor(element);
            })
            .map((element) => `${element.tagName.toLowerCase()}#${element.id}.${element.className}`);
          const recipeBody = document.querySelector('[data-recipe-body]');
          const leakedClosedDialogs = [...document.querySelectorAll('dialog')]
            .filter((dialog) => !dialog.open && getComputedStyle(dialog).display !== 'none')
            .map((dialog) => dialog.className || dialog.tagName.toLowerCase());
          return {
            scrollWidth: html.scrollWidth,
            bodyWidth: body.scrollWidth,
            innerWidth,
            maxRight,
            offender,
            recipeBodyRight: recipeBody ? recipeBody.getBoundingClientRect().right : -1,
            unnamed,
            leakedClosedDialogs,
          };
        });
        if (
          result.scrollWidth > result.innerWidth + 1 ||
          result.bodyWidth > result.innerWidth + 1 ||
          result.maxRight > result.innerWidth + 1 ||
          result.recipeBodyRight > result.innerWidth + 1
        ) {
          problems.push(
            `${componentId}/${recipeId}/${platform}@${width}: overflow ${JSON.stringify({
              scrollWidth: result.scrollWidth,
              bodyWidth: result.bodyWidth,
              maxRight: result.maxRight,
              offender: result.offender,
            })}`,
          );
        }
        if (result.unnamed.length) {
          problems.push(`${componentId}/${recipeId}/${platform}@${width}: unnamed controls ${result.unnamed.join(', ')}`);
        }
        if (result.leakedClosedDialogs.length) {
          problems.push(`${componentId}/${recipeId}/${platform}@${width}: closed dialog is visible ${result.leakedClosedDialogs.join(', ')}`);
        }
        if (pageErrors.length > beforeErrors) {
          problems.push(`${componentId}/${recipeId}/${platform}@${width}: page error ${pageErrors.slice(beforeErrors).join(' | ')}`);
        }
      };

      for (const { componentId, recipeId } of ALL_RECIPES) {
        await checkPage(componentId, recipeId, 'pc', 1440);
      }
      for (const width of [390, 320]) {
        for (const { componentId, recipeId } of ALL_RECIPES) {
          await checkPage(componentId, recipeId, 'app', width);
        }
      }
      assert.deepEqual(problems, [], `responsive/accessibility problems:\n${problems.join('\n')}`);
    });

    await t.test('key screenshots at 320, 390 and 1440 are captured over real HTTP', async () => {
      const captured = await captureScreens(page, server.base);
      assert.equal(captured.length, 21, '7 key recipes × 3 widths');
      for (const item of captured) {
        const info = await stat(item.file);
        assert.ok(info.size > 5000, `${item.file} should be a real screenshot`);
        assert.match(path.basename(item.file), /^(320|390|1440)-(app|pc)-[a-z-]+-(linear|ring|runner|plain|illustrated|ticket|primary)\.png$/);
      }
      console.log(`screenshots: ${captured.length} real HTTP files captured`);
    });
  } finally {
    if (browser) await browser.close();
    if (server) await server.close();
  }
});
