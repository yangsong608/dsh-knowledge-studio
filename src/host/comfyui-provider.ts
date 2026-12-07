import {request as httpRequest} from 'node:http'
import {request as httpsRequest} from 'node:https'
import {lookup} from 'node:dns/promises'
import {isIP,BlockList} from 'node:net'
import {randomUUID} from 'node:crypto'
import {fail,StudioError} from '../shared/errors.ts'

export type ComfyWorkflow=Record<string,{class_type:string;inputs:Record<string,unknown>}>
export type ComfyMode='native'|'h3'
export interface ComfyOptions{
 baseUrl:string
 apiKeyEnv?:string
 /** Explicit opt-in for an existing plain-HTTP gateway. Never enabled by default. */
 allowInsecureHttp?:boolean
 /** `native` keeps the direct ComfyUI API; `h3` uses the named-workflow gateway. */
 mode?:ComfyMode
 workflow?:ComfyWorkflow
 bindings?:Record<string,string>
 fps?:number
 /** Named workflow slug managed by the H3 gateway (no workflow JSON required). */
 workflowSlug?:string
}
export interface H3WorkflowInput{type:string;required:boolean}
export interface H3Workflow{
 slug:string
 name:string
 kind:string
 description?:string
 inputs:Record<string,H3WorkflowInput>
 output?:{node:string;key:string;exts:string[]}
}
export interface H3TimelineShot{id?:string;prompt:string;dialogue?:string;start?:string;end?:string;seconds:number;negativePrompt?:string}
export interface H3TimelineOptions{ratio:string;fps?:number}
export interface H3MappedInputs{inputs:Record<string,unknown>;timeline:Record<string,any>}

