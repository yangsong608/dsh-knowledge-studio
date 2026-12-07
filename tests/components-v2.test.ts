import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {existsSync,readdirSync,mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {Application} from '../src/host/application.ts'
import {componentPatterns} from '../src/host/components.ts'
import {componentStyles,componentVariant} from '../src/host/component-visuals.ts'

const IDS=['button','input','choice','navigation','card','table','dialog','feedback','interview','checkbox','radio','switch','select','combobox','textarea','slider','date-picker','upload','tabs','breadcrumb','pagination','menu','tooltip','popover','accordion','drawer','badge','avatar','progress','skeleton','empty-state','tree']
function fixture(t:any){const root=mkdtempSync(join(tmpdir(),'studio-components-v2-'));const app=new Application(root,{autoRebuild:false});t.after(()=>{app.close();rmSync(root,{recursive:true,force:true})});for(const id of ['alpha','beta'])app.flow.project('create',{id,positioning:'组件设计工具',audience:'设计师',constraints:{platform:'desktop',entries:4,minWidth:1280,hard:[]},tokens:{background:'#fff',surface:'#fff',text:'#222',accent:'#7052a3',spacing:16,radius:8,font:'system-ui',motion:0}});return app}
function snapshotCount(app:Application):number{const path=app.kb.layout.path('kb/raw');return existsSync(path)?readdirSync(path).filter(name=>name.startsWith('src-')).length:0}
function sample(app:Application){const patterns=new Map(componentPatterns.map(p=>[p.id,p]));return{sample:(id:string,style:'clear'|'soft'|'dark')=>componentVariant(patterns.get(id)!,style),app}}

test('32 component specifications keep every pattern complete and legacy versions fixed', () => {
  assert.deepEqual(componentPatterns.map(p=>p.id), IDS)
  assert.equal(new Set(IDS).size,32)
  for (const p of componentPatterns) {
    assert.ok(p.name&&p.category&&p.description&&p.when&&p.avoid&&p.accessibility,p.id)
    assert.ok(p.states.length>=3,p.id)
    assert.ok(p.metrics.length>=3,p.id)
    assert.ok(p.rules.length>=3,p.id)
    assert.equal(p.provenance,'builtin-practice')
    assert.equal(p.version,1,p.id)
    assert.ok(Number.isSafeInteger((p as any).styleVersion)&&(p as any).styleVersion>=1,p.id)
    assert.match(p.svg,/<svg/)
    assert.match(p.svg,new RegExp('<title[^>]*>'+p.name))
    assert.equal(p.svg.includes('<script'),false)
  }
  assert.deepEqual(componentStyles.map(s=>s.id),['clear','soft','dark'])
  assert.deepEqual(componentStyles.map(s=>s.name),['清晰办公','柔和协作','深色专业'])
  for (const style of componentStyles) {
    assert.ok(style.description.length>8)
    assert.ok(Object.keys(style.tokens).length>=7)
    for (const value of Object.values(style.tokens)) assert.ok(typeof value==='string'||typeof value==='number')
  }
  assert.notDeepEqual(componentStyles[0]!.tokens,componentStyles[1]!.tokens)
  assert.notDeepEqual(componentStyles[1]!.tokens,componentStyles[2]!.tokens)
})

test('every component has three structurally different, self-contained implementations with real native semantics', () => {
  const patterns=new Map(componentPatterns.map(p=>[p.id,p]))
  const required:Record<string,string[]>={
    button:['<button','type="button"','正在保存'],
    input:['<input','<label','aria-describedby','aria-invalid'],
    choice:['type="radio"','<fieldset','<legend'],
    navigation:['<nav','aria-current="step"','aria-label'],
    card:['<article','aria-expanded','<h2'],
    table:['<table','<caption','<th scope="col"','筛选'],
    dialog:['<dialog','showModal','<h2'],
    feedback:['role="status"','role="alert"','aria-live'],
    interview:['type="radio"','<fieldset','提交'],
    checkbox:['type="checkbox"','indeterminate','<fieldset'],
    radio:['type="radio"','<fieldset','<legend'],
    switch:['role="switch"','aria-checked','Space'],
    select:['<select','<option','<label'],
    combobox:['role="combobox"','role="listbox"','ArrowDown','aria-activedescendant'],
    textarea:['<textarea','maxlength','<output'],
    slider:['type="range"','<output','aria-valuetext'],
    'date-picker':['type="date"','<label','change'],
    upload:['type="file"','input.files','未上传'],
    tabs:['role="tablist"','role="tab"','role="tabpanel"','ArrowRight'],
    breadcrumb:['aria-label="面包屑"','aria-current="page"','<ol'],
    pagination:['aria-label="分页"','aria-current="page"','上一页'],
    menu:['role="menu"','role="menuitem"','aria-expanded','Escape'],
    tooltip:['role="tooltip"','aria-describedby','mouseenter','focusin'],
    popover:['popover','showPopover','hidePopover','aria-expanded'],
    accordion:['<details','<summary','toggle'],
    drawer:['<dialog','showModal','drawer','Escape'],
    badge:['class="badge','aria-label','状态'],
    avatar:['role="img"','aria-label','avatar'],
    progress:['<progress','示例','不'],
    skeleton:['aria-hidden="true"','不模拟','skeleton'],
    'empty-state':['empty-state','<button','还没有'],
    tree:['role="tree"','role="treeitem"','aria-expanded','ArrowRight'],
  }
  for (const pattern of componentPatterns) {
    const variants=componentStyles.map(style=>componentVariant(pattern,style.id))
    assert.equal(new Set(variants.map(v=>v.html)).size,3,pattern.id)
    for (const [index,variant] of variants.entries()) {
      const style=componentStyles[index]!
      assert.equal(variant.styleId,style.id)
      assert.equal(variant.styleName,style.name)
      assert.match(variant.svg,/<title/)
      assert.match(variant.svg,new RegExp(pattern.name))
      assert.match(variant.html,/^<!doctype html>/i)
      assert.match(variant.html,/<style>/)
      assert.match(variant.html,/<script>/)
      assert.match(variant.html,new RegExp('data-component="'+pattern.id+'"'))
      assert.match(variant.html,new RegExp('data-composition="'+(style.id==='clear'?'document':style.id==='soft'?'cards':'console')+'"'))
      assert.match(variant.html,/lang="zh-CN"/)
      assert.equal(variant.implementationHash,createHash('sha256').update(variant.html).digest('hex'))
      assert.doesNotMatch(variant.html,/\b(?:https?:)?\/\/[a-z0-9.-]+\.[a-z]{2,}/i,pattern.id+' 不应请求外网')
      assert.doesNotMatch(variant.html,/\bfetch\(|\bXMLHttpRequest\b|localStorage|sessionStorage|window\.parent|window\.top/,pattern.id+' 不应访问网络或父页面')
      assert.match(variant.document,/style tokens|样式 tokens|Tokens/i)
      assert.match(variant.document,/适用边界|不适用/)
      for (const marker of required[pattern.id]!) assert.ok(variant.html.includes(marker),`${pattern.id}/${style.id} 缺少 ${marker}`)
    }
    const clear=variants[0]!.html,soft=variants[1]!.html,dark=variants[2]!.html
    assert.notEqual(clear.replaceAll(componentStyles[0]!.tokens.canvas as string,''),soft.replaceAll(componentStyles[1]!.tokens.canvas as string,''),pattern.id+' 不能只换颜色')
    assert.match(clear,/--density:comfortable|--space:16px|radius:6px/)
    assert.match(soft,/--density:airy|--space:22px|radius:20px/)
    assert.match(dark,/--density:compact|--space:12px|radius:2px/)
  }
})

test('componentVariant rejects unknown styles instead of silently downgrading', () => {
  const pattern=componentPatterns.find(p=>p.id==='button')!
  assert.throws(()=>componentVariant(pattern,'neon' as any),/UNKNOWN_COMPONENT_STYLE/)
  assert.throws(()=>componentVariant(pattern,'' as any),/UNKNOWN_COMPONENT_STYLE/)
})

test('component list exposes three style variants per component with real html and hashes', async t=>{
  const app=fixture(t)
  const result=await app.studio('studio.components.list',{})
  assert.equal(result.components.length,32)
  for(const component of result.components){
    assert.match(component.svg,/<svg/)
    assert.equal(component.variants.length,3)
    assert.deepEqual(component.variants.map((v:any)=>v.styleId),['clear','soft','dark'])
    for(const variant of component.variants){
      assert.ok(variant.html.length>1200)
      assert.match(variant.html,new RegExp('data-component="'+component.id+'"'))
      assert.match(variant.svg,/<title/)
      assert.equal(variant.implementationHash,createHash('sha256').update(variant.html).digest('hex'))
    }
  }
})

test('style adoption keeps clear, soft and dark cards separate, idempotent and project scoped', async t=>{
  const app=fixture(t),before=snapshotCount(app)
  const clear=await app.studio('studio.components.adopt',{id:'button',style:'clear'},'alpha')
  const soft=await app.studio('studio.components.adopt',{id:'button',style:'soft'},'alpha')
  const dark=await app.studio('studio.components.adopt',{id:'button',style:'dark'},'alpha')
  const ids=new Set([clear.card.id,soft.card.id,dark.card.id]);assert.equal(ids.size,3)
  const hashes=new Set([clear.card.contentHash,soft.card.contentHash,dark.card.contentHash]);assert.equal(hashes.size,3)
  for(const [name,result] of [['clear',clear],['soft',soft],['dark',dark]] as const){
    const expected=componentVariant(componentPatterns.find(p=>p.id==='button')!,name)
    assert.equal(result.card.projectId,'alpha')
    assert.equal(result.card.componentId,'button')
    assert.equal(result.card.componentStyle,name)
    assert.equal(result.card.componentStyleName,componentStyles.find(s=>s.id===name)!.name)
    assert.equal(result.card.componentStyleVersion,1)
    assert.deepEqual(result.card.componentTokens,componentStyles.find(s=>s.id===name)!.tokens)
    assert.equal(result.card.sourceSnapshotId,result.card.evidence[0].snapshotId)
    assert.equal(result.card.implementationHash,expected.implementationHash)
    assert.equal(result.card.componentSpec.styleId,name)
    assert.equal(result.card.componentSpec.styleName,componentStyles.find(s=>s.id===name)!.name)
    assert.equal(result.card.componentSpec.implementationHtml,expected.html)
    assert.deepEqual(result.card.componentSpec.tokens,componentStyles.find(s=>s.id===name)!.tokens)
    assert.match(result.card.id,new RegExp('^component-button-'+name+'-'))
    assert.equal(result.card.evidenceStrength,'inferred')
    const snapshot=app.kb.sources.read(result.card.evidence[0].snapshotId,'alpha')
    assert.match(snapshot.text,new RegExp('data-component="button"'))
    assert.match(snapshot.text,new RegExp('data-composition="'+(name==='clear'?'document':name==='soft'?'cards':'console')+'"'))
    assert.match(snapshot.text,/style tokens|样式 tokens|Tokens/i)
    assert.match(snapshot.text,/适用边界/)
  }
  assert.notEqual(clear.card.id,soft.card.id);assert.notEqual(soft.card.id,dark.card.id)
  assert.equal(snapshotCount(app),before+3)
  assert.equal(app.kb.store.list('alpha').cards.filter(c=>c.componentId==='button'&&c.componentStyle).length,3)
  const project=app.flow.assets.current('project','alpha')
  assert.equal(project.refs.filter((r:any)=>r.id.startsWith('component-button-')).length,3)

  const softAgain=await app.studio('studio.components.adopt',{id:'button',style:'soft'},'alpha')
  assert.equal(softAgain.card.id,soft.card.id)
  assert.equal(softAgain.card.contentHash,soft.card.contentHash)
  assert.equal(softAgain.card.revision,1)
  assert.equal(app.flow.assets.current('project','alpha').revision,project.revision)
  assert.equal(app.kb.store.list('alpha').cards.filter(c=>c.componentId==='button'&&c.componentStyle).length,3)

  const beta=await app.studio('studio.components.adopt',{id:'button',style:'soft'},'beta')
  assert.notEqual(beta.card.id,soft.card.id)
  assert.equal(beta.card.projectId,'beta')
  assert.throws(()=>app.kb.read(soft.card,'beta'))
  assert.equal(app.kb.store.list('beta').cards.filter(c=>c.componentId==='button'&&c.componentStyle==='soft').length,1)
})

test('unknown style is rejected before any card, snapshot or project reference is written', async t=>{
  const app=fixture(t)
  const cards=app.kb.store.list('alpha').cards.length
  const refs=app.flow.assets.current('project','alpha').refs.length
  const snapshots=snapshotCount(app)
  await assert.rejects(app.studio('studio.components.adopt',{id:'button',style:'neon'},'alpha'),{code:'COMPONENT_STYLE_NOT_FOUND'})
  assert.equal(app.kb.store.list('alpha').cards.length,cards)
  assert.equal(app.flow.assets.current('project','alpha').refs.length,refs)
  assert.equal(snapshotCount(app),snapshots)
})

test('legacy adoption stays on the old id and interface while style adoption does not overwrite it', async t=>{
  const app=fixture(t)
  const legacy=await app.studio('studio.components.adopt',{id:'button'},'alpha')
  assert.equal(legacy.card.componentId,'button')
  assert.equal(legacy.card.componentStyle,undefined)
  assert.equal(legacy.card.componentSpec.implementationHtml,undefined)
  assert.match(legacy.card.id,/^component-button-[a-f0-9]{12}$/)
  const clear=await app.studio('studio.components.adopt',{id:'button',style:'clear'},'alpha')
  assert.notEqual(clear.card.id,legacy.card.id)
  assert.equal(app.kb.store.list('alpha').cards.filter(c=>c.componentId==='button').length,2)
  const legacyAgain=await app.studio('studio.components.adopt',{id:'button'},'alpha')
  assert.equal(legacyAgain.card.id,legacy.card.id)
  assert.equal(legacyAgain.card.contentHash,legacy.card.contentHash)
  assert.equal(legacyAgain.card.revision,1)
  assert.ok(app.flow.assets.current('project','alpha').refs.some((r:any)=>r.id===legacy.card.id))
  assert.ok(app.flow.assets.current('project','alpha').refs.some((r:any)=>r.id===clear.card.id))
})

test('requirements brief carries the selected style tokens and full implementation html', async t=>{
  const app=fixture(t)
  const adopted=await app.studio('studio.components.adopt',{id:'combobox',style:'dark'},'alpha')
  const session=await app.studio('studio.requirements.create',{title:'组合框风格验证',mode:'ui'},'alpha')
  const saved=await app.studio('studio.requirements.save',{ref:session,matrix:[{id:'combo',dimension:'页面',requirement:'组合框支持筛选与键盘选择',priority:'must',status:'confirmed',acceptance:'输入后列表过滤且方向键可移动'}]},'alpha')
  const brief=await app.studio('studio.requirements.brief',{ref:saved,count:1},'alpha')
  const item=brief.knowledge.find((k:any)=>k.ref.id===adopted.card.id)
  assert.ok(item)
  assert.equal(item.componentSpec.styleId,'dark')
  assert.equal(item.componentSpec.styleName,'深色专业')
  assert.equal(item.componentSpec.implementationHash,adopted.card.implementationHash)
  assert.equal(item.componentSpec.implementationHtml,adopted.card.componentSpec.implementationHtml)
  assert.match(item.componentSpec.implementationHtml,/role="combobox"/)
  assert.match(item.componentSpec.implementationHtml,/ArrowDown/)
  assert.ok(item.componentSpec.tokens)
  assert.equal(item.componentSpec.tokens.radius,2)
})
