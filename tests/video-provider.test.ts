import {test} from 'node:test'
import assert from 'node:assert/strict'
import {VideoProvider,videoConfig,videoRequest} from '../src/host/video-provider.ts'
test('provider adapters submit concrete shots and retain the returned remote ID',async()=>{
 const requests:any[]=[];const signal=new AbortController().signal,config={provider:'seedance',baseUrl:'https://example.com/v3',model:'configured-model',apiKeyEnv:'STUDIO_TEST_VIDEO_KEY'}
 const transport:any=async(url:string,args:any)=>{requests.push({url,args});return requests.length===1?{id:'remote_1'}:{status:'succeeded',content:{video_url:'https://example.com/clip.mp4'}}}
 const provider=new VideoProvider(config,transport),id=await provider.submit({prompt:'拨亮台灯',dialogue:'我回来了',start:'灯灭',end:'灯亮',seconds:5},'9:16',signal)
 assert.equal(id,'remote_1');assert.equal(requests[0].args.json.model,'configured-model');assert.equal(requests[0].args.json.duration,5);assert.match(requests[0].args.json.content[0].text,/灯亮/);assert.equal((await provider.poll(id,signal)).status,'completed')
 let minimaxCalls=0
 const minimax=new VideoProvider({...config,provider:'minimax'},async()=>(++minimaxCalls===1?{task_id:'remote_2',status:'Success',file_id:'file_2'}:{base_resp:{status_code:0},file:{download_url:'https://example.com/clip.mp4'}}) as any)
 assert.equal((await minimax.poll('remote_2',signal)).url,'https://example.com/clip.mp4')
})
test('video configuration requires actual environment reference and transport rejects private URLs',async()=>{
 assert.throws(()=>videoConfig({}),{code:'VIDEO_PROVIDER_NOT_CONFIGURED'})
 assert.throws(()=>videoConfig({provider:'seedance',baseUrl:'https://example.com',model:'configured',apiKeyEnv:'STUDIO_MISSING_VIDEO_KEY'}),{code:'VIDEO_CREDENTIAL_MISSING'})
 await assert.rejects(videoRequest('https://127.0.0.1/video.mp4'),{code:'VIDEO_URL_INVALID'})
 await assert.rejects(videoRequest('http://example.com/video.mp4'),{code:'VIDEO_URL_INVALID'})
})

test('MiniMax validates the complete plan before transport and uses the documented model resolution',async()=>{
 const {validateVideoPlan}=await import('../src/host/video-provider.ts');let submitted=0;const c={provider:'minimax',baseUrl:'https://example.com/v1',model:'MiniMax-Hailuo-2.3',apiKeyEnv:'TEST_ENV'},signal=AbortSignal.timeout(1000)
 assert.throws(()=>validateVideoPlan(c,[{seconds:6},{seconds:5}],'16:9'),{code:'VIDEO_DURATION_UNSUPPORTED'})
 const p=new VideoProvider(c,async(_url,options)=>{submitted++;assert.equal((options?.json as any).resolution,'768P');assert.equal((options?.json as any).ratio,undefined);return{task_id:'valid-task'}})
 await assert.rejects(p.submit({seconds:6},'9:16',signal),{code:'VIDEO_ASPECT_UNSUPPORTED'});assert.equal(submitted,0)
 await assert.rejects(p.submit({seconds:5},'16:9',signal),{code:'VIDEO_DURATION_UNSUPPORTED'});assert.equal(submitted,0)
 assert.equal(await p.submit({seconds:6,prompt:'light',dialogue:'',start:'off',end:'on'},'16:9',signal),'valid-task');assert.equal(submitted,1)
 const rejected=new VideoProvider(c,async()=>({base_resp:{status_code:1008},task_id:'not-accepted'}));await assert.rejects(rejected.submit({seconds:6},'16:9',signal),{code:'VIDEO_PROVIDER_REJECTED'})
})

