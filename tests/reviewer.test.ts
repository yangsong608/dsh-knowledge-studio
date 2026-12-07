import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync,writeFileSync,mkdirSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {IsolatedReviewer} from '../src/host/reviewer.ts'
async function waitFor(check:()=>boolean,timeout=2000){const end=Date.now()+timeout;while(!check()){if(Date.now()>end)throw new Error('timed out waiting for condition');await new Promise(resolve=>setTimeout(resolve,10))}}
test('stop prevents new probes and leaves isolation unverified',async t=>{
 const root=mkdtempSync(join(tmpdir(),'studio-review-stop-'));t.after(()=>rmSync(root,{recursive:true,force:true}));let calls=0
 const reviewer=new IsolatedReviewer(root,{run:async()=>{calls++;return{taskId:'task-'+calls,sessionId:'session-'+calls,text:'{}'}}})
 reviewer.stop()
 await assert.rejects(()=>reviewer.probe(),{code:'AGENT_CANCELLED'})
 assert.equal(calls,0)
 assert.equal(reviewer.status().isolationVerified,false)
})
test('stop aborts an in-flight isolation probe through the lifecycle signal',async t=>{
 const root=mkdtempSync(join(tmpdir(),'studio-review-probe-stop-'));t.after(()=>rmSync(root,{recursive:true,force:true}));let started=false
 const runner={run:async(_task:string,options?:{signal?:AbortSignal})=>{
  started=true;const signal=options?.signal
  return await new Promise<any>((_resolve,reject)=>{
   if(!signal)return setTimeout(()=>{const error:any=new Error('missing lifecycle signal');error.code='NO_SIGNAL';reject(error)},100)
   if(signal.aborted)return reject(Object.assign(new Error('aborted'),{code:'AGENT_CANCELLED'}))
   signal.addEventListener('abort',()=>reject(Object.assign(new Error('aborted'),{code:'AGENT_CANCELLED'})),{once:true})
  })
 }}
 const reviewer=new IsolatedReviewer(root,runner)
 const pending=reviewer.probe()
 await waitFor(()=>started)
 reviewer.stop()
 await assert.rejects(pending,{code:'AGENT_CANCELLED'})
 assert.equal(reviewer.status().isolationVerified,false)
})
test('stop aborts an active review instead of letting it finish',async t=>{
 const root=mkdtempSync(join(tmpdir(),'studio-review-review-stop-'));t.after(()=>rmSync(root,{recursive:true,force:true}));const events=join(root,'events.jsonl');writeFileSync(events,'{"type":"final"}\n');let i=0,reviewStarted=false
 const runner={run:async(_task:string,options?:{signal?:AbortSignal})=>{
  i++
  if(i<=2)return{taskId:'task-'+i,sessionId:'session-'+i,text:i===1?'ACK':'{"inheritedSentinel":null}',eventsPath:events}
  reviewStarted=true;const signal=options?.signal
  return await new Promise<any>((_resolve,reject)=>{
   if(!signal)return setTimeout(()=>{const error:any=new Error('missing lifecycle signal');error.code='NO_SIGNAL';reject(error)},100)
   signal.addEventListener('abort',()=>reject(Object.assign(new Error('aborted'),{code:'AGENT_CANCELLED'})),{once:true})
  })
 }}
 const reviewer=new IsolatedReviewer(root,runner);await reviewer.probe()
 const pending=reviewer.review({designImage:'/design.png',actualImage:'/actual.png'})
 await waitFor(()=>reviewStarted)
 reviewer.stop()
 await assert.rejects(pending,{code:'AGENT_CANCELLED'})
})
test('the same image path cannot satisfy the two independent image evidence slots',async t=>{
 const root=mkdtempSync(join(tmpdir(),'studio-review-same-'));t.after(()=>rmSync(root,{recursive:true,force:true}));const events=join(root,'events.jsonl');writeFileSync(events,'{"type":"final"}\n');let i=0
 const runner={run:async()=>{i++;if(i<=2)return{taskId:'task-'+i,sessionId:'session-'+i,text:i===1?'ACK':'{"inheritedSentinel":null}',eventsPath:events};throw new Error('the model must not be called for indistinguishable paths')}}
 const reviewer=new IsolatedReviewer(root,runner);await reviewer.probe()
 const result=await reviewer.review({designImage:'/same/../design.png',actualImage:'/design.png'})
 assert.equal(result.stage,'unavailable')
 assert.equal(result.reason,'visual_evidence_not_distinct')
 assert.equal(i,2)
})
test('review isolation requires distinct real sessions, no reviewer tools and absence of the generator sentinel',async t=>{
 const root=mkdtempSync(join(tmpdir(),'studio-review-'));t.after(()=>rmSync(root,{recursive:true,force:true}));const events=join(root,'events.jsonl');writeFileSync(events,'{"type":"final"}\n');let i=0
 const runner={run:async()=>({taskId:'task-'+(++i),sessionId:i===1?'generator':'reviewer',text:i===1?'ack':'{"inheritedSentinel":null}',eventsPath:events})}
 const r=new IsolatedReviewer(root,runner);await r.probe();assert.equal(r.status().isolationVerified,true)
 const bad=new IsolatedReviewer(root,{run:async()=>({taskId:'same',sessionId:'same',text:'{"inheritedSentinel":null}',eventsPath:events})});await assert.rejects(()=>bad.probe(),/ISOLATION_PROBE_FAILED/);assert.equal(bad.status().isolationVerified,false)
})
test('review refuses failed image reads even when both read calls were attempted',async t=>{
 const root=mkdtempSync(join(tmpdir(),'studio-review-read-'));t.after(()=>rmSync(root,{recursive:true,force:true}));const events=join(root,'events.jsonl');writeFileSync(events,'{"type":"final"}\n');let i=0
 const runner={run:async()=>{i++;if(i<3)return{taskId:'task-'+i,sessionId:'session-'+i,text:i===1?'ACK':'{"inheritedSentinel":null}',eventsPath:events};writeFileSync(events,[{type:'tool_call',callId:'a',tool:'read',input:{file_path:'/design.png'}},{type:'tool_result',callId:'a',status:'failed',result:'not found'},{type:'tool_call',callId:'b',tool:'read',input:{file_path:'/actual.png'}},{type:'tool_result',callId:'b',status:'completed',result:'image'}].map(x=>JSON.stringify(x)).join('\n'));return{taskId:'task-3',sessionId:'session-3',text:JSON.stringify({items:[{id:'design-visual-match',status:'pass',reason:'same'},{id:'business-semantic',status:'pass',reason:'same'}]}),eventsPath:events}}}
 const reviewer=new IsolatedReviewer(root,runner);await reviewer.probe();assert.equal((await reviewer.review({designImage:'/design.png',actualImage:'/actual.png'})).stage,'unavailable')
})
test('review accepts successful read_image calls for exactly the approved pair',async t=>{
 const root=mkdtempSync(join(tmpdir(),'studio-review-image-'));t.after(()=>rmSync(root,{recursive:true,force:true}));const events=join(root,'events.jsonl');writeFileSync(events,'{"type":"final"}\n');let i=0
 const runner={run:async()=>{i++;if(i<3)return{taskId:'task-'+i,sessionId:'session-'+i,text:i===1?'ACK':'{"inheritedSentinel":null}',eventsPath:events};writeFileSync(events,['/design.png','/actual.png'].flatMap((file_path,j)=>[{type:'tool_call',callId:String(j),tool:'read_image',input:{file_path}},{type:'tool_result',callId:String(j),status:'completed',result:'image/png'}]).map(e=>JSON.stringify(e)).join('\n'));return{taskId:'task-3',sessionId:'session-3',text:JSON.stringify({items:[{id:'design-visual-match',status:'pass',reason:'compared approved images'},{id:'business-semantic',status:'pass',reason:'reviewed supplied evidence'}]}),eventsPath:events}}}
 const reviewer=new IsolatedReviewer(root,runner);await reviewer.probe();assert.equal((await reviewer.review({designImage:'/design.png',actualImage:'/actual.png'})).stage,'completed')
})