const record=(value:any):value is Record<string,any>=>!!value&&typeof value==='object'&&!Array.isArray(value)
const SLUG_PATTERN=/^[a-z0-9][a-z0-9_-]{0,63}$/
const JOB_PATTERN=/^[A-Za-z0-9_-]{1,128}$/
const LOCAL_HOSTS=new Set(['localhost','127.0.0.1','::1'])
const blocked=new BlockList()
blocked.addSubnet('169.254.0.0',16,'ipv4');blocked.addSubnet('0.0.0.0',8,'ipv4');blocked.addSubnet('224.0.0.0',4,'ipv4');blocked.addSubnet('240.0.0.0',4,'ipv4');blocked.addAddress('100.100.100.200','ipv4')
blocked.addSubnet('fe80::',10,'ipv6');blocked.addSubnet('ff00::',8,'ipv6');blocked.addAddress('::','ipv6');blocked.addAddress('fd00:ec2::254','ipv6')
async function resolveAddresses(host:string,signal:AbortSignal){
 if(signal.aborted)fail('COMFY_ABORTED')
 if(isIP(host))return[{address:host,family:isIP(host)}]
 return new Promise<{address:string;family:number}[]>((resolve,reject)=>{
  const abort=()=>reject(new StudioError('COMFY_ABORTED'))
  signal.addEventListener('abort',abort,{once:true})
  lookup(host,{all:true}).then(resolve,()=>reject(new StudioError('COMFY_TRANSPORT_FAILED',{message:'无法解析网关地址或网络不可用。'}))).finally(()=>signal.removeEventListener('abort',abort))
 })
}
/** ComfyUI/H3 is a deliberately configured local/LAN service. Requests stay at this exact origin. */
export async function comfyRequest(config:ComfyOptions,path:string,options:{signal:AbortSignal;json?:unknown;binary?:boolean;auth?:boolean}):Promise<any>{
 let base:URL,url:URL
 try{base=new URL(config.baseUrl);url=new URL(path,base.href.replace(/\/?$/,'/'))}catch{fail('COMFY_URL_INVALID')}
 if(!['http:','https:'].includes(base.protocol)||base.username||base.password||base.search||base.hash||url.origin!==base.origin||url.username||url.password)fail('COMFY_URL_INVALID')
 const signal=AbortSignal.any([options.signal,AbortSignal.timeout(120000)])
 const host=url.hostname.replace(/^\[|\]$/g,''),addresses=await resolveAddresses(host,signal)
 // BlockList also normalizes IPv4-mapped IPv6. Private LAN/loopback are intentional.
 if(!addresses.length||addresses.some(a=>blocked.check(a.address,a.family===6?'ipv6':'ipv4')))fail('COMFY_URL_INVALID')
 if(signal.aborted)fail('COMFY_ABORTED')
 const body=options.json===undefined?undefined:JSON.stringify(options.json)
 const key=options.auth===false?undefined:(config.apiKeyEnv?process.env[config.apiKeyEnv]:undefined)
 if(key&&url.protocol==='http:'&&!LOCAL_HOSTS.has(host)&&config.allowInsecureHttp!==true)fail('COMFY_TLS_REQUIRED',{message:'该网关使用明文 HTTP 且会携带 Bearer 凭据，默认拒绝。旧网关如确需使用，请只为这个视频配置显式勾选“允许明文 HTTP”。'})
 const result=await new Promise<Buffer>((resolve,reject)=>{
  const req=(url.protocol==='https:'?httpsRequest:httpRequest)(url,{method:body?'POST':'GET',agent:false,signal,lookup:(_h,o,cb:any)=>{const a=addresses[0]!;(o as any).all?cb(null,addresses):cb(null,a.address,a.family)},headers:{...(key?{authorization:'Bearer '+key}:{}),...(body?{'content-type':'application/json','content-length':Buffer.byteLength(body)}:{})}},res=>{
    const status=res.statusCode??0
    if(status>=300&&status<400){res.resume();reject(new StudioError('COMFY_REDIRECT_DENIED',{message:'网关返回了重定向；为避免凭据被转发到其他地址，已拒绝跟随。'}));return}
    if(status===401||status===403){res.resume();reject(new StudioError('COMFY_AUTH_FAILED',{status,message:'网关拒绝了访问，请核对密钥环境变量是否有效。'}));return}
    if(status<200||status>=300){res.resume();reject(new StudioError('COMFY_HTTP_ERROR',{status,message:'网关返回 HTTP '+status+'，请检查地址、密钥、工作流标识与输入定义。'}));return}
    let size=0;const chunks:Buffer[]=[]
    res.on('data',chunk=>{size+=chunk.length;if(size>(options.binary?150*1024*1024:8*1024*1024)){reject(new StudioError('COMFY_RESPONSE_TOO_LARGE',{message:'网关响应超过大小限制，已停止读取。'}));req.destroy();return}chunks.push(chunk)})
    res.on('error',()=>reject(new StudioError(signal.aborted?'COMFY_ABORTED':'COMFY_TRANSPORT_FAILED',{message:'读取网关响应时连接中断。'})));res.on('end',()=>resolve(Buffer.concat(chunks)))
   });req.on('error',()=>reject(new StudioError(signal.aborted?'COMFY_ABORTED':'COMFY_TRANSPORT_FAILED',{message:'无法连接网关，请确认服务已启动且本机可达。'})));if(body)req.write(body);req.end()
 })
 if(options.binary)return result
 try{return JSON.parse(result.toString())}catch{fail('COMFY_RESPONSE_INVALID',{message:'网关响应不是有效 JSON。'})}
}
export function validateWorkflow(raw:any):ComfyWorkflow{
 if(!raw||typeof raw!=='object'||Array.isArray(raw)||Object.keys(raw).length<1||Object.keys(raw).length>300||JSON.stringify(raw).length>500000)fail('COMFY_WORKFLOW_INVALID')
 for(const [id,node]of Object.entries(raw) as [string,any][]){if(!/^[\w-]{1,80}$/.test(id)||!node||typeof node.class_type!=='string'||!node.inputs||typeof node.inputs!=='object'||Array.isArray(node.inputs))fail('COMFY_WORKFLOW_INVALID')}
 return structuredClone(raw)
}