test('MiniMax polling uses the documented GET query URL, official status enum and response task ID',async()=>{
 const signal=AbortSignal.timeout(1000),config={provider:'minimax',baseUrl:'https://api.minimax.io/v1',model:'MiniMax-Hailuo-2.3',apiKeyEnv:'STUDIO_TEST_VIDEO_KEY'},calls:Array<{url:string;args:any}>=[]
 let response:any={task_id:'task_1',status:'Preparing'}
 const p=new VideoProvider(config,async(url,args)=>{calls.push({url,args});return response})
 for(const status of ['Preparing','Queueing','Processing']){response={task_id:'task_1',status};assert.deepEqual(await p.poll('task_1',signal),{status:'running'})}
 response={task_id:'task_1',status:'Fail'}
 assert.deepEqual(await p.poll('task_1',signal),{status:'failed'})
 assert.equal(calls.length,4)
 for(const call of calls){assert.equal(call.url,'https://api.minimax.io/v1/query/video_generation?task_id=task_1');assert.equal(call.args.method,undefined)}
 response={task_id:'other-task',status:'Processing'}
 await assert.rejects(p.poll('task_1',signal),{code:'VIDEO_PROVIDER_RESPONSE_INVALID'})
 response={task_id:'task_1',status:'Queued'}
 await assert.rejects(p.poll('task_1',signal),{code:'VIDEO_PROVIDER_RESPONSE_INVALID'})
 response={task_id:'task_1'}
 await assert.rejects(p.poll('task_1',signal),{code:'VIDEO_PROVIDER_RESPONSE_INVALID'})
})

test('MiniMax success resolves file_id through files/retrieve and validates the retrieval contract',async()=>{
 const signal=AbortSignal.timeout(1000),config={provider:'minimax',baseUrl:'https://api.example.com/v1',model:'MiniMax-Hailuo-2.3',apiKeyEnv:'STUDIO_TEST_VIDEO_KEY'},calls:Array<{url:string;args:any}>=[]
 let query:any,retrieved:any
 const p=new VideoProvider(config,async(url,args)=>{calls.push({url,args});return url.includes('/query/video_generation')?query:retrieved})
 query={task_id:'task_2',status:'Success',file_id:'file_2'}
 retrieved={base_resp:{status_code:0,status_msg:'success'},file:{file_id:'file_2',download_url:'https://cdn.example.com/clip.mp4'}}
 assert.deepEqual(await p.poll('task_2',signal),{status:'completed',url:'https://cdn.example.com/clip.mp4'})
 assert.equal(calls.length,2)
 assert.equal(calls[0]!.url,'https://api.example.com/v1/query/video_generation?task_id=task_2')
 assert.equal(calls[1]!.url,'https://api.example.com/v1/files/retrieve?file_id=file_2')
 assert.equal(calls[1]!.args.method,undefined)
 retrieved={base_resp:{status_code:1008,status_msg:'invalid file'}}
 await assert.rejects(p.poll('task_2',signal),{code:'VIDEO_PROVIDER_REJECTED'})
 calls.length=0;query={task_id:'task_2',status:'Success'}
 await assert.rejects(p.poll('task_2',signal),{code:'VIDEO_PROVIDER_RESPONSE_INVALID'})
 assert.equal(calls.length,1)
 retrieved={base_resp:{status_code:0},file:{file_id:'file_2'}}
 query={task_id:'task_2',status:'Success',file_id:'file_2'}
 await assert.rejects(p.poll('task_2',signal),{code:'VIDEO_PROVIDER_RESPONSE_INVALID'})
 query={task_id:'task_2',status:'Success',file_id:'file_2',base_resp:{status_code:1008}}
 await assert.rejects(p.poll('task_2',signal),{code:'VIDEO_PROVIDER_REJECTED'})
})

test('Seedance keeps its independent task path and status contract',async()=>{
 const signal=AbortSignal.timeout(1000),calls:Array<{url:string;args:any}>=[]
 let response:any={task:{status:'succeeded',content:{url:'https://cdn.example.com/seedance.mp4'}}}
 const p=new VideoProvider({provider:'seedance',baseUrl:'https://ark.example.com/api/v3',model:'configured-model',apiKeyEnv:'STUDIO_TEST_VIDEO_KEY'},async(url,args)=>{calls.push({url,args});return response})
 assert.deepEqual(await p.poll('task_9',signal),{status:'completed',url:'https://cdn.example.com/seedance.mp4'})
 response={task:{status:'failed'}}
 assert.deepEqual(await p.poll('task_9',signal),{status:'failed'})
 assert.equal(calls.length,2)
 for(const call of calls){assert.equal(call.url,'https://ark.example.com/api/v3/contents/generations/tasks/task_9');assert.equal(call.args.method,undefined)}
})
