import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Application } from '../src/host/application.ts'
import { KnowledgeService } from '../src/host/knowledge.ts'
import { Ingest } from '../src/host/ingest.ts'
import { Sources } from '../src/host/source.ts'
import { Workflow, toRef } from '../src/host/workflow.ts'
import { draft } from './fixtures.ts'
const tokens = { background:'#f8fafc',surface:'#ffffff',text:'#17212b',accent:'#165d4a',spacing:16,radius:6,font:'system-ui',motion:100 }
function setup(t: any) { const root=mkdtempSync(join(tmpdir(),'dsh-reg-')),app=new Application(root);t.after(()=>{app.close();rmSync(root,{recursive:true,force:true})});return {root,app,kb:app.kb,flow:app.flow} }
function project(flow: Workflow,id='alpha') { return flow.project('create',{id,positioning:'客户管理',audience:'运营人员',constraints:{platform:'desktop',entries:7,minWidth:1280,hard:[]},tokens}) }
const criteria=[{id:'table',kind:'visible',selector:'table',mandatory:true}]
test('authorization headers are stripped BEFORE persistent ingest job storage',async t=>{
 const {kb}=setup(t),ingest=new Ingest(kb),job=await ingest.run('submit',{input:{type:'text',text:'Authorization: Bearer ordinary-session\nCookie: sid=ordinary-session\n# 参考\n正文'},operationId:'clean'})
 assert.equal(job.stage,'needs_human');assert.equal(JSON.stringify(job.detail).includes('ordinary-session'),false)
 assert.equal(kb.sources.read(job.snapshot_id).text,'# 参考\n正文')
})
test('ingest idempotency, processing version, partial resume, persistence and lease recovery',async t=>{
 const {kb}=setup(t),ingest=new Ingest(kb),input={type:'text',text:'# 来源\n导航与表格规则'}
 const first=await ingest.run('submit',{input,operationId:'first'})
 assert.equal((await ingest.run('submit',{input,operationId:'first'})).job_id,first.job_id)
 await assert.rejects(ingest.run('submit',{input:{...input,text:'不同'},operationId:'first'}),{code:'OPERATION_CONFLICT'})
 assert.equal((await ingest.run('submit',{input,operationId:'duplicate'})).stage,'skipped')
 assert.equal((await ingest.run('submit',{input,distillerVersion:'agent-2',operationId:'new-version'})).stage,'needs_human')
 const card=draft({evidence:[{snapshotId:first.snapshot_id,locator:{kind:'lines',value:'1-2'}}]})
 await assert.rejects(ingest.run('resume',{jobId:first.job_id,resolution:{cardDrafts:[card,draft({id:'invalid',evidence:[]})]}}),{code:'INVALID_EVIDENCE'})
 assert.equal(kb.state.db.prepare('SELECT count(*) n FROM ingest_outputs').get()!.n,1)
 assert.equal((await ingest.run('resume',{jobId:first.job_id,resolution:{cardDrafts:[card]}})).stage,'indexed')
 assert.equal(kb.state.lease(first.job_id,'other'),false)
 const pending=await ingest.run('submit',{input:{type:'text',text:'另一个来源'},operationId:'pending'})
 kb.state.db.prepare("UPDATE ingest_jobs SET stage='received',lease_owner='dead',lease_until=? WHERE job_id=?").run(Date.now()-1,pending.job_id)
 assert.equal(kb.state.lease(pending.job_id,'recovery'),true)
 assert.equal(kb.state.lease(pending.job_id,'second'),false)
})
test('GitHub issue comments have stable anchors; slash refs resolve to fixed commits; fetch never follows arbitrary hosts',async t=>{
 const {root}=setup(t),requests:string[]=[]
 const fixture:Record<string,any>={
 '/repos/acme/design/issues/7':{title:'导航',body:'正文',comments:1,updated_at:'2026-01-01'},
 '/repos/acme/design/issues/7/comments?per_page=100&page=1':[{id:99,body:'评论依据'}],
 '/repos/acme/design':{default_branch:'main',license:{spdx_id:'MIT'}},
 '/repos/acme/design/commits/feature%2Fnav':{sha:'a'.repeat(40)},
 ['/repos/acme/design/contents/README.md?ref='+'a'.repeat(40)]:{encoding:'base64',content:Buffer.from('# 导航\n固定版本').toString('base64'),path:'README.md'},
 }
 const fetcher=(async(url:any,options:any)=>{assert.equal(new URL(url).origin,'https://api.github.com');assert.equal(options.redirect,'error');const path=new URL(url).pathname+new URL(url).search;requests.push(path);return new Response(JSON.stringify(fixture[path]??{}),{status:fixture[path]?200:404})}) as typeof fetch
 const sources=new Sources(root,undefined,fetcher),issue=await sources.snapshot({type:'github',url:'https://github.com/acme/design/issues/7'})
 sources.evidence([{snapshotId:issue.id,locator:{kind:'comment',value:'99'},quote:'评论依据'}])
 assert.equal(issue.sourceType,'issue');assert.equal(issue.completeness,'complete')
 const file=await sources.snapshot({type:'github',url:'https://github.com/acme/design/blob/feature/nav/README.md'})
 assert.equal(file.requestedRef,'feature/nav');assert.equal(file.resolvedRevision,'a'.repeat(40))
 const before=requests.length;await assert.rejects(sources.snapshot({type:'github',url:'https://outside.example/acme/design'}),{code:'SOURCE_NOT_ALLOWED'});assert.equal(requests.length,before)
})
test('project CAS is checked before deleting private cards or consuming user intent',t=>{
 const {root,flow}=setup(t),p=project(flow),cards=join(root,'projects/alpha/cards');writeFileSync(join(cards,'keep.md'),'private')
 const intent=flow.intent('alpha','delete',{projectRef:toRef(p)})
 assert.throws(()=>flow.project('delete',{id:'alpha',expectedRevision:0,userIntentRef:intent}),{code:'REVISION_CONFLICT'})
 assert.equal(readFileSync(join(cards,'keep.md'),'utf8'),'private')
 assert.equal(flow.kb.state.db.prepare('SELECT consumed FROM intents WHERE id=?').get(intent.id)!.consumed,0)
 const deleted=flow.project('delete',{id:'alpha',expectedRevision:p.revision,userIntentRef:intent});assert.equal(deleted.status,'deleted')
 const restored=flow.project('restore',{id:'alpha',expectedRevision:deleted.revision});assert.equal(restored.status,'active');assert.equal(readFileSync(join(cards,'keep.md'),'utf8'),'private')
})
test('unknown checker produces zero eligible candidates; hard unknown blocks; no fake intent tool exists', {timeout:60000},async t=>{
 const {flow,app}=setup(t),p=project(flow),matrix=flow.matrix({id:'matrix-unknown',axes:{结构:['sidebar']},rules:[],criteria:[{id:'unknown',kind:'unavailable_custom_checker',mandatory:true}]})
 const set=await flow.variants({projectRef:p,matrixRefs:[matrix],diversityAxes:['结构']});assert.equal(set.eligible.length,0);assert.equal(set.exploratory.length,1);assert.deepEqual(set.blockers,['no_qualified_candidate'])
 assert.throws(()=>flow.select({projectRef:p,variantSetRef:set,variantId:set.exploratory[0].id,why:'test'}),{code:'CANDIDATE_NOT_ELIGIBLE'})
 await assert.rejects(app.call('kb_intent',{},'alpha'),{code:'UNKNOWN_TOOL'})
 const changed=flow.project('update',{id:'alpha',expectedRevision:p.revision,patch:{hypotheses:[{id:'unknown-hard',status:'pending',affects:['hard']}]}})
 await assert.rejects(flow.variants({projectRef:changed,matrixRefs:[matrix],diversityAxes:['结构']}),{code:'UNKNOWN_HARD_CONSTRAINT'})
})
test('matrix revision invalidates selection and spec; pending multi-object writes block mixed reads',{timeout:60000},async t=>{
 const {flow,kb}=setup(t),p=project(flow),m=flow.matrix({id:'matrix-layout',axes:{结构:['sidebar']},rules:[],criteria})
 const set=await flow.variants({projectRef:p,matrixRefs:[m],diversityAxes:['结构']})
 const userIntentRef=flow.intent(p.id,'select',{variantSetRef:toRef(set),variantId:set.eligible[0].id})
 const selection=flow.select({projectRef:p,variantSetRef:set,variantId:set.eligible[0].id,why:'符合任务',userIntentRef})
 flow.matrix({id:m.id,axes:{结构:['sidebar']},rules:[],criteria:[...criteria,{id:'more',kind:'no_overflow',mandatory:true}],expectedRevision:m.revision})
 assert.throws(()=>flow.spec({projectRef:p,selectionRef:selection}),{code:'STALE_SELECTION'})
 kb.state.db.prepare("INSERT INTO operations VALUES('pending','select_project','prepared',?,?)").run(JSON.stringify({project:p.id}),new Date().toISOString())
 assert.throws(()=>flow.assets.current('project',p.id),{code:'RECOVERY_REQUIRED'})
 kb.state.db.prepare("DELETE FROM operations WHERE operation_id='pending'").run()
})
test('search aliases, budget reasons, stale/conflict weighting and external authority edits stay explainable',async t=>{
 const {kb,root}=setup(t),source=await kb.snapshot({type:'text',text:'导航规范依据'}),evidence=[{snapshotId:source.id,locator:{kind:'lines',value:'1-1'}}]
 const saved=kb.write({cardDraft:draft({evidence,aliases:['sidenav'],review_due:'2020-01-01'}),expectedRevision:0,operationId:'alias'}).card
 const result=kb.query({intent:'sidenav'});assert.equal(result.hits[0].ref.id,saved.id);assert.ok(result.hits[0].why.fields.includes('aliases'));assert.equal(result.hits[0].why.stateWeight,0.8)
 assert.equal(kb.query({intent:'sidenav',budget:1}).truncationReason,'budget')
 const file=join(root,'kb/cards/ui/ui-nav.md');writeFileSync(file,readFileSync(file,'utf8').replace('导航结构','被外部破坏'))
 assert.equal(kb.query({intent:'sidenav'}).hits.length,0);assert.ok(kb.query({intent:'sidenav'}).warnings.includes('HASH_MISMATCH'))
})
test('quoted generic secrets and credential query parameters are refused before persistence',async t=>{
 const {kb}=setup(t),value=['ordinary','credential','value','123'].join('')
 await assert.rejects(kb.snapshot({type:'text',text:JSON.stringify({password:value})}),{code:'SENSITIVE_INPUT'})
 await assert.rejects(kb.snapshot({type:'github',url:'https://github.com/acme/repo?access_token='+value}),{code:'SENSITIVE_INPUT'})
 assert.equal(kb.state.db.prepare('SELECT count(*) n FROM ingest_jobs').get()!.n,0)
})
test('matrix search projection is rebuildable and private matrices stay scoped',t=>{
 const {kb,flow}=setup(t);project(flow);project(flow,'beta')
 const matrix=flow.matrix({id:'matrix-filter',title:'筛选与空态矩阵',axes:{结构:['sidebar']},rules:[],criteria},'alpha')
 assert.equal(kb.query({intent:'筛选',assetKind:'matrix',project:'alpha'}).hits[0].ref.contentHash,matrix.contentHash)
 assert.equal(kb.query({intent:'筛选',assetKind:'matrix',project:'beta'}).hits.length,0)
 kb.rebuild();assert.equal(kb.query({intent:'筛选',assetKind:'matrix',project:'alpha'}).hits.length,1)
})
test('confidence cannot rise through generic write without additional evidence; low confidence is excluded from automatic choice',async t=>{
 const {kb,flow}=setup(t),snapshot=await kb.snapshot({type:'text',text:'导航规则依据'}),evidence=[{snapshotId:snapshot.id,locator:{kind:'lines',value:'1-1'}}]
 const card=kb.write({cardDraft:draft({evidence,confidence:0.5}),expectedRevision:0,operationId:'low'}).card
 assert.throws(()=>kb.write({cardDraft:{...card,confidence:0.9},expectedRevision:card.revision,operationId:'raise'}),{code:'EVIDENCE_REQUIRED_FOR_CONFIDENCE'})
 const p=flow.project('create',{id:'risk',positioning:'管理列表',audience:'运营',constraints:{platform:'desktop',entries:7,minWidth:1280,hard:[]},tokens,refs:[card]})
 const m=flow.matrix({id:'matrix-risk',axes:{结构:['sidebar']},rules:[],criteria})
 await assert.rejects(flow.variants({projectRef:p,matrixRefs:[m],diversityAxes:['结构']}),{code:'LOW_CONFIDENCE_DEPENDENCY'})
})
test('artifact plus project journal recovers a failure between the two files; resource changes create a revision', {timeout:60000},async t=>{
 const root=mkdtempSync(join(tmpdir(),'dsh-joint-'));let app=new Application(root);t.after(()=>{app.close();rmSync(root,{recursive:true,force:true})})
 const flow=app.flow,p=project(flow),m=flow.matrix({id:'matrix-journal',axes:{结构:['sidebar']},rules:[],criteria}),set=await flow.variants({projectRef:p,matrixRefs:[m],diversityAxes:['结构']})
 const selection=flow.select({projectRef:p,variantSetRef:set,variantId:set.eligible[0].id,why:'操作持续性',userIntentRef:flow.intent(p.id,'select',{variantSetRef:toRef(set),variantId:set.eligible[0].id})}),spec=flow.spec({projectRef:p,selectionRef:selection})
 assert.equal(flow.assets.current('project',p.id).decisions[0].specRef.contentHash,spec.contentHash)
 const path=join(root,'projects/alpha/demo/index.html');writeFileSync(path,set.eligible[0].html)
 const save=flow.assets.save.bind(flow.assets);flow.assets.save=((kind:any,...args:any[])=>{if(kind==='project')throw new Error('injected-crash-boundary');return (save as any)(kind,...args)}) as any
 assert.throws(()=>flow.artifact({projectRef:p,specRef:spec,entryPath:'demo/index.html',resourcePaths:[],operationId:'joint'}),/injected-crash-boundary/)
 assert.throws(()=>flow.assets.current('project',p.id),{code:'RECOVERY_REQUIRED'})
 app.close();app=new Application(root)
 const recovered=app.flow.assets.current('project',p.id),artifact=app.flow.assets.read('artifact',recovered.assets[0],p.id);assert.equal(artifact.revision,1)
 const report=await app.flow.verify({artifactRef:artifact,specRef:spec});writeFileSync(path,set.eligible[0].html+'\n<!-- revised -->')
 assert.equal(app.flow.report(report,p.id).compatibility.applicable,false)
 const next=app.flow.artifact({projectRef:p,specRef:spec,entryPath:'demo/index.html',resourcePaths:[]});assert.equal(next.id,artifact.id);assert.equal(next.revision,2);assert.notEqual(next.contentHash,artifact.contentHash)
 await assert.rejects(app.flow.verify({artifactRef:artifact,specRef:spec}),{code:'STALE_ARTIFACT'})
})
test('configured knowledge and project roots remain separate, survive reopen and reject overlaps',async t=>{
 const root=mkdtempSync(join(tmpdir(),'dsh-layout-')),external=mkdtempSync(join(tmpdir(),'dsh-roots-')),options={kbRoot:join(external,'knowledge-data'),projectRoot:join(external,'design-projects')};let app=new Application(root,options)
 t.after(()=>{app.close();rmSync(root,{recursive:true,force:true});rmSync(external,{recursive:true,force:true})})
 const p=project(app.flow),snapshot=await app.kb.snapshot({type:'text',text:'根目录分离的来源'}),card=app.kb.write({cardDraft:draft({evidence:[{snapshotId:snapshot.id,locator:{kind:'lines',value:'1-1'}}]}),expectedRevision:0,operationId:'roots'}).card
 assert.equal(readFileSync(join(options.kbRoot,'cards/ui/ui-nav.md'),'utf8').includes(card.id),true)
 assert.equal(readFileSync(join(options.projectRoot,p.id,'project.md'),'utf8').includes(p.id),true)
 app.close();app=new Application(root,options);assert.equal(app.kb.read(card).contentHash,card.contentHash);assert.equal(app.flow.project('get',{id:p.id}).id,p.id)
 assert.throws(()=>new Application(root,{kbRoot:options.kbRoot,projectRoot:join(options.kbRoot,'projects')}),{code:'OVERLAPPING_ROOTS'})
})
test('multi-link batches create separately resumable persistent jobs and validate every input before storing any',async t=>{
 const {app,kb}=setup(t),jobs=await app.ingest.run('submit',{input:{type:'batch',inputs:[{type:'text',text:'批次来源一'},{type:'text',text:'批次来源二'}]},operationId:'batch'})
 assert.equal(jobs.jobs.length,2);assert.equal(jobs.jobs.every((j:any)=>j.stage==='received'),true)
 await app.ingest.tick();assert.equal((await app.ingest.run('get',{jobId:jobs.jobs[0].job_id})).stage,'needs_human')
 const before=kb.state.db.prepare('SELECT count(*) n FROM ingest_jobs').get()!.n
 await assert.rejects(app.ingest.run('submit',{input:{type:'batch',inputs:[{type:'text',text:'合法文本'},{type:'text',text:['sk-','x'.repeat(35)].join('')}]},operationId:'bad-batch'}),{code:'SENSITIVE_INPUT'})
 assert.equal(kb.state.db.prepare('SELECT count(*) n FROM ingest_jobs').get()!.n,before)
})
test('GitHub repo, PR and release snapshots report omissions and fixed versions; rate limits remain retryable',async t=>{
 const {root}=setup(t),sha='b'.repeat(40),responses:Record<string,any>={
 '/repos/acme/reference':{default_branch:'main',license:null},
 '/repos/acme/reference/commits/main':{sha},
 ['/repos/acme/reference/readme?ref='+sha]:{encoding:'base64',content:Buffer.from('# 参考\n正文').toString('base64'),path:'README.md'},
 '/repos/acme/reference/issues/2':{title:'变更讨论',body:'讨论正文',comments:0},
 '/repos/acme/reference/releases/tags/v1':{tag_name:'v1',name:'版本一',body:'发行说明'},
 '/repos/acme/reference/commits/v1':{sha},
 }
 const sources=new Sources(root,undefined,(async(url:any)=>{const u=new URL(url),data=responses[u.pathname+u.search];return new Response(JSON.stringify(data??{}),{status:data?200:404})}) as typeof fetch)
 const repo=await sources.snapshot({type:'github',url:'https://github.com/acme/reference'});assert.equal(repo.completeness,'partial');assert.equal(repo.resolvedRevision,sha);assert.equal(repo.meta.license,'unknown')
 const pr=await sources.snapshot({type:'github',url:'https://github.com/acme/reference/pull/2'});assert.equal(pr.sourceType,'pr');assert.equal(pr.completeness,'partial');assert.match(pr.omissions[0],/review comments/)
 assert.throws(()=>sources.evidence([{snapshotId:pr.id,locator:{kind:'comment',value:'nonexistent'}}]),{code:'INVALID_EVIDENCE'})
 const release=await sources.snapshot({type:'github',url:'https://github.com/acme/reference/releases/tag/v1'});assert.equal(release.requestedRef,'v1');assert.equal(release.resolvedRevision,sha)
 const rate=new KnowledgeService(root,{fetcher:(async()=>new Response('{}',{status:403,headers:{'x-ratelimit-remaining':'0'}})) as typeof fetch})
 try{const job=await new Ingest(rate).run('submit',{input:{type:'github',url:'https://github.com/acme/rate'},operationId:'rate'});assert.equal(job.stage,'failed');assert.equal(job.last_error_code,'SOURCE_RATE_LIMITED');assert.ok(job.next_attempt>Date.now());assert.ok(job.next_attempt<Number.MAX_SAFE_INTEGER)}finally{rate.close()}
})
test('declarative dimensions and qualityChecks map to executable fields; hard rules can yield zero before browser work',async t=>{
 const {flow}=setup(t),p=project(flow),matrix=flow.matrix({id:'matrix-declarative',dimensions:{结构:{label:'导航结构',values:['sidebar','top']}},rules:[{field:'entries',op:'lt',value:1}],qualityChecks:criteria})
 assert.deepEqual(matrix.axes.结构,['sidebar','top']);assert.deepEqual(matrix.criteria,criteria)
 const set=await flow.variants({projectRef:p,matrixRefs:[matrix],diversityAxes:['结构']});assert.equal(set.eligible.length,0);assert.equal(set.qualityRuns,0);assert.equal(set.failedRules.length,2)
 assert.throws(()=>flow.matrix({id:'matrix-bad',axes:{结构:['sidebar']},rules:[{any:[{field:'结构',op:'eq',value:'sidebar'},{field:'unknown',op:'eq',value:'x'}]}],criteria}),{code:'INVALID_RULE'})
})
test('local Markdown snapshots keep old content, real section anchors and local provenance without inventing URLs',async t=>{
 const {root,kb}=setup(t),path=join(root,'reference.md');writeFileSync(path,'# 导航\n本地依据\n# 表格\n筛选条件')
 const first=await kb.snapshot({type:'markdown',path});assert.equal(first.sourceType,'markdown');assert.equal(first.canonicalUrl,undefined)
 kb.sources.evidence([{snapshotId:first.id,locator:{kind:'section',value:'导航'},quote:'本地依据'}])
 writeFileSync(path,'# 导航\n修改后的依据');const second=await kb.snapshot({type:'markdown',path});assert.notEqual(first.contentHash,second.contentHash);assert.equal(kb.sources.read(first.id).text.includes('本地依据'),true)
 await assert.rejects(kb.snapshot({type:'markdown',path:join(root,'..','unselected.md')}),{code:'SOURCE_NOT_AUTHORIZED'})
})