function assertSlug(slug:string){
 if(typeof slug!=='string'||!SLUG_PATTERN.test(slug))fail('COMFY_H3_WORKFLOW_REQUIRED',{message:'H3 网关模式需要选择有效的命名工作流标识（小写字母、数字、下划线或短横线）。'})
}
function parseH3Workflow(value:any):H3Workflow{
 if(!record(value))fail('COMFY_H3_RESPONSE_INVALID',{message:'H3 网关返回的工作流格式无效。'})
 const slug=value.slug
 if(typeof slug!=='string'||!SLUG_PATTERN.test(slug))fail('COMFY_H3_RESPONSE_INVALID',{message:'H3 网关返回的工作流标识无效。'})
 if(!record(value.inputs))fail('COMFY_H3_RESPONSE_INVALID',{message:'H3 网关返回的工作流缺少输入定义。'})
 const inputs:Record<string,H3WorkflowInput>={}
 for(const [name,spec]of Object.entries(value.inputs)){
  if(!/^[A-Za-z0-9_.-]{1,80}$/.test(name)||!record(spec))fail('COMFY_H3_RESPONSE_INVALID',{message:'H3 网关返回的输入定义无效。'})
  const type=typeof spec.type==='string'&&/^[a-z]{1,20}$/.test(spec.type)?spec.type:'text'
  inputs[name]={type,required:spec.required===true}
 }
 const kind=value.kind;if(!['video','image','audio'].includes(kind))fail('COMFY_H3_RESPONSE_INVALID',{message:'H3 工作流缺少有效的媒体类型。'})
 const name=typeof value.name==='string'&&value.name.trim()?value.name.trim().slice(0,200):slug
 const description=typeof value.description==='string'?value.description.slice(0,4000):''
 const output=record(value.output)?{
  node:typeof value.output.node==='string'?value.output.node.slice(0,80):'',
  key:typeof value.output.key==='string'?value.output.key.slice(0,80):'',
  exts:Array.isArray(value.output.exts)?value.output.exts.filter((x:any)=>typeof x==='string'&&x.length<=16).slice(0,20):[],
 }:undefined
 return{slug,name,kind,description,inputs,...(output?{output}:{})}
}
export async function listH3Workflows(config:ComfyOptions,signal:AbortSignal,transport:typeof comfyRequest=comfyRequest):Promise<H3Workflow[]>{
 const data=await transport(config,'v1/workflows',{signal})
 if(!record(data)||!Array.isArray(data.data))fail('COMFY_H3_RESPONSE_INVALID',{message:'H3 网关的工作流列表格式无效。'})
 return data.data.map(parseH3Workflow)
}
export async function getH3Workflow(config:ComfyOptions,slug:string,signal:AbortSignal,transport:typeof comfyRequest=comfyRequest):Promise<H3Workflow>{
 assertSlug(slug)
 let data:any
 try{data=await transport(config,'v1/workflows/'+encodeURIComponent(slug),{signal})}
 catch(error){
  if((error as any)?.code==='COMFY_HTTP_ERROR'&&(error as any)?.details?.status===404)fail('COMFY_H3_WORKFLOW_NOT_FOUND',{message:'H3 网关中不存在该命名工作流，或它已停用；请重新读取工作流后选择。'})
  throw error
 }
 if(!record(data)||data.object!=='workflow'||!record(data.data))fail('COMFY_H3_RESPONSE_INVALID',{message:'H3 网关的工作流详情格式无效。'})
 const workflow=parseH3Workflow(data.data)
 if(workflow.slug!==slug)fail('COMFY_H3_RESPONSE_INVALID',{message:'H3 网关返回的工作流与请求不一致。'})
 return workflow
}

export function h3PromptForShot(shot:Pick<H3TimelineShot,'prompt'|'dialogue'|'start'|'end'>):string{
 const parts=[String(shot.prompt??'').trim()]
 if(shot.dialogue)parts.push('对白/声音：'+shot.dialogue)
 if(shot.start)parts.push('起始：'+shot.start)
 if(shot.end)parts.push('结尾：'+shot.end)
 return parts.filter(Boolean).join('\n')
}
export function h3Canvas(ratio:string):{width:number;height:number}{
 return ratio==='9:16'?{width:576,height:1024}:ratio==='16:9'?{width:1024,height:576}:{width:768,height:768}
}
/**
 * Build a valid H3 Director timeline. A drama shot is submitted as one segment;
 * callers that own a whole episode can pass all shots and get multiple segments.
 */
