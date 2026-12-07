import {test,type TestContext} from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import type {AddressInfo} from 'node:net'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {DatabaseSync} from 'node:sqlite'
import {
  buildH3Timeline,
  ComfyProvider,
  comfyRequest,
  getH3Workflow,
  listH3Workflows,
  mapH3Inputs,
  type H3Workflow,
} from '../src/host/comfyui-provider.ts'
import {createVideoProvider,videoConfig} from '../src/host/video-provider.ts'
import {StudioSettings,normalizeSettings,createDefaultSettings} from '../src/host/settings.ts'

const KEY='test-h3-token'
process.env.STUDIO_H3_TEST_KEY=KEY

const timelineInputs={
  timeline_data:{type:'json',required:true},
  total_frames:{type:'integer',required:true},
  width:{type:'integer',required:true},
  height:{type:'integer',required:true},
  frame_rate:{type:'number',required:true},
  ref_max_size:{type:'integer',required:false},
  steps:{type:'integer',required:false},
  seed:{type:'integer',required:false},
  global_prompt:{type:'text',required:false},
  task_type:{type:'text',required:false},
}
const workflows:Record<string,any>={
  'e12-timeline':{
    slug:'e12-timeline',name:'H3 整集时间线（E12）',kind:'video',
    description:'分镜时间线',inputs:timelineInputs,
    output:{node:'8',key:'',exts:['mp4','webm','gif']},
  },
  'simple-prompt':{
    slug:'simple-prompt',name:'简单提示词工作流',kind:'video',description:'',
    inputs:{prompt:{type:'text',required:true},seconds:{type:'number',required:true}},
    output:{node:'9',key:'',exts:['mp4']},
  },
  'unknown-input':{
    slug:'unknown-input',name:'含未知必填输入',kind:'video',description:'',
    inputs:{prompt:{type:'text',required:true},motion_strength:{type:'number',required:true}},
    output:{node:'9',key:'',exts:['mp4']},
  },
  'critical-optional':{
    slug:'critical-optional',name:'含未映射关键可选项',kind:'video',description:'',
    inputs:{prompt:{type:'text',required:true},duration_ms:{type:'integer',required:false}},
    output:{node:'9',key:'',exts:['mp4']},
  },
  'no-prompt':{
    slug:'no-prompt',name:'无提示词映射',kind:'video',description:'',
    inputs:{seed:{type:'integer',required:false}},
    output:{node:'9',key:'',exts:['mp4']},
  },
  'image-required':{
    slug:'image-required',name:'需要参考图',kind:'video',description:'',
    inputs:{prompt:{type:'text',required:true},reference_image:{type:'image',required:true}},
    output:{node:'9',key:'',exts:['mp4']},
  },
}

function json(res:any,status:number,value:unknown){
  const body=Buffer.from(JSON.stringify(value))
  res.writeHead(status,{'content-type':'application/json','content-length':body.length})
  res.end(body)
}

interface GatewayFixture{
  base:string
  calls:{method:string;path:string;auth:string|undefined;body:any}[]
  fileAuth:string|undefined
  redirectTo(url:string):void
}

