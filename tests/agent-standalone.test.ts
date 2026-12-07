import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {spawnSync} from 'node:child_process'

test('a standalone AgentRunner remains alive while another worker owns its running task',t=>{
 const root=mkdtempSync(join(tmpdir(),'agent-standalone-'));t.after(()=>rmSync(root,{recursive:true,force:true}))
 const dispatcher=join(root,'dispatch.mjs'),stateFile=join(root,'state.json'),resultFile=join(root,'result.txt')
 const script=`#!/usr/bin/env node
import {writeFileSync,readFileSync} from 'node:fs';
const stateFile=${JSON.stringify(stateFile)},resultFile=${JSON.stringify(resultFile)},command=process.argv[2];
if(command==='submit'){writeFileSync(stateFile,JSON.stringify({id:'external-task',status:'running',worker_pid:${process.pid},started:Date.now(),exit_code:null,result_path:resultFile}));console.log(JSON.stringify({id:'external-task'}))}
else if(command==='work')console.log(JSON.stringify({tasks:[]}));
else if(command==='show'){const s=JSON.parse(readFileSync(stateFile,'utf8'));if(Date.now()-s.started>800){s.status='completed';s.exit_code=0;s.session_id='external-session';writeFileSync(resultFile,'外部工作者的结果')}console.log(JSON.stringify(s))}
else if(command==='cancel')console.log(JSON.stringify({status:'cancelled'}));
`
 writeFileSync(dispatcher,script,{mode:0o700})
 const entry=join(root,'client.mjs');writeFileSync(entry,`import {DshAgent} from ${JSON.stringify(pathToFileURL(resolve('src/host/agent.ts')).href)};const result=await new DshAgent(${JSON.stringify(root)},{dispatcher:${JSON.stringify(dispatcher)},timeout:5}).run('独立进程等待');console.log(JSON.stringify(result))`)
 const child=spawnSync(process.execPath,[entry],{encoding:'utf8',timeout:10000})
 assert.equal(child.status,0,child.stderr);const result=JSON.parse(child.stdout);assert.equal(result.taskId,'external-task');assert.equal(result.text,'外部工作者的结果');assert.equal(result.sessionId,'external-session')
})