export function buildH3Timeline(shots:H3TimelineShot[],options:H3TimelineOptions):Record<string,any>{
 if(!Array.isArray(shots)||!shots.length)fail('COMFY_H3_TIMELINE_INVALID',{message:'H3 时间线至少需要一个分镜。'})
 const fps=options.fps??24
 if(fps!==24)fail('COMFY_H3_TIMELINE_INVALID',{message:'H3 时间线固定使用 24fps。'})
 const {width,height}=h3Canvas(options.ratio)
 const segments:any[]=[],timelineShots:any[]=[]
 let start=0
 for(const [index,item]of shots.entries()){
  if(!Number.isFinite(item.seconds)||item.seconds<=0)fail('COMFY_H3_TIMELINE_INVALID',{message:'H3 时间线分镜时长无效。'})
  if(typeof item.prompt!=='string'||!item.prompt.trim())fail('COMFY_H3_PROMPT_REQUIRED',{message:'分镜提示词不能为空，未提交。'})
  const frames=5+17*Math.max(0,Math.round((Math.round(item.seconds*fps)-5)/17))
  const prompt=h3PromptForShot(item)
  const exact=Number((frames/fps).toFixed(4))
  const id='s'+(index+1)
  segments.push({
   id,start,length:frames,frameCount:frames,durationSec:exact,
   prompt,negativePrompt:item.negativePrompt??'',
   continuityFromPrev:false,loras:[],isStartFrame:false,isEndFrame:false,
   genImage:{imageFile:''},endImage:null,taskType:'',refs:[],
  })
  timelineShots.push({
   id,durationSec:exact,prompt,negativePrompt:item.negativePrompt??'',
   continuityFromPrev:false,loras:[],startImage:null,endImage:null,
  })
  start+=frames
 }
 const totalFrames=start
 return{
  version:4,editMode:'segment',timelineMode:'t2v',
  totalFrames,frameRate:fps,width,height,refMaxSize:1024,
  output:{mode:'fixed',longEdge:Math.max(width,height),width,height,maxExportFrames:0,exportMode:'all',continuityEnabled:false,continuityOverlapFrames:9},
  videoClips:[],
  video:{fileName:'',videoFile:'',subfolder:'',type:'input',frames:[],frameMap:[]},
  global:{taskType:'t2v — 文生视频(Text to Video)',prompt:timelineShots[0]?.prompt??'',refs:[],referenceVideo:{},continuousReference:false,genImage:{imageFile:''}},
  shots:timelineShots,keyframes:[],segments,
  gen:{defaultFrameCount:segments.at(-1)?.frameCount??totalFrames},
  runSelectEnabled:false,runSelection:[],
 }
}

const H3_ALIASES:Record<string,string>={
 prompt:'prompt',positive:'prompt',positive_prompt:'prompt',positiveprompt:'prompt',text:'prompt',prompt_text:'prompt',prompttext:'prompt',global_prompt:'prompt',globalprompt:'prompt',
 negative:'negative',negative_prompt:'negative',negativeprompt:'negative',
 seconds:'seconds',duration:'seconds',duration_seconds:'seconds',durationseconds:'seconds',generation_seconds:'seconds',generationseconds:'seconds',length_seconds:'seconds',lengthseconds:'seconds',
 frames:'frames',total_frames:'frames',totalframes:'frames',num_frames:'frames',numframes:'frames',frame_count:'frames',framecount:'frames',frame_total:'frames',
 fps:'fps',frame_rate:'fps',framerate:'fps',
 width:'width',out_width:'width',outwidth:'width',height:'height',out_height:'height',outheight:'height',
 seed:'seed',noise_seed:'seed',noiseseed:'seed',
 ratio:'ratio',aspect_ratio:'ratio',aspectratio:'ratio',aspect:'ratio',
 timeline_data:'timeline',timelinedata:'timeline',timeline:'timeline',timeline_json:'timeline',timelinejson:'timeline',
 task_type:'task_type',tasktype:'task_type',
}
const H3_IGNORED_OPTIONAL=new Set(['ref_max_size','steps','cfg','sampler','scheduler','negative_prompt','reference_image','reference_video','image','video','audio','loras','refs','model','clip','vae','output_node','output_key'])
const H3_CRITICAL=/(prompt|text|duration|second|frame|fps|rate|width|height|size|seed|timeline|ratio|aspect)/i
function coerceH3Value(type:string,value:unknown):{ok:true;value:unknown}|{ok:false}{
 if(type==='text')return typeof value==='string'||typeof value==='number'||typeof value==='boolean'?{ok:true,value:String(value)}:{ok:false}
 if(type==='number')return typeof value==='number'&&Number.isFinite(value)?{ok:true,value}:{ok:false}
 if(type==='integer')return Number.isInteger(value)?{ok:true,value}:{ok:false}
 if(type==='boolean')return typeof value==='boolean'?{ok:true,value}:{ok:false}
 if(type==='json')return record(value)||Array.isArray(value)?{ok:true,value}:{ok:false}
 return{ok:false}
}
/**
 * Map one shot onto only the inputs declared by the named gateway workflow.
 * Unknown required or critical prompt/size/length inputs block the request;
 * optional non-critical knobs (steps, cfg, ref_max_size, ...) are left to the gateway.
 */
