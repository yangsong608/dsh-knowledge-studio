import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {Sources} from '../src/host/source.ts'
test('GitHub skill knowledge freezes README and SKILL.md at one commit and retains omissions',async t=>{
 const root=mkdtempSync(join(tmpdir(),'studio-skill-source-'));t.after(()=>rmSync(root,{recursive:true,force:true}));const commit='a'.repeat(40),calls:string[]=[]
 const fetcher:any=async(raw:string)=>{calls.push(raw);const path=new URL(raw).pathname;let data:any
  if(path==='/repos/example/drama')data={default_branch:'main',license:{spdx_id:'MIT'}}
  else if(path.includes('/commits/'))data={sha:commit}
  else if(path.endsWith('/readme'))data={encoding:'base64',content:Buffer.from('# Short Drama\nGenerate a screenplay.').toString('base64'),path:'README.md'}
  else if(path.includes('/git/trees/'))data={tree:[{path:'skills/director/SKILL.md',type:'blob',size:100,sha:'blob1'}]}
  else if(path.includes('/contents/'))data={encoding:'base64',content:Buffer.from('# Director\nMaintain prop continuity; one observable action per shot.').toString('base64'),sha:'blob1'}
  else throw Error('unexpected request')
  return new Response(JSON.stringify(data))
 }
 const sources=new Sources(root,[root],fetcher),manifest=await sources.snapshot({type:'github',url:'https://github.com/example/drama',includeSkills:true},'alpha'),value=sources.read(manifest.id,'alpha')
 assert.match(value.text,/Maintain prop continuity/);assert.equal(value.manifest.meta.skillFiles[0].sha,'blob1');assert.equal(value.manifest.resolvedRevision,commit);assert.ok(calls.some(u=>u.includes('/contents/skills/director/SKILL.md?ref='+commit)));assert.throws(()=>sources.read(manifest.id,'other'),{code:'EVIDENCE_NOT_AUTHORIZED'})
 assert.equal((await sources.snapshot({type:'github',url:'https://github.com/example/drama',includeSkills:true},'alpha')).id,manifest.id)
 sources.stop()
})

test('a product direction snapshots relevant skills ahead of unrelated alphabetic entries',async t=>{
 const root=mkdtempSync(join(tmpdir(),'studio-focused-skills-'));t.after(()=>rmSync(root,{recursive:true,force:true}));const commit='b'.repeat(40)
 const paths=['a/ab-test','a/advertisement','a/attribution','a/awareness','pm-execution/skills/user-stories','pm-execution/skills/create-prd'].map(p=>p+'/SKILL.md')
 const fetcher:any=async(raw:string)=>{const u=new URL(raw),p=u.pathname;let data:any
 if(p==='/repos/example/product')data={default_branch:'main'}
 else if(p.includes('/commits/'))data={sha:commit}
 else if(p.endsWith('/readme'))data={path:'README.md',encoding:'base64',content:Buffer.from('Product skills index').toString('base64')}
 else if(p.includes('/git/trees/'))data={tree:paths.map(path=>({type:'blob',path,size:100,sha:'test-'+path}))}
 else if(p.includes('/contents/')){assert.equal(u.searchParams.get('ref'),commit);data={encoding:'base64',content:Buffer.from(p).toString('base64')}}
 else throw Error('unexpected')
 return new Response(JSON.stringify(data))}
 const sources=new Sources(root,[root],fetcher);t.after(()=>sources.stop());const m=await sources.snapshot({type:'github',url:'https://github.com/example/product',includeSkills:true,directions:['产品需求确认 skill']},'alpha'),saved=sources.read(m.id,'alpha')
 assert.equal(saved.manifest.meta.skillFiles.length,4);assert.ok(saved.manifest.meta.skillFiles.slice(0,2).every((f:any)=>/create-prd|user-stories/.test(f.path)));assert.match(saved.text,/pm-execution\/skills\/user-stories/);assert.equal(saved.manifest.meta.skillSelection.strategy,'direction-ranked')
})
