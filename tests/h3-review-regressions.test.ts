import {test} from 'node:test'
import assert from 'node:assert/strict'
import {ComfyProvider,buildH3Timeline,getH3Workflow,mapH3Inputs,type H3Workflow} from '../src/host/comfyui-provider.ts'
import {normalizeSettings,createDefaultSettings} from '../src/host/settings.ts'
import {videoConfig} from '../src/host/video-provider.ts'
const workflow:H3Workflow={slug:'e12-timeline',name:'Timeline',kind:'video',inputs:{timeline_data:{type:'json',required:true}},output:{node:'8',key:'videos',exts:['mp4']}}
const config={mode:'h3' as const,baseUrl:'http://127.0.0.1:8192',workflowSlug:'e12-timeline'}
test('H3 polling requires exact task and workflow identity',async()=>{
 for(const data of [{status:'succeeded'},{job_id:'other',status:'queued'},{job_id:'requested',id:'other',status:'queued'},{job_id:'requested',workflow:'other',status:'queued'}]){
  const provider=new ComfyProvider(config,(async()=>data) as any)
  await assert.rejects(provider.poll('requested',AbortSignal.timeout(1000)),{code:'COMFY_H3_RESPONSE_INVALID'})
 }
 const provider=new ComfyProvider(config,(async()=>({id:'requested',workflow:'e12-timeline',status:'processing'})) as any)
 assert.equal((await provider.poll('requested',AbortSignal.timeout(1000))).status,'running')
})
test('H3 blank primary prompt cannot fall back to example or auxiliary state text',()=>{
 for(const prompt of ['', '   ']){
  assert.throws(()=>mapH3Inputs(workflow,{seconds:5,prompt,start:'nonempty'},'9:16'),{code:'COMFY_H3_PROMPT_REQUIRED'})
  assert.throws(()=>buildH3Timeline([{seconds:5,prompt}],{ratio:'9:16'}),{code:'COMFY_H3_PROMPT_REQUIRED'})
 }
})
test('H3 segment offsets and total frames follow the model grid at 24fps',()=>{
 const timeline=buildH3Timeline([{seconds:2,prompt:'first'},{seconds:5,prompt:'second'}],{ratio:'9:16'})
 assert.equal(timeline.segments[0].length,56);assert.equal(timeline.segments[1].length,124)
 assert.equal(timeline.segments[1].start,56);assert.equal(timeline.totalFrames,180)
 for(const segment of timeline.segments)assert.equal((segment.length-5)%17,0)
 assert.throws(()=>buildH3Timeline([{seconds:5,prompt:'scene'}],{ratio:'9:16',fps:30}),{code:'COMFY_H3_TIMELINE_INVALID'})
})
test('H3 workflow schema requires explicit valid kind',async()=>{
 for(const kind of [undefined,'unknown'])await assert.rejects(getH3Workflow(config,'e12-timeline',AbortSignal.timeout(1000),(async()=>({object:'workflow',data:{...workflow,kind}})) as any),{code:'COMFY_H3_RESPONSE_INVALID'})
})
test('native fps cannot leak through H3 mode switching or direct provider configuration',()=>{
 process.env.STUDIO_H3_FPS_TEST='fake-key'
 try{
  const base=createDefaultSettings();base.video={provider:'comfyui',baseUrl:config.baseUrl,model:'native',apiKeyEnv:'STUDIO_H3_FPS_TEST',mode:'native',fps:30}
  const saved=normalizeSettings({video:{mode:'h3',workflowSlug:'e12-timeline'}},base)
  assert.equal(saved.video.fps,24)
  assert.equal(videoConfig({...saved.video,fps:30}).fps,24)
 }finally{delete process.env.STUDIO_H3_FPS_TEST}
})
