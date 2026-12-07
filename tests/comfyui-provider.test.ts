import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {ComfyProvider,comfyRequest,validateWorkflow} from '../src/host/comfyui-provider.ts'
import {videoConfig,createVideoProvider} from '../src/host/video-provider.ts'
import {normalizeSettings,createDefaultSettings} from '../src/host/settings.ts'
const workflow={a:{class_type:'CLIPTextEncode',inputs:{text:'old'}},b:{class_type:'EmptyVideo',inputs:{length:1,width:1}},c:{class_type:'SaveVideo',inputs:{images:['b',0]}}}
test('ComfyUI submits mapped shot values, polls the original ID and downloads same-origin MP4 bytes',async t=>{
 const calls:any[]=[];const server=createServer((req,res)=>{let body='';req.on('data',c=>body+=c);req.on('end',()=>{calls.push({url:req.url,body:body?JSON.parse(body):undefined});res.setHeader('content-type','application/json');if(req.url==='/prompt')res.end(JSON.stringify({prompt_id:'real-protocol-id'}));else if(req.url==='/history/real-protocol-id')res.end(JSON.stringify({'real-protocol-id':{status:{completed:true},outputs:{c:{videos:[{filename:'shot.mp4',subfolder:'video',type:'output'}]}}}}));else if(req.url?.startsWith('/view?'))res.end(Buffer.from('fixture-protocol-bytes'));else{res.statusCode=404;res.end('{}')}})});await new Promise<void>(resolve=>server.listen(0,'127.0.0.1',resolve));t.after(()=>{server.closeAllConnections();server.close()})
 const config={provider:'comfyui',baseUrl:'http://127.0.0.1:'+(server.address() as any).port,model:'reviewed-workflow',apiKeyEnv:'',workflow,bindings:{prompt:'a/text',frames:'b/length',width:'b/width'},fps:24};const provider=createVideoProvider(videoConfig(config));const signal=new AbortController().signal
 const id=await provider.submit({prompt:'Father keeps the light on',dialogue:'Home',start:'night',end:'door opens',seconds:5},'9:16',signal)
 assert.equal(id,'real-protocol-id');const result=await provider.poll(id,signal);assert.equal(result.status,'completed');assert.match(result.url!,/\/view\?/)
 const bytes=await (provider as ComfyProvider).download(result.url!,signal);assert.equal(bytes.toString(),'fixture-protocol-bytes')
 assert.match(calls[0].body.prompt.a.inputs.text,/Father keeps the light on/);assert.equal(calls[0].body.prompt.b.inputs.length,121);assert.equal(calls[0].body.prompt.b.inputs.width,432);assert.equal(workflow.a.inputs.text,'old')
 await assert.rejects((provider as ComfyProvider).download('http://localhost:1/view',signal),{code:'COMFY_URL_INVALID'})
})
test('ComfyUI rejects missing bindings, non-video output and metadata targets',async()=>{
 const signal=new AbortController().signal
 assert.throws(()=>validateWorkflow({nodes:[]}),{code:'COMFY_WORKFLOW_INVALID'})
 await assert.rejects(new ComfyProvider({baseUrl:'http://localhost:8188',workflow}).submit({seconds:5},'9:16',signal),{code:'COMFY_PROMPT_BINDING_REQUIRED'})
 const provider=new ComfyProvider({baseUrl:'http://localhost:8188',workflow,bindings:{prompt:'a/text'}},async()=>({id:{status:{completed:true},outputs:{x:{images:[{filename:'image.png',subfolder:'',type:'output'}]}}}}))
 await assert.rejects(provider.poll('id',signal),{code:'COMFY_VIDEO_OUTPUT_MISSING'})
 await assert.rejects(comfyRequest({baseUrl:'http://169.254.169.254'},'/view',{signal}),{code:'COMFY_URL_INVALID'})
})
test('ComfyUI workflow and bindings persist in validated settings without requiring an API secret',()=>{
 const config=normalizeSettings({video:{provider:'comfyui',baseUrl:'http://127.0.0.1:8188',model:'local-video',workflow,bindings:{prompt:'a/text'},fps:24}},createDefaultSettings())
 assert.equal(config.video.workflow!.a.inputs.text,'old');assert.equal(videoConfig(config.video).provider,'comfyui')
 assert.throws(()=>normalizeSettings({video:{provider:'unknown',baseUrl:'http://localhost:8188',model:'x'}}),{code:'INVALID_SETTINGS'})
 assert.throws(()=>normalizeSettings({video:{provider:'comfyui',baseUrl:'http://localhost:8188',model:'x',bindings:{prompt:'../../bad'}}}),{code:'COMFY_BINDING_INVALID'})
})

