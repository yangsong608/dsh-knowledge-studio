// Local-only HTTP + Playwright harness shared by tests and screenshot capture.
// No external network access is needed or allowed by the served documents.
import http from 'node:http';
import path from 'node:path';
import { mkdir, stat } from 'node:fs/promises';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {Application} from '../../src/host/application.ts';
import {managementRoute} from '../../src/host/routes.ts';
import {capabilities} from '../../src/host/capabilities.ts';

export const PLAYWRIGHT_ENTRY =
  'playwright';

export const KEY_SCREENS = [
  { component: 'progress', recipe: 'linear' },
  { component: 'progress', recipe: 'ring' },
  { component: 'progress', recipe: 'runner' },
  { component: 'card', recipe: 'plain' },
  { component: 'card', recipe: 'illustrated' },
  { component: 'card', recipe: 'ticket' },
  { component: 'tree', recipe: 'primary' },
];

const VIEWPORTS = [
  { width: 320, platform: 'app' },
  { width: 390, platform: 'app' },
  { width: 1440, platform: 'pc' },
];

function escapeAttr(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

function frameDocument(src) {
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>sandbox-iframe</title>
<style>html,body{height:100%;margin:0;background:#f3f1eb}iframe{display:block;width:100%;height:100%;border:0}</style>
</head>
<body>
<iframe title="组件隔离预览" sandbox="allow-scripts allow-forms" src="${escapeAttr(src)}"></iframe>
</body>
</html>`;
}

export async function startServer(renderComponentRecipe) {
  const root=mkdtempSync(path.join(tmpdir(),'recipe-route-')),app=new Application(root,{autoRebuild:false,agent:{run:async()=>{throw Error('no model expected')}}}),route=managementRoute(capabilities(),app);
  const server = http.createServer((req, res) => {
    const url = new URL(req.url || '/', 'http://127.0.0.1');
    const html = (status, body) => {
      res.statusCode = status;
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.end(body);
    };

    try {
      if (url.pathname === '/health') {
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(JSON.stringify({ ok: true }));
        return;
      }

      if (url.pathname === '/recipe') {
        const component = url.searchParams.get('component') || '';
        const recipe = url.searchParams.get('recipe') || '';
        const platform = url.searchParams.get('platform') || '';
        const tokensParam = url.searchParams.get('tokens');
        const tokens = tokensParam ? JSON.parse(tokensParam) : undefined;
        req.url='/kb-app/library-preview?'+new URLSearchParams({componentId:component,recipeId:recipe,platform});
        void route.handler(req,res);
        return;
      }

      if (url.pathname === '/frame') {
        const component = url.searchParams.get('component') || '';
        const recipe = url.searchParams.get('recipe') || '';
        const platform = url.searchParams.get('platform') || '';
        const query = new URLSearchParams({ component, recipe, platform }).toString();
        html(200, frameDocument(`/recipe?${query}`));
        return;
      }

      if (url.pathname === '/') {
        html(
          200,
          `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Recipe harness</title>
          <style>body{font:15px/1.5 system-ui,sans-serif;margin:24px;background:#f3f1eb;color:#20221f}a{color:#1f6a52}</style></head>
          <body><h1>Recipe harness</h1><p>本地隔离预览服务。请通过组件、recipe 与 platform 参数访问。</p>
          <p><a href="/recipe?component=progress&amp;recipe=runner&amp;platform=app">progress / runner / app</a></p></body></html>`,
        );
        return;
      }

      html(404, '<!doctype html><meta charset="utf-8"><title>404</title><p>Not found</p>');
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      html(400, `<!doctype html><meta charset="utf-8"><title>Recipe error</title><p>${escapeAttr(message)}</p>`);
    }
  });

  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('HTTP server did not expose a port');
  const base = `http://127.0.0.1:${address.port}`;
  return {
    base,
    close: () =>
      new Promise((resolve, reject) => {
        server.close((error) => {app.close();rmSync(root,{recursive:true,force:true});error ? reject(error) : resolve()});
      }),
  };
}

export async function launchBrowser() {
  const { chromium } = await import(PLAYWRIGHT_ENTRY);
  // The repository does not ship Chromium in the Playwright cache; use the
  // locally installed Chrome channel so no download or install is needed.
  return chromium.launch({ headless: true, channel: 'chrome' });
}

export async function captureScreens(page, base, outDir = process.env.STUDIO_RECIPE_EVIDENCE || path.join(tmpdir(), 'studio-recipe-screens')) {
  await mkdir(outDir, { recursive: true });
  const captured = [];
  for (const viewport of VIEWPORTS) {
    for (const item of KEY_SCREENS) {
      await page.setViewportSize({ width: viewport.width, height: 900 });
      const query = new URLSearchParams({
        component: item.component,
        recipe: item.recipe,
        platform: viewport.platform,
      });
      await page.goto(`${base}/recipe?${query.toString()}`, { waitUntil: 'load' });
      await page.locator('[data-recipe-body]').waitFor({ state: 'visible' });
      const metrics = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth,
        bodyWidth: document.body.scrollWidth,
        recipeBodyWidth: document.querySelector('[data-recipe-body]')?.getBoundingClientRect().width,
      }));
      if (metrics.scrollWidth > metrics.innerWidth + 1 || metrics.bodyWidth > metrics.innerWidth + 1) {
        throw new Error(
          `Horizontal overflow at ${viewport.width}px on ${item.component}/${item.recipe}: ${JSON.stringify(metrics)}`,
        );
      }
      const file = path.join(outDir, `${viewport.width}-${viewport.platform}-${item.component}-${item.recipe}.png`);
      await page.screenshot({ path: file, fullPage: true });
      const info = await stat(file);
      if (info.size < 5000) throw new Error(`Screenshot too small: ${file} (${info.size} bytes)`);
      captured.push({ file, width: viewport.width, platform: viewport.platform, bytes: info.size, ...item });
    }
  }
  return captured;
}
