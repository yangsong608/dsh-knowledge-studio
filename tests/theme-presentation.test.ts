import {test} from 'node:test'
import assert from 'node:assert/strict'
import {designThemes} from '../src/host/ui-theme-catalog.ts'

test('theme presentation distinguishes typography, border, material and shadow beyond color tokens',async()=>{
 const {themePresentation,applyThemePresentation}=await import('../src/host/theme-presentation.ts')
 const theme=(id:string)=>designThemes.find(t=>t.id===id)!
 const ink=themePresentation(theme('pc-ink-atelier')),swiss=themePresentation(theme('pc-swiss-ruler')),glass=themePresentation(theme('pc-fluent-acrylic')),poster=themePresentation(theme('pc-brutal-poster'))
 assert.notEqual(ink.headingFont,swiss.headingFont);assert.equal(swiss.radius,0);assert.equal(swiss.borderWidth,2)
 assert.equal(ink.shadow,'none');assert.equal(glass.material,'glass');assert.notEqual(poster.shadow,glass.shadow);assert.equal(poster.borderWidth,4)
 const html=applyThemePresentation('<html><head></head><body><article>卡片</article></body></html>',theme('pc-ink-atelier'))
 assert.match(html,/data-theme-presentation="pc-ink-atelier"/);assert.match(html,/Songti SC/);assert.doesNotMatch(html,/@import|https:/)
})

test('the same card renders different type, borders and material through the actual library route',async t=>{
 const {mkdtempSync,rmSync,mkdirSync}=await import('node:fs'),{tmpdir}=await import('node:os'),{join}=await import('node:path'),{createServer}=await import('node:http'),{chromium}=await import('playwright')
 const {Application}=await import('../src/host/application.ts'),{managementRoute}=await import('../src/host/routes.ts'),{capabilities}=await import('../src/host/capabilities.ts')
 const root=mkdtempSync(join(tmpdir(),'theme-presentation-')),app=new Application(root,{autoRebuild:false}),route=managementRoute(capabilities(),app),server=createServer((req,res)=>void route.handler(req,res));await new Promise<void>(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({headless:true,executablePath:app.flow.checker.executablePath})
 t.after(async()=>{await browser.close();server.closeAllConnections();await new Promise<void>(r=>server.close(()=>r()));app.close();rmSync(root,{recursive:true,force:true})})
 const page=await browser.newPage({viewport:{width:600,height:620}}),states:any[]=[]
 for(const id of ['pc-ink-atelier','pc-swiss-ruler','pc-fluent-acrylic','pc-brutal-poster']){
  await page.goto('http://127.0.0.1:'+(server.address() as any).port+'/kb-app/library-preview?componentId=card&recipeId=plain&platform=pc&embed=1&themeId='+id)
  await page.locator('.card-plain').waitFor();states.push(await page.locator('.card-plain').evaluate(el=>({font:getComputedStyle(el.querySelector('h2')!).fontFamily,border:getComputedStyle(el).borderTopWidth,shadow:getComputedStyle(el).boxShadow,filter:getComputedStyle(el).backdropFilter})))
  if(process.env.STUDIO_LIBRARY_EVIDENCE){mkdirSync(process.env.STUDIO_LIBRARY_EVIDENCE,{recursive:true});await page.screenshot({path:join(process.env.STUDIO_LIBRARY_EVIDENCE,'batch2-theme-'+id+'.png')})}
 }
 assert.notEqual(states[0].font,states[1].font);assert.equal(states[1].border,'2px');assert.equal(states[0].shadow,'none');assert.equal(states[2].filter,'blur(16px)');assert.equal(states[3].border,'4px');assert.notEqual(states[2].shadow,states[3].shadow)
})
