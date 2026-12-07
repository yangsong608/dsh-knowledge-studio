import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
import {join} from 'node:path'
import {createServer} from 'node:http'
import {chromium} from 'playwright'
import {setup,html} from './fixtures/scenario.ts'
import {toRef} from '../src/host/workflow.ts'
import {managementRoute} from '../src/host/routes.ts'
import {capabilities} from '../src/host/capabilities.ts'

test('workbench evidence separates current behavior, images and human records, and historical output stays read-only',async t=>{
 const {app,p,brief,req}=setup(t,[html()],1);app.activateProject(p.id)
 const set=await app.visual.design(brief,p.id),before=app.flow.assets.read('variants',toRef(set),p.id)
 let state=await app.studio('studio.state',{},p.id);assert.equal(state.latestSet.evidence.behavior,'passed');assert.equal(state.latestSet.evidence.stateImages,'complete');assert.equal(state.latestSet.evidence.humanAcceptance,'unrecorded');assert.equal(state.latestSet.evidence.applicability,'current')
 assert.deepEqual(app.flow.assets.read('variants',toRef(set),p.id),before,'status projection must not alter authority files')
 const route=managementRoute(capabilities(),app),server=createServer((req,res)=>void route.handler(req,res));await new Promise<void>(r=>server.listen(0,'127.0.0.1',r));t.after(()=>{server.closeAllConnections();server.close()})
 const browser=await chromium.launch({headless:true,executablePath:app.flow.checker.executablePath});t.after(()=>browser.close())
 const page=await browser.newPage({viewport:{width:1440,height:1000}}),errors:string[]=[];page.on('pageerror',e=>errors.push(e.message))
 const out=process.env.STUDIO_EVIDENCE_SCREENSHOTS;if(out)mkdirSync(out,{recursive:true})
 await page.goto('http://127.0.0.1:'+(server.address() as any).port+'/kb-app');await page.locator('[data-view=design]').click();await page.locator('[data-design-step=output]').click()
 await page.locator('#design-inspection>summary').click();
 const panel=page.locator('#design-gallery .output-evidence');await panel.waitFor();assert.match(await panel.innerText(),/行为：已确认行为测试通过/);assert.match(await panel.innerText(),/状态图：必要状态图齐全/);assert.match(await panel.innerText(),/真人验收：未记录/)
 const geometry=await page.evaluate(()=>{const panel=document.querySelector('#design-gallery .output-evidence')!.getBoundingClientRect(),gallery=document.querySelector('#design-gallery')!.getBoundingClientRect(),card=document.querySelector('#design-gallery .design-card')!.getBoundingClientRect();return{panel:panel.width,gallery:gallery.width,below:card.top>=panel.bottom}});assert.ok(geometry.panel>=geometry.gallery-2);assert.equal(geometry.below,true)
 if(out)await panel.screenshot({path:join(out,'01-current-evidence.png')})
 app.flow.assets.save('requirements',{...req,summary:'已纠正需求摘要，旧成果应为历史'},req.revision,undefined,p.id)
 state=await app.studio('studio.state',{},p.id);assert.equal(state.latestSet.evidence.applicability,'historical')
 const detail=await app.revisions.call('studio.revisions.output',{source:{kind:'variants',ref:toRef(set)}},p.id);assert.equal(detail.evidence.applicability,'historical');assert.equal(detail.readOnly,true)
 await page.reload();await page.locator('[data-view=design]').click();await page.locator('[data-design-step=output]').click();await page.locator('#design-inspection>summary').click();assert.match(await panel.innerText(),/适用性：历史版本/)
 if(out)await panel.screenshot({path:join(out,'02-historical-evidence.png')})
 assert.equal(await page.locator('#revision-tools').getAttribute('open'),null,'viewing a version must not require opening the edit workspace')
 await page.getByRole('button',{name:'放大与查看详情',exact:true}).click();const dialog=page.locator('#revision-output-dialog');await dialog.waitFor({state:'visible'});assert.match(await dialog.innerText(),/只读查看/);assert.match(await dialog.innerText(),/真人验收：未记录/)
 if(out)await dialog.screenshot({path:join(out,'03-readonly-version.png')})
 await page.locator('#revision-output-close').click();await page.setViewportSize({width:700,height:1000});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false)
 if(out)await panel.screenshot({path:join(out,'04-evidence-narrow.png')})
 assert.deepEqual(errors,[]);assert.deepEqual(app.flow.assets.read('variants',toRef(set),p.id),before)
})