async function gateway(t:TestContext):Promise<GatewayFixture>{
  const calls:GatewayFixture['calls']=[]
  let fileAuth:string|undefined,redirectTarget='http://127.0.0.1:1/steal'
  const server=createServer((req,res)=>{
    const bodyChunks:Buffer[]=[]
    req.on('data',chunk=>bodyChunks.push(Buffer.from(chunk)))
    req.on('end',()=>{
      const path=req.url||'/'
      const parsed=new URL(path,'http://gateway.test')
      let body:any
      if(bodyChunks.length)try{body=JSON.parse(Buffer.concat(bodyChunks).toString())}catch{body=Buffer.concat(bodyChunks).toString()}
      calls.push({method:req.method||'',path:parsed.pathname,auth:req.headers.authorization,body})
      if(parsed.pathname==='/health')return json(res,200,{ok:true,service:'huobao-h3-gateway',version:'test-1'})
      if(parsed.pathname==='/redirect'){res.writeHead(302,{location:redirectTarget});res.end();return}
      if(parsed.pathname.startsWith('/files/')){
        fileAuth=req.headers.authorization
        res.writeHead(200,{'content-type':'video/mp4'})
        res.end(Buffer.from('h3-signed-video-bytes'))
        return
      }
      if(req.headers.authorization!==`Bearer ${KEY}`)return json(res,401,{error:{code:'unauthorized'}})
      if(parsed.pathname==='/v1/workflows'&&req.method==='GET'){
        return json(res,200,{object:'list',data:Object.values(workflows)})
      }
      if(parsed.pathname.startsWith('/v1/workflows/')&&req.method==='GET'){
        const slug=decodeURIComponent(parsed.pathname.slice('/v1/workflows/'.length))
        if(!workflows[slug])return json(res,404,{error:{code:'not_found'}})
        return json(res,200,{object:'workflow',data:workflows[slug]})
      }
      if(parsed.pathname==='/v1/jobs'&&req.method==='POST'){
        const slug=String(body?.workflow||'')
        if(!workflows[slug])return json(res,404,{error:{code:'not_found'}})
        return json(res,200,{job_id:'job-ok',id:'job-ok',status:'queued',workflow:slug})
      }
      if(parsed.pathname==='/v1/jobs/job-ok'&&req.method==='GET'){
        return json(res,200,{job_id:'job-ok',status:'succeeded',file_url:`http://127.0.0.1:${(server.address() as AddressInfo).port}/files/out.mp4?expires=1&sig=x`})
      }
      if(parsed.pathname==='/v1/jobs/job-evil'&&req.method==='GET'){
        return json(res,200,{job_id:'job-evil',status:'succeeded',file_url:'https://evil.example/video.mp4'})
      }
      if(parsed.pathname==='/v1/jobs/job-running'&&req.method==='GET'){
        return json(res,200,{job_id:'job-running',status:'processing'})
      }
      return json(res,404,{error:{code:'not_found'}})
    })
  })
  await new Promise<void>(resolve=>server.listen(0,'127.0.0.1',resolve))
  t.after(()=>{server.closeAllConnections();server.close()})
  return {base:`http://127.0.0.1:${(server.address() as AddressInfo).port}`,calls,get fileAuth(){return fileAuth},redirectTo(url:string){redirectTarget=url}}
}

function config(base:string,overrides:Record<string,unknown>={}){
  return videoConfig({provider:'comfyui',mode:'h3',baseUrl:base,apiKeyEnv:'STUDIO_H3_TEST_KEY',workflowSlug:'e12-timeline',allowInsecureHttp:true,...overrides})
}
const shot={id:'shot-1',seconds:5,prompt:'Father keeps the light on',dialogue:'Home',start:'night',end:'door opens'}

test('H3 settings mode needs no workflow JSON or node bindings and keeps insecure HTTP off by default',async t=>{
  const root=mkdtempSync(join(tmpdir(),'studio-h3-settings-')),db=new DatabaseSync(join(root,'state.db'))
  t.after(()=>{db.close();rmSync(root,{recursive:true,force:true})})
  const settings=new StudioSettings({db,root})
  const saved=await settings.call('studio.settings.save',{expectedRevision:0,settings:{video:{provider:'comfyui',mode:'h3',baseUrl:'http://gateway.test:8192',apiKeyEnv:'STUDIO_H3_TEST_KEY',workflowSlug:'e12-timeline'}}})
  assert.equal(saved.video.configured,true)
  assert.equal(saved.video.mode,'h3')
  assert.equal(saved.video.workflowSlug,'e12-timeline')
  assert.equal(saved.video.allowInsecureHttp,false)
  assert.equal(saved.video.workflow,undefined)
  assert.equal(saved.video.bindings,undefined)
  const parsed=normalizeSettings({video:{provider:'comfyui',mode:'h3',baseUrl:'http://gateway.test:8192',apiKeyEnv:'STUDIO_H3_TEST_KEY',workflowSlug:'e12-timeline',allowInsecureHttp:true}},createDefaultSettings())
  assert.equal(parsed.video.allowInsecureHttp,true)
  assert.throws(()=>normalizeSettings({video:{provider:'comfyui',mode:'h3',baseUrl:'http://gateway.test:8192',apiKeyEnv:'STUDIO_H3_TEST_KEY'}},createDefaultSettings()),{code:'COMFY_H3_WORKFLOW_REQUIRED'})
  assert.throws(()=>normalizeSettings({video:{provider:'comfyui',mode:'native',baseUrl:'http://gateway.test:8192',model:'x',allowInsecureHttp:'yes'}},createDefaultSettings()),{code:'INVALID_SETTINGS'})
})

