import {ComfyProvider,validateWorkflow} from './comfyui-provider.ts'
import {lookup} from 'node:dns/promises'
import {request} from 'node:https'
import {isIP} from 'node:net'
import {publicAddress} from './webpage.ts'
import {fail} from '../shared/errors.ts'

/** Pinned public HTTPS transport, including binary media. Never forwards credentials on redirects. */
export async function videoRequest(raw:string,options:{method?:string;key?:string;json?:unknown;signal?:AbortSignal;binary?:boolean}={}):Promise<any>{
 let url:URL;try{url=new URL(raw)}catch{fail('VIDEO_URL_INVALID')}
 const signal=options.signal?AbortSignal.any([options.signal,AbortSignal.timeout(120000)]):AbortSignal.timeout(120000)
 for(let hop=0;hop<5;hop++){
  if(url.protocol!=='https:'||url.username||url.password||(url.port&&url.port!=='443'))fail('VIDEO_URL_INVALID')
  const host=url.hostname.replace(/^\[|\]$/g,'');const ips=isIP(host)?[host]:(await lookup(host,{all:true})).map(x=>x.address)
  if(!ips.length||ips.some(ip=>!publicAddress(ip)))fail('VIDEO_URL_INVALID')
  const body=options.json===undefined?undefined:JSON.stringify(options.json)
  const result:any=await new Promise((resolve,reject)=>{
   const req=request(url,{method:options.method??'GET',agent:false,signal,headers:{accept:options.binary?'video/*':'application/json',...(options.key?{authorization:'Bearer '+options.key}:{}),...(body?{'content-type':'application/json','content-length':Buffer.byteLength(body)}:{})},lookup:(_h,o,cb:any)=>(o as any).all?cb(null,[{address:ips[0],family:isIP(ips[0]!)}]):cb(null,ips[0],isIP(ips[0]!))},res=>{
    const chunks:Buffer[]=[];let size=0;res.on('data',c=>{size+=c.length;if(size>(options.binary?150*1024*1024:2*1024*1024)){req.destroy(new Error('VIDEO_RESPONSE_TOO_LARGE'));return}chunks.push(c)})
    res.on('error',reject);res.on('end',()=>resolve({status:res.statusCode,location:res.headers.location,type:res.headers['content-type'],body:Buffer.concat(chunks)}))
   });req.on('error',()=>reject(new Error(signal.aborted?'VIDEO_REQUEST_ABORTED':'VIDEO_TRANSPORT_FAILED')));if(body)req.write(body);req.end()
  })
  if(result.status>=300&&result.status<400){if(options.key||!options.binary||!result.location)fail('VIDEO_REDIRECT_DENIED');url=new URL(result.location,url);continue}
  if(result.status<200||result.status>=300)fail('VIDEO_PROVIDER_HTTP',{status:result.status})
  if(options.binary)return result.body
  try{return JSON.parse(result.body.toString())}catch{fail('VIDEO_PROVIDER_RESPONSE_INVALID')}
 }
 fail('VIDEO_REDIRECT_DENIED')
}

export interface VideoConfig {provider:string;baseUrl:string;model:string;apiKeyEnv:string;mode?:'native'|'h3';workflowSlug?:string;allowInsecureHttp?:boolean;workflow?:any;bindings?:Record<string,string>;fps?:number}
const ENV_PATTERN=/^[A-Z_][A-Z0-9_]{0,127}$/,SLUG_PATTERN=/^[a-z0-9][a-z0-9_-]{0,63}$/
export function videoConfig(raw:any):VideoConfig{
 if(raw?.provider==='comfyui'){
  const u=new URL(raw.baseUrl);if(!['http:','https:'].includes(u.protocol)||u.username||u.password||u.search||u.hash)fail('VIDEO_URL_INVALID')
  const requested=raw.mode??'native'
  if(requested!=='native'&&requested!=='h3')fail('INVALID_SETTINGS',{field:'video.mode',message:'ComfyUI 接入方式只能是原生 native 或 H3 网关 h3。'})
  const mode=requested,allowInsecureHttp=raw.allowInsecureHttp===true
  if(mode==='h3'){
   if(typeof raw.workflowSlug!=='string'||!SLUG_PATTERN.test(raw.workflowSlug))fail('COMFY_H3_WORKFLOW_REQUIRED',{message:'H3 网关模式需要选择有效的命名工作流标识。'})
   if(typeof raw.apiKeyEnv!=='string'||!ENV_PATTERN.test(raw.apiKeyEnv))fail('COMFY_H3_CREDENTIAL_REQUIRED',{message:'H3 网关模式需要填写密钥环境变量名，密钥只从 process.env 读取。'})
   if(!process.env[raw.apiKeyEnv])fail('VIDEO_CREDENTIAL_MISSING',{env:raw.apiKeyEnv})
   return{provider:'comfyui',mode,baseUrl:raw.baseUrl.replace(/\/$/,''),model:raw.workflowSlug,apiKeyEnv:raw.apiKeyEnv,workflowSlug:raw.workflowSlug,allowInsecureHttp,fps:24}
  }
  validateWorkflow(raw.workflow);if(!raw.bindings?.prompt)fail('COMFY_PROMPT_BINDING_REQUIRED');if(raw.apiKeyEnv&&!process.env[raw.apiKeyEnv])fail('VIDEO_CREDENTIAL_MISSING',{env:raw.apiKeyEnv});return{...raw,mode,allowInsecureHttp,baseUrl:raw.baseUrl.replace(/\/$/,'')}
 }
 if(!raw||!['seedance','minimax'].includes(raw.provider)||!raw.baseUrl||!raw.model||!raw.apiKeyEnv)fail('VIDEO_PROVIDER_NOT_CONFIGURED')
 if(!/^[A-Z_][A-Z0-9_]{0,99}$/.test(raw.apiKeyEnv))fail('VIDEO_PROVIDER_NOT_CONFIGURED')
 const u=new URL(raw.baseUrl);if(u.protocol!=='https:'||u.username||u.password||u.search||u.hash)fail('VIDEO_URL_INVALID')
 if(!process.env[raw.apiKeyEnv])fail('VIDEO_CREDENTIAL_MISSING',{env:raw.apiKeyEnv})
 return{provider:raw.provider,baseUrl:raw.baseUrl.replace(/\/$/,''),model:raw.model,apiKeyEnv:raw.apiKeyEnv}
}

