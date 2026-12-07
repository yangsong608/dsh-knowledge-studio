import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {Application} from '../src/host/application.ts'
const options={autoRebuild:false,agent:{run:async()=>({taskId:'unused',text:'{}'})}}
test('workspace rejects a second live runtime before it can recover active tasks',t=>{
 const root=mkdtempSync(join(tmpdir(),'runtime-owner-')),app=new Application(root,options)
 t.after(()=>{app.close();rmSync(root,{recursive:true,force:true})})
 app.kb.state.db.exec("CREATE TABLE owner_probe(stage TEXT); INSERT INTO owner_probe VALUES('running')")
 let second:Application|undefined
 try{assert.throws(()=>{second=new Application(root,options)},{code:'WORKSPACE_BUSY'})}finally{second?.close()}
 assert.equal(app.kb.state.db.prepare('SELECT stage FROM owner_probe').get()!.stage,'running')
 app.close();const next=new Application(root,options);next.close();next.close()
})
test('workspace ownership excludes another process and recovers only after its death',async t=>{
 const root=mkdtempSync(join(tmpdir(),'runtime-crash-'))
 const module=new URL('../src/host/application.ts',import.meta.url).href
 const script=`import {Application} from ${JSON.stringify(module)}; const app=new Application(process.argv[1],{autoRebuild:false}); console.log('READY'); setInterval(()=>{},1000)`
 const child=spawn(process.execPath,['--input-type=module','-e',script,root],{stdio:['ignore','pipe','pipe']})
 t.after(()=>{child.kill('SIGKILL');rmSync(root,{recursive:true,force:true})})
 await new Promise<void>((resolve,reject)=>{let output='';child.stdout.on('data',d=>{output+=d;if(output.includes('READY'))resolve()});child.once('error',reject);child.once('exit',c=>reject(Error('child exited '+c)))})
 let second:Application|undefined
 try{assert.throws(()=>{second=new Application(root,options)},{code:'WORKSPACE_BUSY'})}finally{second?.close()}
 const exited=once(child,'exit');child.kill('SIGKILL');await exited
 const recovered=new Application(root,options);recovered.close()
})
test('failed application construction releases ownership',()=>{
 const root=mkdtempSync(join(tmpdir(),'runtime-init-'))
 try{
  assert.throws(()=>new Application(root,{...options,get agent(){throw Error('init failure')}}))
  const app=new Application(root,options);app.close()
 }finally{rmSync(root,{recursive:true,force:true})}
})

test('alternate roots cannot bypass ownership of shared knowledge or project data',()=>{
 const root=mkdtempSync(join(tmpdir(),'runtime-roots-'))
 const a=join(root,'a'),b=join(root,'b'),kbRoot=join(root,'knowledge'),projectRoot=join(root,'projects')
 const first=new Application(a,{...options,kbRoot,projectRoot})
 try{
  assert.throws(()=>new Application(b,{...options,kbRoot,projectRoot:join(root,'other-projects')}),{code:'WORKSPACE_BUSY'})
  assert.throws(()=>new Application(b,{...options,kbRoot:join(root,'other-kb'),projectRoot}),{code:'WORKSPACE_BUSY'})
 }finally{first.close()}
 const next=new Application(b,{...options,kbRoot,projectRoot});next.close();rmSync(root,{recursive:true,force:true})
})