test('H3 read-only inspection lists remote workflows and inputs without creating a job',async t=>{
  const mock=await gateway(t)
  const root=mkdtempSync(join(tmpdir(),'studio-h3-inspect-')),db=new DatabaseSync(join(root,'state.db'))
  t.after(()=>{db.close();rmSync(root,{recursive:true,force:true})})
  const settings=new StudioSettings({db,root})
  const result=await settings.call('studio.settings.comfy.inspect',{mode:'h3',baseUrl:mock.base,apiKeyEnv:'STUDIO_H3_TEST_KEY',workflowSlug:'e12-timeline',allowInsecureHttp:true})
  assert.equal(result.mode,'h3')
  assert.equal(result.service,'huobao-h3-gateway')
  assert.equal(result.workflows.find((w:any)=>w.slug==='e12-timeline').inputs.timeline_data.type,'json')
  assert.equal(result.selected.slug,'e12-timeline')
  assert.equal(mock.calls.some(call=>call.method==='POST'),false)
  assert.equal(mock.calls.some(call=>call.path==='/v1/jobs'),false)
  assert.equal(mock.calls.some(call=>call.path==='/v1/workflows'),true)
  const stale=await settings.call('studio.settings.comfy.inspect',{mode:'h3',baseUrl:mock.base,apiKeyEnv:'STUDIO_H3_TEST_KEY',workflowSlug:'missing',allowInsecureHttp:true})
  assert.equal(stale.selected,null)
  assert.equal(stale.workflows.find((w:any)=>w.slug==='e12-timeline').slug,'e12-timeline')
  assert.equal(stale.diagnostics.some((line:string)=>line.includes('不存在或已停用')),true)
  assert.equal(mock.calls.some(call=>call.method==='POST'),false)
})

test('H3 submit maps only declared inputs and builds a real timeline, then polls and downloads signed media without Bearer',async t=>{
  const mock=await gateway(t),provider=createVideoProvider(config(mock.base)),signal=new AbortController().signal
  const id=await provider.submit(shot,'9:16',signal)
  assert.equal(id,'job-ok')
  const post=mock.calls.find(call=>call.method==='POST'&&call.path==='/v1/jobs')
  assert.ok(post)
  assert.equal(post!.auth,`Bearer ${KEY}`)
  assert.equal(post!.body.workflow,'e12-timeline')
  const inputs=post!.body.inputs
  for(const name of Object.keys(inputs))assert.ok(Object.hasOwn(timelineInputs,name),'undeclared input sent: '+name)
  assert.equal(inputs.total_frames,124)
  assert.equal(inputs.width,576)
  assert.equal(inputs.height,1024)
  assert.equal(inputs.frame_rate,24)
  assert.ok(Number.isInteger(inputs.seed)&&inputs.seed>=0)
  assert.equal(typeof inputs.timeline_data,'object')
  assert.match(inputs.timeline_data.segments[0].prompt,/Father keeps the light on/)
  assert.doesNotMatch(inputs.timeline_data.segments[0].prompt,/Natural synchronized sound, no text/)
  assert.equal(inputs.timeline_data.width,576)
  assert.equal(inputs.timeline_data.height,1024)
  assert.equal(inputs.timeline_data.totalFrames,124)
  assert.equal(Object.hasOwn(inputs,'steps'),false)
  assert.equal(Object.hasOwn(inputs,'ref_max_size'),false)
  assert.equal(mock.calls.filter(call=>call.path==='/v1/workflows/e12-timeline').length,1)
  const completed=await provider.poll(id,signal)
  assert.equal(completed.status,'completed')
  assert.match(completed.url!,/\/files\/out\.mp4/)
  const bytes=await (provider as any).download(completed.url!,signal)
  assert.equal(bytes.toString(),'h3-signed-video-bytes')
  assert.equal(mock.fileAuth,undefined)
  const poll=mock.calls.find(call=>call.method==='GET'&&call.path==='/v1/jobs/job-ok')
  assert.equal(poll!.auth,`Bearer ${KEY}`)
})