/** MiniMax public text-to-video V2: model/resolution duration table, checked 2026-11-27. */
export function validateVideoPlan(config:VideoConfig,shots:any[],ratio:string){
 if(config.provider!=='minimax')return
 if(ratio!=='16:9')fail('VIDEO_ASPECT_UNSUPPORTED',{message:'MiniMax 当前文生视频接口只支持横屏，请选横屏计划或其他供应商。'})
 const flexible=/^MiniMax-Hailuo-(?:2\.3|02)$/.test(config.model)
 if(shots.some(s=>!(flexible?[6,10]:[6]).includes(s.seconds)))fail('VIDEO_DURATION_UNSUPPORTED',{message:'此 MiniMax 模型支持 '+(flexible?'6 或 10':'6')+' 秒，请修改分镜或改用其他模型。'})
}

export class VideoProvider {
 readonly config:VideoConfig;readonly transport:typeof videoRequest
 constructor(config:VideoConfig,transport:typeof videoRequest=videoRequest){this.config=config;this.transport=transport}
 private send(path:string,signal:AbortSignal,json?:unknown){return this.transport(this.config.baseUrl+path,{signal,key:process.env[this.config.apiKeyEnv],...(json?{method:'POST',json}:{})})}
 async submit(shot:any,ratio:string,signal:AbortSignal):Promise<string>{
  const c=this.config,prompt=shot.prompt+'\n对白/声音：'+shot.dialogue+'\n起始：'+shot.start+'\n结尾：'+shot.end
  validateVideoPlan(c,[shot],ratio)
  const data=c.provider==='seedance'?await this.send('/contents/generations/tasks',signal,{model:c.model,content:[{type:'text',text:prompt}],ratio,duration:shot.seconds,watermark:true}):await this.send('/video_generation',signal,{model:c.model,prompt,duration:shot.seconds,resolution:/^MiniMax-Hailuo-(?:2\.3|02)$/.test(c.model)?'768P':'720P'})
  if(data.base_resp?.status_code)fail('VIDEO_PROVIDER_REJECTED',{status:data.base_resp.status_code});const id=data.id??data.task_id;if(typeof id!=='string'||!/^[a-zA-Z0-9_-]{1,160}$/.test(id))fail('VIDEO_PROVIDER_RESPONSE_INVALID');return id
 }
 async poll(id:string,signal:AbortSignal):Promise<{status:string;url?:string}>{
  if(!/^[a-zA-Z0-9_-]{1,160}$/.test(id))fail('VIDEO_PROVIDER_RESPONSE_INVALID')
  return this.config.provider==='seedance'?this.pollSeedance(id,signal):this.pollMinimax(id,signal)
 }
 private async pollSeedance(id:string,signal:AbortSignal):Promise<{status:string;url?:string}>{
  const d=await this.send('/contents/generations/tasks/'+id,signal)
  if(d.base_resp?.status_code)fail('VIDEO_PROVIDER_REJECTED',{status:d.base_resp.status_code})
  const state=String(d.task?.status??d.status??'').toLowerCase()
  if(['failed','failure','expired','cancelled'].includes(state))return{status:'failed'}
  if(['succeeded','success'].includes(state)){
   const url=d.task?.content?.url??d.content?.video_url??d.video_url
   if(typeof url!=='string')fail('VIDEO_PROVIDER_RESPONSE_INVALID');return{status:'completed',url}
  }
  return{status:'running'}
 }
 private async pollMinimax(id:string,signal:AbortSignal):Promise<{status:string;url?:string}>{
  const d=await this.send('/query/video_generation?task_id='+encodeURIComponent(id),signal)
  if(d.base_resp?.status_code)fail('VIDEO_PROVIDER_REJECTED',{status:d.base_resp.status_code})
  if(d.task_id!==undefined&&d.task_id!==id)fail('VIDEO_PROVIDER_RESPONSE_INVALID')
  const state=typeof d.status==='string'?d.status.toLowerCase():''
  if(state==='fail')return{status:'failed'}
  if(['preparing','queueing','processing'].includes(state))return{status:'running'}
  if(state!=='success')fail('VIDEO_PROVIDER_RESPONSE_INVALID')
  const fileId=d.file_id
  if((typeof fileId!=='string'&&typeof fileId!=='number')||String(fileId)==='')fail('VIDEO_PROVIDER_RESPONSE_INVALID')
  const f=await this.send('/files/retrieve?file_id='+encodeURIComponent(String(fileId)),signal)
  if(f.base_resp?.status_code)fail('VIDEO_PROVIDER_REJECTED',{status:f.base_resp.status_code})
  const url=f.file?.download_url
  if(typeof url!=='string'||!url)fail('VIDEO_PROVIDER_RESPONSE_INVALID')
  return{status:'completed',url}
 }
}

export function createVideoProvider(config:VideoConfig){return config.provider==='comfyui'?new ComfyProvider(config):new VideoProvider(config)}