export function mapH3Inputs(workflow:H3Workflow,shot:H3TimelineShot,ratio:string,fps=24):H3MappedInputs{
 if(workflow.kind!=='video'||!workflow.output?.exts.some(ext=>ext.toLowerCase()==='mp4'))fail('COMFY_H3_WORKFLOW_UNSUPPORTED',{message:'短剧需选择明确输出 MP4 的视频工作流；当前工作流未满足，未提交。'})
 const names=Object.keys(workflow.inputs)
 if(!names.length)fail('COMFY_H3_INPUT_UNSUPPORTED',{inputs:[],message:'该 H3 工作流没有声明任何输入，无法安全传入分镜提示词、尺寸和时长；已阻断，未提交。'})
 const timeline=buildH3Timeline([shot],{ratio,fps})
 const {width,height}=h3Canvas(ratio)
 const frames=timeline.totalFrames
 const values:Record<string,unknown>={
  prompt:h3PromptForShot(shot),negative:shot.negativePrompt,
  seconds:shot.seconds,frames,fps,width,height,
  seed:Math.floor(Math.random()*2147483647),ratio,
  timeline,task_type:'t2v — 文生视频(Text to Video)',
 }
 const inputs:Record<string,unknown>={},unsupported:string[]=[]
 let hasPrompt=false;const mappedCapabilities=new Set<string>()
 for(const name of names){
  const spec=workflow.inputs[name]!
  const canonical=H3_ALIASES[name.toLowerCase()]
  const value=canonical===undefined?undefined:values[canonical]
  const critical=H3_CRITICAL.test(name)
  if(canonical===undefined||value===undefined){
   if(spec.required||(critical&&!H3_IGNORED_OPTIONAL.has(name.toLowerCase())))unsupported.push(name)
   continue
  }
  const normalized=canonical==='timeline'&&spec.type==='text'?JSON.stringify(value):value
  const coerced=coerceH3Value(spec.type,normalized)
  if(!coerced.ok){if(spec.required||critical)unsupported.push(name);continue}
  inputs[name]=coerced.value;mappedCapabilities.add(canonical!)
  if(canonical==='prompt'||canonical==='timeline')hasPrompt=true
 }
 if(unsupported.length)fail('COMFY_H3_INPUT_UNSUPPORTED',{inputs:unsupported,message:'H3 工作流声明了当前分镜无法安全自动映射的输入：'+unsupported.join('、')+'。已阻断，未提交生成；请在网关管理端调整输入映射，或改选支持提示词、尺寸和时长的工作流。'})
 if(!hasPrompt)fail('COMFY_H3_PROMPT_REQUIRED',{message:'该 H3 工作流没有声明可接收分镜提示词的输入，生成会沿用工作流默认提示词；已阻断，未提交。'})
 const timelineMapped=mappedCapabilities.has('timeline')
 if(!timelineMapped&&(!(mappedCapabilities.has('seconds')||mappedCapabilities.has('frames')&&mappedCapabilities.has('fps'))||!(mappedCapabilities.has('ratio')||mappedCapabilities.has('width')&&mappedCapabilities.has('height'))))fail('COMFY_H3_INPUT_UNSUPPORTED',{message:'所选工作流不能同时控制已确认的时长与画幅；请使用时间线工作流，或声明时长及画幅输入。未提交。'})
 return{inputs,timeline}
}