test('H3 mapping refuses unsupported critical inputs before any POST and keeps all supported semantics',async t=>{
  const mock=await gateway(t),signal=new AbortController().signal
  const unknown=createVideoProvider(config(mock.base,{workflowSlug:'unknown-input'}))
  await assert.rejects(unknown.submit(shot,'16:9',signal),(error:any)=>error.code==='COMFY_H3_INPUT_UNSUPPORTED'&&error.details.message.includes('motion_strength'))
  const critical=createVideoProvider(config(mock.base,{workflowSlug:'critical-optional'}))
  await assert.rejects(critical.submit(shot,'16:9',signal),(error:any)=>error.code==='COMFY_H3_INPUT_UNSUPPORTED'&&error.details.message.includes('duration_ms'))
  const image=createVideoProvider(config(mock.base,{workflowSlug:'image-required'}))
  await assert.rejects(image.submit(shot,'16:9',signal),(error:any)=>error.code==='COMFY_H3_INPUT_UNSUPPORTED'&&error.details.message.includes('reference_image'))
  const noPrompt=createVideoProvider(config(mock.base,{workflowSlug:'no-prompt'}))
  await assert.rejects(noPrompt.submit(shot,'16:9',signal),{code:'COMFY_H3_PROMPT_REQUIRED'})
  assert.equal(mock.calls.some(call=>call.method==='POST'),false)
})

test('H3 maps simple prompt workflows without sending extra inputs and supports multi-segment timelines',()=>{
  const simple:H3Workflow={slug:'simple-prompt',name:'simple',kind:'video',inputs:{prompt:{type:'text',required:true},seconds:{type:'number',required:true},aspect_ratio:{type:'text',required:true}},output:{node:'9',key:'',exts:['mp4']}}
  const mapped=mapH3Inputs(simple,shot,'16:9',24)
  assert.deepEqual(Object.keys(mapped.inputs).sort(),['aspect_ratio','prompt','seconds'])
  assert.equal(mapped.inputs.seconds,5)
  assert.match(String(mapped.inputs.prompt),/door opens/)
  const timeline=buildH3Timeline([
    {id:'shot-1',seconds:2,prompt:'first',start:'a',end:'b'},
    {id:'shot-2',seconds:3,prompt:'second',start:'b',end:'c'},
  ],{ratio:'16:9',fps:24})
  assert.equal(timeline.segments.length,2)
  assert.equal(timeline.segments[0].start,0)
  assert.equal(timeline.segments[0].length,56)
  assert.equal(timeline.segments[1].start,56)
  assert.equal(timeline.segments[1].length,73)
  assert.equal(timeline.totalFrames,129)
  assert.equal(timeline.width,1024)
  assert.equal(timeline.height,576)
  assert.match(timeline.segments[1].prompt,/second/)
  const camel=mapH3Inputs({slug:'camel-case',name:'camel',kind:'video',output:{node:'9',key:'',exts:['mp4']},inputs:{aspect_ratio:{type:'text',required:true},prompt:{type:'text',required:true},totalFrames:{type:'integer',required:true},frameRate:{type:'number',required:true},globalPrompt:{type:'text',required:false}}},shot,'16:9',24)
  assert.equal(camel.inputs.totalFrames,124)
  assert.equal(camel.inputs.frameRate,24)
  assert.match(String(camel.inputs.globalPrompt),/door opens/)
})

test('H3 rejects a signed URL from another origin and does not attach Bearer on media',async t=>{
  const mock=await gateway(t),provider=createVideoProvider(config(mock.base)),signal=new AbortController().signal
  await assert.rejects(provider.poll('job-evil',signal),{code:'COMFY_MEDIA_ORIGIN_DENIED'})
  await assert.rejects((provider as any).download('http://127.0.0.1:1/files/out.mp4',signal),(error:any)=>error.code==='COMFY_URL_INVALID'&&/网关源/.test(error.details.message))
  assert.equal(mock.calls.some(call=>call.path==='/files/out.mp4'),false)
})