test('legacy prepared selection journal replays without changing the already stored project payload',t=>{
 const {kb,flow}=setup(t),p=project(flow),operation='legacy-selection-replay'
 const ref={id:'legacy-ref',revision:1,contentHash:'a'.repeat(64)}
 const selection={id:'legacy-selection',projectRef:toRef(p),variantSetRef:ref,variantId:'direction-1',constraintsHash:'b'.repeat(64),why:'历史选择理由',userIntentRef:{...ref,id:'legacy-intent'}}
 const journal={project:p.id,previousProject:p,selection}
 kb.state.db.prepare("INSERT INTO operations VALUES(?,'select_project','prepared',?,?)").run(operation,JSON.stringify(journal),new Date().toISOString())
 const saved=flow.assets.save('selection',selection,0,operation+'-selection',p.id)
 const previousResult=flow.assets.save('project',{...p,decisions:[...p.decisions,{selectionRef:toRef(saved),variantSetRef:saved.variantSetRef,variantId:saved.variantId,why:saved.why,userIntentRef:saved.userIntentRef}]},p.revision,operation+'-project')
 const result=(flow as any).finishSelection(operation,journal)
 assert.equal(result.contentHash,saved.contentHash)
 assert.equal(flow.assets.current('project',p.id).contentHash,previousResult.contentHash)
 assert.equal(Object.hasOwn(flow.assets.current('project',p.id).decisions[0],'selectionMode'),false)
})
