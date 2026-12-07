import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mapH3Inputs,type H3Workflow} from '../src/host/comfyui-provider.ts'
const shot={seconds:5,prompt:'Current scene',start:'Start',end:'End'}
const spec=(inputs:Record<string,any>,kind='video',exts=['mp4']):H3Workflow=>({slug:'test',name:'Test',kind,inputs,output:{node:'1',key:'videos',exts}})
const prompt={type:'text',required:true},seconds={type:'number',required:true},ratio={type:'text',required:true},integer={type:'integer',required:true}
test('H3 preflight refuses workflows that cannot control the frozen duration and canvas',()=>{
 for(const inputs of [{prompt},{prompt,seconds},{prompt,aspect_ratio:ratio}])assert.throws(()=>mapH3Inputs(spec(inputs),shot,'9:16'),{code:'COMFY_H3_INPUT_UNSUPPORTED'})
 assert.equal(mapH3Inputs(spec({prompt,seconds,aspect_ratio:ratio}),shot,'9:16').inputs.aspect_ratio,'9:16')
 assert.equal(mapH3Inputs(spec({prompt,frames:integer,fps:seconds,width:integer,height:integer}),shot,'9:16').inputs.frames,124)
 assert.equal(mapH3Inputs(spec({timeline_data:{type:'json',required:true}}),shot,'9:16').inputs.timeline_data instanceof Object,true)
})
test('H3 preflight rejects non-video and non-MP4 workflows',()=>{
 for(const workflow of [spec({prompt,seconds,aspect_ratio:ratio},'image'),spec({prompt,seconds,aspect_ratio:ratio},'video',['webm'])])assert.throws(()=>mapH3Inputs(workflow,shot,'9:16'),{code:'COMFY_H3_WORKFLOW_UNSUPPORTED'})
})