test('shared H3/native transport rejects redirects instead of forwarding credentials',async t=>{
  const mock=await gateway(t),stolen:{auth:string|undefined}[]=[]
  const steal=createServer((req,res)=>{stolen.push({auth:req.headers.authorization});res.end('{}')})
  await new Promise<void>(resolve=>steal.listen(0,'127.0.0.1',resolve))
  t.after(()=>{steal.closeAllConnections();steal.close()})
  mock.redirectTo(`http://127.0.0.1:${(steal.address() as AddressInfo).port}/steal`)
  await assert.rejects(comfyRequest({baseUrl:mock.base,apiKeyEnv:'STUDIO_H3_TEST_KEY'},'redirect',{signal:AbortSignal.timeout(3000)}),{code:'COMFY_REDIRECT_DENIED'})
  assert.equal(mock.calls.filter(call=>call.path==='/redirect').length,1)
  assert.equal(stolen.length,0)
})

test('credentialed HTTP is denied off-loopback unless allowInsecureHttp is explicitly set',async t=>{
  const {networkInterfaces}=await import('node:os')
  const lan=Object.values(networkInterfaces()).flat().find(item=>item&&item.family==='IPv4'&&!item.internal)?.address
  if(!lan){t.skip('no non-loopback IPv4 address');return}
  const server=createServer((req,res)=>json(res,200,{ok:true,auth:req.headers.authorization??null}))
  await new Promise<void>(resolve=>server.listen(0,'0.0.0.0',resolve))
  t.after(()=>{server.closeAllConnections();server.close()})
  const base=`http://${lan}:${(server.address() as AddressInfo).port}`
  await assert.rejects(comfyRequest({baseUrl:base,apiKeyEnv:'STUDIO_H3_TEST_KEY'},'health',{signal:AbortSignal.timeout(3000)}),{code:'COMFY_TLS_REQUIRED'})
  const result=await comfyRequest({baseUrl:base,apiKeyEnv:'STUDIO_H3_TEST_KEY',allowInsecureHttp:true},'health',{signal:AbortSignal.timeout(3000)})
  assert.equal(result.auth,`Bearer ${KEY}`)
  const anon=await comfyRequest({baseUrl:base},'health',{signal:AbortSignal.timeout(3000)})
  assert.equal(anon.auth,null)
})

test('H3 submit keeps preflight, POST and poll on the provider transport',async()=>{
 const paths:string[]=[],transport:any=async(_config:any,path:string)=>{
  paths.push(path)
  if(path==='v1/workflows/e12-timeline')return{object:'workflow',data:workflows['e12-timeline']}
  if(path==='v1/jobs')return{job_id:'mock-job'}
  if(path==='v1/jobs/mock-job')return{job_id:'mock-job',status:'succeeded',file_url:'http://gateway.test:8192/files/out.mp4?expires=1&sig=x'}
  throw new Error('unexpected path '+path)
 }
 const provider=new ComfyProvider({mode:'h3',baseUrl:'http://gateway.test:8192',apiKeyEnv:'STUDIO_H3_TEST_KEY',workflowSlug:'e12-timeline',allowInsecureHttp:true,fps:24},transport)
 assert.equal(await provider.submit(shot,'16:9',new AbortController().signal),'mock-job')
 assert.deepEqual(paths,['v1/workflows/e12-timeline','v1/jobs'])
 assert.equal((await provider.poll('mock-job',new AbortController().signal)).status,'completed')
 assert.deepEqual(paths,['v1/workflows/e12-timeline','v1/jobs','v1/jobs/mock-job'])
})

test('H3 workflow list/detail parse the documented public shape and reject malformed data',async t=>{
  const mock=await gateway(t),signal=new AbortController().signal,options=config(mock.base)
  const listed=await listH3Workflows(options,signal)
  assert.equal(listed.length,Object.keys(workflows).length)
  const detail=await getH3Workflow(options,'e12-timeline',signal)
  assert.equal(detail.inputs.timeline_data!.required,true)
  await assert.rejects(getH3Workflow(options,'missing',signal),{code:'COMFY_H3_WORKFLOW_NOT_FOUND'})
})
