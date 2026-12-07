import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {Application} from '../src/host/application.ts'

test('global discovery jobs remain readable from a selected project while private jobs stay scoped',async t=>{
 const root=mkdtempSync(join(tmpdir(),'discovery-app-')),app=new Application(root,{autoRebuild:false,fetcher:async()=>new Response(JSON.stringify({items:[]})),agent:{run:async()=>({taskId:'unused',text:'{}'})}})
 t.after(()=>{app.close();rmSync(root,{recursive:true,force:true})})
 for(const id of ['alpha','beta'])app.flow.project('create',{id,positioning:'知识设计',audience:'设计师',constraints:{platform:'desktop',entries:4,minWidth:1280},tokens:{background:'#ffffff',surface:'#ffffff',text:'#222222',accent:'#2859b8',spacing:16,radius:6,font:'system-ui',motion:100}})
 const global=await app.studio('studio.discovery.start',{directions:['UI'],query:'components',domain:'ui',scope:'global',limit:1},'alpha')
 assert.equal((await app.studio('studio.discovery.get',{id:global.id},'alpha')).id,global.id)
 assert.ok((await app.studio('studio.discovery.list',{},'beta')).jobs.some((j:any)=>j.id===global.id))
 const privateJob=await app.studio('studio.discovery.start',{directions:['私有方向'],query:'components',domain:'ui',scope:'project',limit:1},'alpha')
 await assert.rejects(app.studio('studio.discovery.get',{id:privateJob.id},'beta'),{code:'NOT_FOUND'})
 assert.equal((await app.studio('studio.discovery.list',{},'beta')).jobs.some((j:any)=>j.id===privateJob.id),false)
 const globalExtraction=await app.studio('studio.ingest',{input:{type:'text',text:'全局来源'},domain:'ui',scope:'global'})
 assert.equal((await app.studio('studio.task',{id:globalExtraction.id},'alpha')).id,globalExtraction.id)
 assert.deepEqual(await app.studio('studio.drafts',{taskId:globalExtraction.id},'alpha'),[])
})
