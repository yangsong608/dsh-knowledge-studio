import {test} from 'node:test'
import assert from 'node:assert/strict'

test('design selection evidence rejects an empty component marker and a theme that was never painted',async()=>{
 const mod=await import('../src/host/ui-choice-evidence.ts').catch(()=>null)
 assert.ok(mod?.inspectDesignChoices,'design choice verification is missing')
 const d={theme:{id:'test',tokens:{canvas:'#f7f0e5',accent:'#2455aa'}},components:[{componentId:'progress',recipeId:'ring',region:'任务进度'}]}
 const bad='<html><body><main data-ui-theme="test"><div data-ui-region="任务进度" data-ui-component="progress" data-ui-recipe="ring"></div></main></body></html>'
 const evidence=await mod.inspectDesignChoices(bad,d)
 assert.equal(evidence.passed,false);assert.ok(evidence.items.some((x:any)=>!x.passed))
 const good='<html><body style="background:#f7f0e5"><main data-ui-theme="test"><section data-ui-region="任务进度" data-ui-component="progress" data-ui-recipe="ring"><svg width="120" height="120" role="progressbar" aria-label="任务进度" aria-valuenow="60"><circle cx="60" cy="60" r="48" stroke="#2455aa" stroke-width="12" fill="none"/></svg><p style="color:#2455aa">60%</p></section></main></body></html>'
 assert.equal((await mod.inspectDesignChoices(good,d)).passed,true)
 const onlyColor=good.replace(/<svg[\s\S]*?<\/svg>/,'<progress value="60" max="100">60%</progress>')
 assert.equal((await mod.inspectDesignChoices(onlyColor,d)).passed,false)
})

test('a visible theme gradient counts as painted canvas while an unused CSS variable does not',async()=>{
 const {inspectDesignChoices}=await import('../src/host/ui-choice-evidence.ts')
 const d={theme:{platform:'app',tokens:{canvas:'#eef2f5',accent:'#2f6f8f'}},components:[]}
 const gradient='<html><body style="margin:0;min-height:100vh;background:linear-gradient(#ffffff,#eef2f5)"><h1 style="color:#2f6f8f">主题</h1></body></html>'
 assert.equal((await inspectDesignChoices(gradient,d)).passed,true)
 const unused='<html><body style="--canvas:#eef2f5;min-height:100vh;background:#ffffff"><h1 style="color:#2f6f8f">主题</h1></body></html>'
 assert.equal((await inspectDesignChoices(unused,d)).passed,false)
})

test('tiny canvas-colored decoration cannot stand in for a theme background',async()=>{
 const {inspectDesignChoices}=await import('../src/host/ui-choice-evidence.ts'),d={theme:{platform:'app',tokens:{canvas:'#eef2f5',accent:'#2f6f8f'}},components:[]}
 const html='<html><body style="min-height:100vh;background:white"><span style="display:block;width:2px;height:2px;background:#eef2f5"></span><h1 style="color:#2f6f8f">页面</h1></body></html>'
 assert.equal((await inspectDesignChoices(html,d)).passed,false)
})

test('an APP component hidden at 320px cannot pass its design choice evidence',async()=>{
 const {inspectDesignChoices}=await import('../src/host/ui-choice-evidence.ts'),d={theme:{platform:'app',tokens:{canvas:'#eef2f5',accent:'#2f6f8f'}},components:[{componentId:'progress',recipeId:'ring',region:'进度'}]}
 const html='<html><head><style>body{min-height:100vh;background:#eef2f5;color:#2f6f8f}@media(max-width:350px){section{display:none}}</style></head><body><h1>标题</h1><section data-ui-region="进度" data-ui-component="progress" data-ui-recipe="ring"><svg width="120" height="120" role="progressbar" aria-valuenow="60"><circle cx="60" cy="60" r="48" stroke="#2f6f8f" stroke-width="12" fill="none"/></svg>60%</section></body></html>'
 assert.equal((await inspectDesignChoices(html,d)).passed,false)
})

test('a circular orbit cannot substitute for the selected horizontal runner expression',async()=>{
 const {inspectDesignChoices}=await import('../src/host/ui-choice-evidence.ts'),d={theme:{platform:'app',tokens:{canvas:'#eef2f5',accent:'#2f6f8f'}},components:[{componentId:'progress',recipeId:'runner',region:'进度'}]}
 const html='<html><body style="margin:0;min-height:100vh;background:#eef2f5;color:#2f6f8f"><section data-ui-region="进度" data-ui-component="progress" data-ui-recipe="runner"><div role="progressbar" aria-valuenow="42" style="width:240px;height:240px;border:8px solid #2f6f8f;border-radius:50%"><svg data-runner width="32" height="32"><circle cx="16" cy="16" r="12" fill="#2f6f8f"/></svg>42%</div></section></body></html>'
 assert.equal((await inspectDesignChoices(html,d)).passed,false)
})
