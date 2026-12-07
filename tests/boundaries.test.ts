import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { within, safeId } from '../src/host/paths.ts'
import { aggregate } from '../src/host/verify.ts'

test('path guard rejects sibling prefixes and symlinks escaping the root', t => {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'dsh-kb-path-')))
  t.after(() => rmSync(base, { recursive: true, force: true }))
  const root = join(base, 'kb'); mkdirSync(root); mkdirSync(join(base, 'kb-other'))
  writeFileSync(join(root, 'good.md'), 'safe')
  writeFileSync(join(base, 'kb-other', 'private.md'), 'private')
  symlinkSync(join(base, 'kb-other'), join(root, 'escape'))
  assert.equal(within(root, join(root, 'good.md')), join(root, 'good.md'))
  assert.throws(() => within(root, join(base, 'kb-other', 'private.md')), { code: 'PATH_OUTSIDE_ROOT' })
  assert.throws(() => within(root, join(root, 'escape', 'private.md')), { code: 'PATH_OUTSIDE_ROOT' })
})
test('object ids cannot encode filesystem paths', () => {
  assert.equal(safeId('ui-nav-1'), 'ui-nav-1')
  for (const id of ['../secret', 'x/y', '%2e%2e', '', 'a\\b', '.hidden']) assert.throws(() => safeId(id), { code: 'INVALID_ID' })
})
test('mandatory unknown or unavailable semantic stage never passes verification', () => {
  const pass = { mandatory: true, status: 'pass' as const }
  assert.equal(aggregate([pass], { browser: 'completed', semantic: 'unavailable' }), 'needs_confirmation')
  assert.equal(aggregate([{ mandatory: true, status: 'unknown' }], { browser: 'completed', semantic: 'completed' }), 'needs_confirmation')
  assert.equal(aggregate([{ mandatory: true, status: 'fail' }], { browser: 'completed', semantic: 'unavailable' }), 'failed')
  assert.equal(aggregate([pass, { mandatory: false, status: 'unknown' }], { browser: 'completed', semantic: 'completed' }), 'passed')
  assert.throws(() => aggregate([], { browser: 'completed', semantic: 'completed' }), { code: 'INVALID_CHECK_PLAN' })
  assert.equal(aggregate([pass], {}), 'needs_confirmation')
})

test('browser quality requires every mandatory criterion at each declared viewport',async()=>{
 const {browserQuality}=await import('../src/host/verify.ts')
 const criteria=[{id:'required',mandatory:true},{id:'optional',mandatory:false}],viewports=[{width:1280,height:900},{width:1440,height:960}]
 const items=viewports.map(viewport=>({id:'required',mandatory:true,status:'pass',viewport}))
 assert.equal(browserQuality({stage:'completed',items:[]},criteria,viewports),'needs_confirmation')
 assert.equal(browserQuality({stage:'completed',items:items.slice(0,1)},criteria,viewports),'needs_confirmation')
 assert.equal(browserQuality({stage:'completed',items},criteria,viewports),'passed')
 assert.equal(browserQuality({stage:'unavailable',items},criteria,viewports),'needs_confirmation')
 assert.equal(browserQuality({stage:'completed',items:[{...items[0],status:'unknown'},items[1]]},criteria,viewports),'needs_confirmation')
 assert.equal(browserQuality({stage:'completed',items:[{...items[0],status:'fail'},items[1]]},criteria,viewports),'failed')
 assert.equal(browserQuality({stage:'completed',items:[...items,items[0]]},criteria,viewports),'needs_confirmation')
 assert.equal(browserQuality({stage:'completed',items:items.map(i=>({...i,mandatory:false}))},criteria,viewports),'needs_confirmation')
})

test('legacy candidate API cannot qualify an empty checker result',async t=>{
 const {KnowledgeService}=await import('../src/host/knowledge.ts'),{Workflow}=await import('../src/host/workflow.ts')
 const root=mkdtempSync(join(tmpdir(),'studio-empty-check-')),kb=new KnowledgeService(root),flow=new Workflow(kb)
 t.after(()=>{flow.close();kb.close();rmSync(root,{recursive:true,force:true})})
 const project=flow.project('create',{id:'coverage',positioning:'验收覆盖验证',audience:'测试者',constraints:{platform:'desktop',entries:4,minWidth:1280,hard:[]},tokens:{background:'#f4f7fb',surface:'#ffffff',text:'#25334a',accent:'#2859b8',spacing:16,radius:6,font:'system-ui',motion:100}})
 const matrix=flow.matrix({id:'matrix-coverage',axes:{结构:['top']},rules:[],criteria:[{id:'overflow',kind:'no_overflow',mandatory:true}]})
 flow.checker.check=async()=>({stage:'completed',items:[]})
 const set=await flow.variants({projectRef:project,matrixRefs:[matrix],diversityAxes:['结构'],maxVariants:1})
 assert.equal(set.eligible.length,0);assert.equal(set.exploratory[0].eligibility,'unverified')
})

test('page verification cannot pass when the checker omits required measurements',async t=>{
 const {KnowledgeService}=await import('../src/host/knowledge.ts'),{Workflow}=await import('../src/host/workflow.ts')
 const root=mkdtempSync(join(tmpdir(),'studio-verify-coverage-')),kb=new KnowledgeService(root),flow=new Workflow(kb,{semantic:async()=>({stage:'completed',isolationVerified:true,items:[{id:'semantic',mandatory:true,status:'pass'}]})})
 t.after(()=>{flow.close();kb.close();rmSync(root,{recursive:true,force:true})})
 const project=flow.project('create',{id:'coverage',positioning:'验收覆盖验证',audience:'测试者',constraints:{platform:'desktop',entries:4,minWidth:1280,hard:[]},tokens:{background:'#f4f7fb',surface:'#ffffff',text:'#25334a',accent:'#2859b8',spacing:16,radius:6,font:'system-ui',motion:100}})
 const matrix=flow.matrix({id:'matrix-coverage',axes:{结构:['top']},rules:[],criteria:[{id:'overflow',kind:'no_overflow',mandatory:true}]})
 flow.checker.check=async(_files,_entry,criteria,viewports)=>({stage:'completed',items:criteria.flatMap(c=>viewports.map(viewport=>({...c,viewport,status:'pass'})))})
 const set=await flow.variants({projectRef:project,matrixRefs:[matrix],diversityAxes:['结构'],maxVariants:1})
 const detail={variantSetRef:{id:set.id,revision:set.revision,contentHash:set.contentHash},variantId:set.eligible[0].id},intent=flow.intent('coverage','select',detail)
 const selection=flow.select({projectRef:project,...detail,why:'工程回放验收覆盖测试',userIntentRef:intent}),spec=flow.spec({projectRef:project,selectionRef:selection})
 const dir=join(root,'projects/coverage/demo');mkdirSync(dir,{recursive:true});writeFileSync(join(dir,'index.html'),set.eligible[0].html)
 const artifact=flow.artifact({projectRef:project,specRef:spec,entryPath:'demo/index.html',resourcePaths:[]})
 flow.checker.check=async()=>({stage:'completed',items:[]})
 const report=await flow.verify({project:'coverage',artifactRef:artifact,specRef:spec})
 assert.equal(report.overall,'needs_confirmation');assert.ok(report.items.some((i:any)=>i.id==='system-browser-coverage'&&i.status==='unknown'))
})