function h3OutputUrl(config:ComfyOptions,data:Record<string,any>):string{
 let raw:unknown=data.file_url
 if((typeof raw!=='string'||!raw)&&Array.isArray(data.outputs)){
  const item=data.outputs.find((entry:any)=>record(entry)&&typeof entry.url==='string')
  raw=item?.url
 }
 if(typeof raw!=='string'||!raw)fail('COMFY_H3_OUTPUT_MISSING',{message:'H3 网关报告任务成功，但没有返回可下载的产物地址。'})
 let base:URL,url:URL
 try{base=new URL(config.baseUrl);url=new URL(raw,base)}catch{fail('COMFY_MEDIA_ORIGIN_DENIED',{message:'H3 返回的产物地址无效。'})}
 if(!['http:','https:'].includes(url.protocol)||url.username||url.password||url.origin!==base.origin)fail('COMFY_MEDIA_ORIGIN_DENIED',{message:'H3 返回的产物地址不在已配置的网关源内，已拒绝下载。'})
 return url.href
}

export class ComfyProvider{
 readonly config:ComfyOptions;readonly transport:typeof comfyRequest
 constructor(config:ComfyOptions,transport:typeof comfyRequest=comfyRequest){this.config=config;this.transport=transport}
 private get h3(){return this.config.mode==='h3'}
 async submit(shot:any,ratio:string,signal:AbortSignal):Promise<string>{
  if(this.h3)return this.submitH3(shot,ratio,signal)
  const workflow=validateWorkflow(this.config.workflow),bindings=this.config.bindings??{},fps=this.config.fps??24
  if(!bindings.prompt)fail('COMFY_PROMPT_BINDING_REQUIRED')
  const values:Record<string,unknown>={prompt:shot.prompt+'\n对白/声音：'+shot.dialogue+'\n起始：'+shot.start+'\n结尾：'+shot.end,seconds:shot.seconds,frames:Math.round(shot.seconds*fps)+1,fps,width:ratio==='9:16'?432:ratio==='16:9'?768:640,height:ratio==='9:16'?768:ratio==='16:9'?432:640,seed:Math.floor(Math.random()*2147483647)}
  for(const [purpose,binding]of Object.entries(bindings)){if(typeof binding!=='string')fail('COMFY_BINDING_INVALID');const [nodeId,input,...extra]=binding.split('/');if(extra.length||!nodeId||!input||!Object.hasOwn(workflow,nodeId)||!Object.hasOwn(workflow[nodeId]!.inputs,input)||Array.isArray(workflow[nodeId]!.inputs[input])||!Object.hasOwn(values,purpose))fail('COMFY_BINDING_INVALID');workflow[nodeId]!.inputs[input]=values[purpose]}
  const data=await this.transport(this.config,'prompt',{signal,json:{prompt:workflow,client_id:randomUUID()}})
  if(!record(data)||typeof data.prompt_id!=='string'||!/^[\w-]{1,160}$/.test(data.prompt_id))fail('COMFY_RESPONSE_INVALID');return data.prompt_id
 }
 private async submitH3(shot:any,ratio:string,signal:AbortSignal):Promise<string>{
  const slug=this.config.workflowSlug
  assertSlug(slug??'')
  const workflow=await getH3Workflow(this.config,slug!,signal,this.transport)
  const mapped=mapH3Inputs(workflow,shot,ratio,this.config.fps??24)
  const data=await this.transport(this.config,'v1/jobs',{signal,json:{workflow:slug,inputs:mapped.inputs}})
  if(!record(data))fail('COMFY_H3_RESPONSE_INVALID',{message:'H3 网关没有返回有效的任务信息。'})
  const id=data.job_id??data.id
  if(typeof id!=='string'||!JOB_PATTERN.test(id))fail('COMFY_H3_RESPONSE_INVALID',{message:'H3 网关返回的任务编号无效。'})
  return id
 }
 async poll(id:string,signal:AbortSignal):Promise<{status:string;url?:string;message?:string}>{
  if(this.h3)return this.pollH3(id,signal)
  if(!/^[\w-]{1,160}$/.test(id))fail('COMFY_RESPONSE_INVALID')
  const history=await this.transport(this.config,'history/'+id,{signal});if(!record(history))fail('COMFY_RESPONSE_INVALID');const entry=history[id]
  if(entry===undefined)return{status:'running'};if(!record(entry)||!record(entry.status))fail('COMFY_RESPONSE_INVALID')
  if(entry.status?.status_str==='error')return{status:'failed'}
  if(!entry.status?.completed)return{status:'running'}
  if(entry.outputs!==undefined&&!record(entry.outputs))fail('COMFY_RESPONSE_INVALID')
  for(const output of Object.values(entry.outputs??{}) as any[]){
   if(!record(output))fail('COMFY_RESPONSE_INVALID')
   for(const channel of ['videos','gifs','images']){
    if(output[channel]!==undefined&&!Array.isArray(output[channel]))fail('COMFY_RESPONSE_INVALID')
    for(const file of output[channel]??[]){
     if(!record(file))fail('COMFY_RESPONSE_INVALID')
     if(typeof file.filename!=='string'||!file.filename.toLowerCase().endsWith('.mp4'))continue
     if(file.type!=='output'||typeof file.subfolder!=='string'||file.subfolder.includes('..')||/^[\/\\]|^[a-z]:/i.test(file.subfolder)||/[\\\u0000]/.test(file.subfolder)||/[\/\\\u0000]/.test(file.filename))fail('COMFY_OUTPUT_INVALID')
     const u=new URL('view',this.config.baseUrl.replace(/\/?$/,'/'));u.searchParams.set('filename',file.filename);u.searchParams.set('subfolder',file.subfolder);u.searchParams.set('type','output');return{status:'completed',url:u.href}
    }
   }
  }
  fail('COMFY_VIDEO_OUTPUT_MISSING')
 }
 private async pollH3(id:string,signal:AbortSignal):Promise<{status:string;url?:string;message?:string}>{
  if(!JOB_PATTERN.test(id))fail('COMFY_H3_RESPONSE_INVALID',{message:'H3 任务编号无效。'})
  const data=await this.transport(this.config,'v1/jobs/'+encodeURIComponent(id),{signal})
  if(!record(data))fail('COMFY_H3_RESPONSE_INVALID',{message:'H3 网关返回的任务状态格式无效。'})
  const returnedId=data.job_id??data.id
  if(returnedId!==id||(data.job_id!==undefined&&data.id!==undefined&&data.job_id!==data.id)||(data.workflow!==undefined&&data.workflow!==this.config.workflowSlug))fail('COMFY_H3_RESPONSE_INVALID',{message:'网关返回的任务或工作流身份不匹配，未取回产物。'})
  const status=typeof data.status==='string'?data.status:typeof data.state==='string'?data.state:''
  if(['failed','cancelled','canceled'].includes(status))return{status:'failed',message:typeof data.error==='string'?data.error:undefined}
  if(['succeeded','success','completed'].includes(status))return{status:'completed',url:h3OutputUrl(this.config,data)}
  if(['queued','processing','running','pending'].includes(status))return{status:'running'}
  fail('COMFY_H3_RESPONSE_INVALID',{message:'H3 网关返回了无法识别的任务状态。'})
 }
 async download(url:string,signal:AbortSignal){
  let base:URL,target:URL
  try{base=new URL(this.config.baseUrl);target=new URL(url)}catch{fail('COMFY_URL_INVALID')}
  if(!['http:','https:'].includes(target.protocol)||target.username||target.password||target.origin!==base.origin)fail('COMFY_URL_INVALID',{message:'媒体地址不在已配置的网关源内，已拒绝下载。'})
  return this.transport(this.config,target.href,{signal,binary:true,...(this.h3?{auth:false}:{})})
 }
}
