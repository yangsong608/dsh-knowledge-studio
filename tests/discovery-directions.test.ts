import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {Application} from '../src/host/application.ts'

async function settle(app:Application,id:string){for(let i=0;i<400;i++){const j=await app.studio('studio.discovery.get',{id});if(!['running','queued'].includes(j.status))return j;await new Promise(r=>setTimeout(r,10))}throw Error('job did not settle')}
test('each requested direction keeps its own first result instead of being truncated by an overall limit',async t=>{
 const root=mkdtempSync(join(tmpdir(),'discovery-directions-')),calls:string[]=[]
 const app=new Application(root,{autoRebuild:false,agent:{run:async(prompt:string)=>({taskId:'fixture-directions',text:prompt.includes('方向白名单')?JSON.stringify({queries:[{query:'design ui',directions:['UI']},{query:'product design',directions:['产品']}]}):JSON.stringify({drafts:[],reason:'测试来源无可提炼内容'})})},fetcher:async(input:any)=>{const u=new URL(String(input));if(u.pathname==='/search/repositories'){const product=u.searchParams.get('q')==='product design',repo=product?'product-kit':'ui-kit';calls.push(repo);return new Response(JSON.stringify({items:[{full_name:'test/'+repo,html_url:'https://github.com/test/'+repo,name:repo}]}))}return new Response('{}',{status:404})}})
 t.after(()=>{app.close();rmSync(root,{recursive:true,force:true})})
 const job=await app.studio('studio.discovery.start',{directions:['UI','产品'],domain:'ui',scope:'global',limit:1}),done=await settle(app,job.id)
 assert.deepEqual(calls,['ui-kit','product-kit']);assert.equal(done.results.length,2)
 assert.deepEqual(new Set(done.results.flatMap((r:any)=>r.directions)),new Set(['UI','产品']))
})
test('a model search plan that drops a requested direction is repaired and then rejected if still incomplete',async t=>{
 const root=mkdtempSync(join(tmpdir(),'discovery-direction-coverage-'));let searches=0,modelCalls=0
 const app=new Application(root,{autoRebuild:false,agent:{run:async()=>{modelCalls++;return{taskId:'fixture-plan',text:JSON.stringify({queries:[{query:'ui',directions:['UI']}]})}}},fetcher:async()=>{searches++;return new Response(JSON.stringify({items:[]}))}})
 t.after(()=>{app.close();rmSync(root,{recursive:true,force:true})})
 const job=await app.studio('studio.discovery.start',{directions:['UI','产品'],domain:'ui',scope:'global',limit:1}),done=await settle(app,job.id)
 assert.equal(done.status,'failed');assert.equal(modelCalls,2);assert.equal(searches,0)
})
