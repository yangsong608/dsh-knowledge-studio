import {runAcceptanceCase} from './acceptance.ts'
import { existsSync, mkdirSync, readFileSync, realpathSync } from 'node:fs'
import {createHash} from 'node:crypto'
import { join } from 'node:path'
import { chromium, type Page } from 'playwright'
import { fail } from '../shared/errors.ts'
import { Preview } from './preview.ts'
/** Retry only Chrome's transient screenshot protocol error, never measurements or model work. */
export async function captureEvidence(page:Pick<Page,'screenshot'|'waitForTimeout'>,options:Parameters<Page['screenshot']>[0]):Promise<Buffer>{
  let attempt=0
  while(true){
    try{return await page.screenshot({...options,animations:'disabled'})}
    catch(error){if(attempt++>=2||!String((error as Error).message).includes('Protocol error (Page.captureScreenshot): Unable to capture screenshot'))throw error;await page.waitForTimeout(100*attempt)}
  }
}
/** Only retry the observed macOS temporary code-sign clone loader failure. */
export async function launchPreviewBrowser(executablePath?:string,launch:typeof chromium.launch=options=>chromium.launch(options)){
  for(let attempt=0;;attempt++){
    try{return await launch({headless:true,executablePath})}
    catch(error){const message=String((error as Error).message);if(attempt>=2||!message.includes('dyld')||!message.includes('code_sign_clone')||!message.includes('Library not loaded'))throw error;await new Promise(r=>setTimeout(r,200*(attempt+1)))}
  }
}
export class BrowserChecker {
  readonly executablePath?: string
  constructor(executablePath?: string) { this.executablePath = executablePath ?? process.env.STUDIO_CHROME_PATH ?? (existsSync('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome') ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' : undefined) }
  async check(files: Record<string, { content: Buffer | string; type: string }>, entry: string, criteria: any[], viewports: any[], evidenceDir?: string): Promise<any> {
    if (!criteria.length || !viewports.length) fail('INVALID_CHECK_PLAN')
    const preview = new Preview()
    let browser: Awaited<ReturnType<typeof chromium.launch>> | undefined
    const items: any[] = []
    try {
      const url = await preview.start(files, entry)
      try { browser = await launchPreviewBrowser(this.executablePath) } catch { return { items: criteria.map(c => ({ ...c, status: 'unknown', reason: 'browser_unavailable' })), stage: 'unavailable' } }
      const context = await browser.newContext({ serviceWorkers: 'block', acceptDownloads: false, javaScriptEnabled: true, deviceScaleFactor: 1 })
      const allowed = new URL(url).origin
      await context.route('**/*', route => new URL(route.request().url()).origin === allowed ? route.continue() : route.abort())
      for (const viewport of viewports) {
        const page = await context.newPage(); page.setDefaultTimeout(1500); await page.setViewportSize(viewport)
        const errors: string[] = []; page.on('pageerror', () => errors.push('page_error')); page.on('console', m => { if (m.type() === 'error') errors.push('console_error') })
        await page.goto(url, { waitUntil: 'load', timeout: 15000 })
        for (const criterion of criteria) {
          let status = 'unknown', actual: any, reason: string | undefined
          try {
            if(criterion.kind==='acceptance_case'){
              await page.goto(url,{waitUntil:'load',timeout:15000})
              actual=await runAcceptanceCase(page,criterion.case);status=actual.passed?'pass':'fail'
              if(evidenceDir){mkdirSync(evidenceDir,{recursive:true,mode:0o700});await captureEvidence(page,{path:join(evidenceDir,viewport.width+'-'+criterion.id+'-acceptance.png'),fullPage:true})}
              await page.goto(url,{waitUntil:'load',timeout:15000})
            } else if(criterion.kind==='acceptance_unavailable'){reason=criterion.reason??'confirmed_acceptance_contract_required'}
            else if (criterion.kind === 'no_overflow') { actual = await page.evaluate(() => ({ width: innerWidth, scrollWidth: document.documentElement.scrollWidth })); status = actual.scrollWidth <= actual.width ? 'pass' : 'fail' }
            else if (criterion.kind === 'visible') { const matches=page.locator(criterion.selector); actual=false; for(let i=0;i<await matches.count();i++){if(await matches.nth(i).isVisible()){actual=true;break}} status = actual ? 'pass' : 'fail' }
            else if (criterion.kind === 'count') { actual = await page.locator(criterion.selector).count(); status = actual >= criterion.min ? 'pass' : 'fail' }
            else if (criterion.kind === 'text') { actual = await page.locator(criterion.selector).textContent({ timeout: 1000 }); status = actual?.includes(criterion.value) ? 'pass' : 'fail' }
            else if (criterion.kind === 'css') { actual = await page.locator(criterion.selector).evaluate((e, prop) => getComputedStyle(e).getPropertyValue(prop), criterion.property); status = actual === criterion.value ? 'pass' : 'fail' }
            else if (criterion.kind === 'interaction') {
              const initiallyVisible = criterion.requireChange ? await page.locator(criterion.target).isVisible() : false
              if (criterion.action === 'fill') await page.locator(criterion.selector).fill(criterion.value, { timeout: 1000 })
              else if (criterion.action === 'click') await page.locator(criterion.selector).click({ timeout: 1000 })
              else throw new Error('unsupported interaction')
              await page.locator(criterion.target).waitFor({state:'visible',timeout:1000}).catch(()=>{})
              const visible = await page.locator(criterion.target).isVisible()
              actual = criterion.requireChange ? {initiallyVisible,visible} : visible
              status = visible && (!criterion.requireChange || !initiallyVisible) ? 'pass' : 'fail'
              if (evidenceDir) { mkdirSync(evidenceDir,{recursive:true,mode:0o700}); await captureEvidence(page,{path:join(evidenceDir,viewport.width+'-'+criterion.id+'-interaction.png'),fullPage:true}) }
              await page.goto(url, { waitUntil: 'load', timeout: 15000 })
            } else if (criterion.kind === 'navigation_reachable') {
              const toggle = page.locator('#drawer-toggle'); if (await toggle.isVisible()) await toggle.click()
              const links = page.locator('nav a'); actual = { count: await links.count(), reached: 0 }
              for (let index = 0; index < actual.count; index++) { const link = links.nth(index); await link.click({ timeout: 1000 }); if (await link.getAttribute('aria-current') === 'page') actual.reached++ }
              status = actual.count >= criterion.min && actual.reached === actual.count ? 'pass' : 'fail'
              await page.goto(url, { waitUntil: 'load' })
            } else if (criterion.kind === 'filter_cycle') {
              const capture = async (state: string) => { if (evidenceDir) { mkdirSync(evidenceDir, { recursive: true, mode: 0o700 }); await captureEvidence(page,{ path: join(evidenceDir, viewport.width + '-' + criterion.id + '-' + state + '.png'), fullPage: true }) } }
              const rows = page.locator('tbody tr:visible'), before = await rows.count()
              await page.locator('#filter').fill('不存在的数据'); const empty = await page.locator('#empty').isVisible(); await capture('filtered-empty')
              await page.locator('#clear').click(); const restored = await rows.count(); await capture('reset')
              actual = { before, empty, restored }; status = before > 0 && empty && restored === before ? 'pass' : 'fail'
            } else if (criterion.kind === 'console_clean') { actual = errors.length; status = errors.length ? 'fail' : 'pass' }
            else if (criterion.kind === 'a11y_basics') {
              actual = await page.evaluate(() => {
                const unnamed = [...document.querySelectorAll<HTMLInputElement|HTMLSelectElement|HTMLTextAreaElement>('input:not([type="hidden"]),select,textarea')].filter(e => {
                  if (e.getAttribute('aria-label')?.trim()) return false
                  const references = e.getAttribute('aria-labelledby')?.trim().split(/\s+/) ?? []
                  if (references.length && references.every(id => document.getElementById(id)?.textContent?.trim())) return false
                  if ([...e.labels ?? []].some(label => label.textContent?.trim())) return false
                  if (e instanceof HTMLInputElement && ['button','submit','reset'].includes(e.type) && e.value.trim()) return false
                  return true
                })
                return unnamed.length + document.querySelectorAll('table:not(:has(th))').length
              })
              status = actual === 0 ? 'pass' : 'fail'
            } else reason = 'checker_not_available'
          } catch { status = 'unknown'; reason = 'measurement_failed' }
          items.push({ ...criterion, viewport, state: criterion.kind === 'interaction' ? 'interaction' : criterion.kind === 'filter_cycle' ? 'default → filtered-empty → reset' : 'default', status, actual: actual ?? null, expected: criterion.value ?? criterion.min ?? true, ...(reason ? { reason } : {}), evidencePaths: criterion.kind === 'acceptance_case' && evidenceDir && actual ? [join(evidenceDir,viewport.width+'-'+criterion.id+'-acceptance.png')] : criterion.kind === 'interaction' && evidenceDir ? [join(evidenceDir,viewport.width+'-'+criterion.id+'-interaction.png')] : criterion.kind === 'filter_cycle' && evidenceDir ? ['filtered-empty','reset'].map(state => join(evidenceDir, viewport.width + '-' + criterion.id + '-' + state + '.png')) : [] })
        }
        if (evidenceDir) {
          mkdirSync(evidenceDir, { recursive: true, mode: 0o700 }); const path = join(evidenceDir, viewport.width + 'x' + viewport.height + '.png')
          await captureEvidence(page,{ path, fullPage: true }); for (const item of items.filter(i => i.viewport === viewport)) item.evidencePaths.push(path)
        }
        await page.close()
      }
      for(const item of items)item.evidenceFiles=(item.evidencePaths??[]).map((path:string)=>({path:realpathSync(path),hash:createHash('sha256').update(readFileSync(path)).digest('hex')}))
      return { items, stage: 'completed', checkerVersion: 'dsh-browser-3' }
    } finally { await browser?.close(); preview.close() }
  }
}