test('ComfyUI rejects mapped metadata, full IPv6 link-local ranges and URL credentials before connecting',async()=>{
 const signal=AbortSignal.timeout(2000)
 for(const host of ['[::ffff:169.254.169.254]','[::ffff:a9fe:a9fe]','[fe90::1]','[fea0::1]'])await assert.rejects(comfyRequest({baseUrl:'http://'+host},'/view',{signal}),{code:'COMFY_URL_INVALID'})
 await assert.rejects(comfyRequest({baseUrl:'http://127.0.0.1:8188'},'http://user:password@127.0.0.1:8188/view',{signal}),{code:'COMFY_URL_INVALID'})
 const c=new AbortController();c.abort();await assert.rejects(comfyRequest({baseUrl:'http://never-resolve.invalid'},'view',{signal:c.signal}),{code:'COMFY_ABORTED'})
})
test('ComfyUI rejects malformed responses and inherited workflow bindings with stable codes',async()=>{
 const signal=AbortSignal.timeout(2000),config={baseUrl:'http://localhost:8188',workflow,bindings:{prompt:'a/text'}}
 for(const binding of ['constructor/text','toString/text','__proto__/text','a/toString'])await assert.rejects(new ComfyProvider({...config,bindings:{prompt:binding}},async()=>({prompt_id:'id'})).submit({seconds:5},'9:16',signal),{code:'COMFY_BINDING_INVALID'})
 await assert.rejects(new ComfyProvider(config,async()=>null).submit({seconds:5},'9:16',signal),{code:'COMFY_RESPONSE_INVALID'})
 for(const data of [null,[],{id:null},{id:{status:{completed:true},outputs:{x:null}}},{id:{status:{completed:true},outputs:{x:{videos:{}}}}},{id:{status:{completed:true},outputs:{x:{videos:[null]}}}}])await assert.rejects(new ComfyProvider(config,async()=>data).poll('id',signal),{code:'COMFY_RESPONSE_INVALID'})
})
test('ComfyUI preserves the response-size failure code',async t=>{
 const server=createServer((_req,res)=>res.end(' '.repeat(8*1024*1024+1)));await new Promise<void>(resolve=>server.listen(0,'127.0.0.1',resolve));t.after(()=>{server.closeAllConnections();server.close()})
 await assert.rejects(comfyRequest({baseUrl:'http://127.0.0.1:'+(server.address() as any).port},'history/id',{signal:AbortSignal.timeout(5000)}),{code:'COMFY_RESPONSE_TOO_LARGE'})
})

test('ComfyUI localhost can reach a service bound only to IPv4',async t=>{
 const server=createServer((_req,res)=>res.end('{"ready":true}'));await new Promise<void>(resolve=>server.listen(0,'127.0.0.1',resolve));t.after(()=>{server.closeAllConnections();server.close()})
 const result=await comfyRequest({baseUrl:'http://localhost:'+(server.address() as any).port},'system_stats',{signal:AbortSignal.timeout(3000)});assert.equal(result.ready,true)
})
test('native ComfyUI media downloads still authenticate a protected proxy',async t=>{
 process.env.STUDIO_NATIVE_MEDIA_KEY='native-media-token'
 const seen:string[]=[];const server=createServer((req,res)=>{seen.push(req.headers.authorization||'');res.end(Buffer.from('native-media'))})
 await new Promise<void>(resolve=>server.listen(0,'127.0.0.1',resolve));t.after(()=>{server.closeAllConnections();server.close();delete process.env.STUDIO_NATIVE_MEDIA_KEY})
 const base='http://127.0.0.1:'+(server.address() as any).port
 const provider=new ComfyProvider({baseUrl:base,apiKeyEnv:'STUDIO_NATIVE_MEDIA_KEY'})
 const bytes=await provider.download(base+'/view?filename=shot.mp4&subfolder=&type=output',new AbortController().signal)
 assert.equal(bytes.toString(),'native-media');assert.deepEqual(seen,['Bearer native-media-token'])
})
