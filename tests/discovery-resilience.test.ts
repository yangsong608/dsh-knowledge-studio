import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {Application} from '../src/host/application.ts'

test('the search deadline bounds a fetcher that ignores its abort signal',async t=>{
 const root=mkdtempSync(join(tmpdir(),'discovery-deadline-')),app=new Application(root,{autoRebuild:false,discoveryFetchTimeoutMs:25,fetcher:()=>new Promise(()=>{}),agent:{run:async()=>({taskId:'unused',text:'{}'})}})
 t.after(()=>{app.close();rmSync(root,{recursive:true,force:true})})
 const job=await app.studio('studio.discovery.start',{directions:['UI'],query:'components',domain:'ui',scope:'global',limit:1})
 let current:any;for(let i=0;i<100;i++){current=await app.studio('studio.discovery.get',{id:job.id});if(!['queued','running'].includes(current.status))break;await new Promise(r=>setTimeout(r,10))}
 assert.equal(current.status,'failed');assert.match(current.message,/SOURCE_FETCH_FAILED/)
})
test('a long-running extraction keeps its repository lock until its active job finishes',async t=>{
 const root=mkdtempSync(join(tmpdir(),'discovery-live-lock-'));let sourceCalls=0
 const app=new Application(root,{autoRebuild:false,agent:{run:async()=>({taskId:'unused',text:'{}'})},fetcher:async(input:any)=>{const u=new URL(String(input));if(u.pathname==='/search/repositories'){if(u.searchParams.get('q')==='hold')return new Promise(()=>{});return new Response(JSON.stringify({items:[{full_name:'test/shared',html_url:'https://github.com/test/shared',name:'shared'}]}))}sourceCalls++;return new Response('{}',{status:404})}})
 t.after(()=>{app.close();rmSync(root,{recursive:true,force:true})})
 app.flow.project('create',{id:'alpha',positioning:'知识设计',audience:'设计师',constraints:{platform:'desktop',entries:4,minWidth:1280},tokens:{background:'#ffffff',surface:'#ffffff',text:'#222222',accent:'#2859b8',spacing:16,radius:6,font:'system-ui',motion:100}})
 const owner=await app.studio('studio.discovery.start',{directions:['UI'],query:'hold',domain:'ui',scope:'global',limit:1})
 app.kb.state.db.prepare('INSERT INTO discovery_locks VALUES(?,?,?)').run('test/shared',owner.id,Date.now()-2*3600*1000)
 const contender=await app.studio('studio.discovery.start',{directions:['产品'],query:'another',domain:'ui',scope:'project',limit:1},'alpha')
 for(let i=0;i<50;i++){const current=await app.studio('studio.discovery.get',{id:contender.id},'alpha');if(current.results.length)break;await new Promise(r=>setTimeout(r,10))}
 await new Promise(r=>setTimeout(r,100));assert.equal(sourceCalls,0,'a live extraction must not lose its lock merely because it takes longer')
 await app.studio('studio.discovery.cancel',{id:contender.id},'alpha');await app.studio('studio.discovery.cancel',{id:owner.id})
})
