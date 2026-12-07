import {outputEvidence} from './evidence-context.ts'
import {randomUUID,createHash} from 'node:crypto'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import type {Application} from './application.ts'
import type {AgentRunner} from './agent.ts'
import {toRef} from './workflow.ts'
import {validateRef,type Ref} from '../shared/schema.ts'
import {fail,StudioError} from '../shared/errors.ts'
import {safeId} from './paths.ts'
import {sanitize} from './source.ts'
import {assertRequirementsCurrent,assertRequirementsConfirmed,requirementsCompatibility} from './requirement-binding.ts'

const KINDS=['variants','artifact','product','drama'] as const
type TargetKind=typeof KINDS[number]
const ACTIVE=new Set(['queued','running'])
const MAX_MESSAGE=8000
const MAX_PART_IDS=64
const MAX_TARGETS=20
const digest=(value:Buffer|string)=>createHash('sha256').update(value).digest('hex')
const now=()=>new Date().toISOString()
const clone=<T>(value:T):T=>JSON.parse(JSON.stringify(value)) as T
const isObject=(value:unknown):value is Record<string,any>=>value!==null&&typeof value==='object'&&!Array.isArray(value)

export interface RevisionPart {id:string;label:string;kind:'candidate'|'region'|'shot'|'section'|'flow'|'field'}

function cleanText(value:unknown,max:number,code:string):string{
 if(typeof value!=='string')fail(code)
 const text=sanitize(value).trim()
 if(!text||text.length>max)fail(code)
 return text
}
function partIds(value:unknown):string[]{
 if(value===undefined||value===null)return[]
 if(!Array.isArray(value)||value.length>MAX_PART_IDS||value.some(item=>typeof item!=='string'||!/^[a-zA-Z0-9][a-zA-Z0-9_.:@-]{0,120}$/.test(item)))fail('REVISION_SCOPE_INVALID')
 return [...new Set(value as string[])]
}
function refText(value:any):string{return value?value.id+'@v'+value.revision:'未绑定'}
function attrValue(attrs:string,name:string):string|undefined{
 const match=new RegExp("(?:^|\\s)"+name+"\\s*=\\s*(?:\"([^\"]*)\"|'([^']*)')",'i').exec(attrs)
 return match?match[1]??match[2]:undefined
}
function validToken(value:string):boolean{return /^[a-zA-Z0-9][a-zA-Z0-9_.:-]{0,79}$/.test(value)}
function selectorFor(part:string):string{
 if(part.startsWith('region:')){const value=part.slice(7);if(!validToken(value))fail('REVISION_SCOPE_INVALID',{partId:part});return `[data-revision-part="${value}"]`}
 if(part.startsWith('requirement:')){const value=part.slice(12);if(!validToken(value))fail('REVISION_SCOPE_INVALID',{partId:part});return `[data-requirement-id~="${value}"]`}
 fail('REVISION_SCOPE_INVALID',{partId:part})
}
/** Lightweight source scan for human-readable part names; the real preservation proof runs in Chromium. */
function rawParts(html:string):RevisionPart[]{
 const parts:RevisionPart[]=[],seen=new Set<string>()
 for(const match of html.matchAll(/<([a-zA-Z][\w:-]*)\b([^>]*)>/g)){
  const attrs=match[2]??'',revision=attrValue(attrs,'data-revision-part'),requirement=attrValue(attrs,'data-requirement-id'),labelAttr=attrValue(attrs,'data-part-label')
  const after=html.slice((match.index??0)+match[0].length).replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,' ').replace(/<[^>]*(?:>|$)/g,' ').replace(/\s+/g,' ').trim()
  const label=(labelAttr??after).slice(0,60)
  const add=(id:string,kind:RevisionPart['kind'],fallback:string)=>{if(!validToken(id.slice(id.indexOf(':')+1))||seen.has(id))return;seen.add(id);parts.push({id,kind,label:label||fallback})}
  if(revision)add('region:'+revision,'region','区域 '+revision)
  if(requirement)for(const id of requirement.split(/\s+/))if(id)add('requirement:'+id,'region','需求 '+id)
 }
 return parts
}
function targetLabel(kind:TargetKind,asset:any):string{
 if(kind==='variants')return (asset.outputKind==='demo'?'DEMO 设计包 ':'UI 设计包 ')+([...(asset.eligible??[]),...(asset.exploratory??[])].map((c:any)=>c.title).filter(Boolean).slice(0,2).join(' / ')||'界面方案')
 if(kind==='artifact')return 'DEMO 实现 '+asset.id
 if(kind==='product')return '产品方案 '+(asset.document?.title??asset.id)
 return '短剧计划 '+(asset.document?.title??asset.id)
}

export class Revisions {
 readonly app:Application
 readonly agent:AgentRunner
 private closed=false
 private readonly controllers=new Map<string,AbortController>()
 private readonly running=new Set<Promise<any>>()
 constructor(app:Application,agent:AgentRunner){
  this.app=app;this.agent=agent
  app.kb.state.db.exec('CREATE TABLE IF NOT EXISTS revision_jobs(id TEXT PRIMARY KEY,project_id TEXT NOT NULL,status TEXT NOT NULL,detail_json TEXT NOT NULL)')
  for(const row of app.kb.state.db.prepare('SELECT detail_json FROM revision_jobs').all()){
   const job=JSON.parse(String(row.detail_json))
   if(ACTIVE.has(job.status))this.save({...job,status:'interrupted',message:'宿主重启：修订执行已中断，旧成果未变；请核查后重试。',error:{code:'APPLICATION_INTERRUPTED'},finishedAt:now()})
  }
 }
 private project(project:string,write=false){
  if(this.closed)fail('APPLICATION_CLOSED')
  const p=this.app.flow.assets.current('project',safeId(project))
  if(write&&p.status!=='active')fail('PROJECT_READ_ONLY')
  return p
 }
 private save(job:any){
  if(this.closed)return job
  const next={...job,updatedAt:now()}
  this.app.kb.state.db.prepare('INSERT OR REPLACE INTO revision_jobs VALUES(?,?,?,?)').run(next.id,next.projectId,next.status,JSON.stringify(next))
  return next
 }
 private decode(row:any){return JSON.parse(String(row.detail_json))}
 listJobs(project?:string):any[]{
  if(!project)return[]
  return this.app.kb.state.db.prepare('SELECT detail_json FROM revision_jobs WHERE project_id=? ORDER BY id').all(safeId(project)).map(row=>this.decode(row)).sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt)))
 }
 private job(id:string,project:string){
  const row=this.app.kb.state.db.prepare('SELECT detail_json FROM revision_jobs WHERE id=? AND project_id=?').get(safeId(id),safeId(project))
  if(!row)fail('NOT_FOUND')
  return this.decode(row)
 }
 private active(project:string){return this.listJobs(project).some(job=>ACTIVE.has(job.status))}
 private bindingOf(kind:TargetKind,asset:any,project:string):Ref|undefined{
  if(kind==='artifact'){try{const spec=this.app.flow.assets.read('spec',asset.specRef,project);return spec.requirementsRef}catch{return undefined}}
  return asset.requirementsRef
 }
 private normalizedRefs(refs:any[]):Ref[]{
  const seen=new Set<string>(),result:Ref[]=[]
  for(const ref of refs){if(!isObject(ref)||typeof ref.id!=='string'||!Number.isSafeInteger(ref.revision)||typeof ref.contentHash!=='string')continue;const key=ref.id+':'+ref.revision+':'+ref.contentHash;if(seen.has(key))continue;seen.add(key);result.push({id:ref.id,revision:ref.revision,contentHash:ref.contentHash})}
  return result
 }
 private knowledgeOf(kind:TargetKind,asset:any,project:string):Ref[]{
  let refs:any[]=[]
  if(kind==='artifact'){try{refs=this.app.flow.assets.read('spec',asset.specRef,project).sourceRefs??[]}catch{}}
  else refs=asset.knowledgeRefs??asset.sourceRefs??[]
  return this.normalizedRefs(refs).slice(0,20)
 }
 private partsFor(kind:TargetKind,asset:any,project:string):RevisionPart[]{
  if(kind==='variants'){
   const result:RevisionPart[]=[]
   for(const candidate of [...(asset.eligible??[]),...(asset.exploratory??[])]){
    result.push({id:'candidate:'+candidate.id,label:'候选 '+(candidate.title??candidate.id)+'（'+({eligible:'可选方案',exploratory:'探索参考'}[candidate.eligibility as string]??'待检查')+'）',kind:'candidate'})
    for(const part of rawParts(String(candidate.html??'')))result.push({id:'candidate:'+candidate.id+'::'+part.id,label:(candidate.title??candidate.id)+' · '+part.label,kind:part.kind})
   }
   return result
  }
  if(kind==='artifact'){
   try{const files=this.app.flow.artifactFiles(asset),html=files[asset.entryPath]?.content.toString()??'';return rawParts(html)}catch{return[]}
  }
  if(kind==='product'){
   const doc=asset.document??{},result:RevisionPart[]=[]
   for(const [index,section] of (doc.sections??[]).entries())result.push({id:'section:'+index,label:'章节 '+(section?.title??index),kind:'section'})
   for(const [index,flow] of (doc.flows??[]).entries())result.push({id:'flow:'+index,label:'流程 '+(flow?.name??index),kind:'flow'})
   for(const [field,label] of [['title','标题'],['overview','总览'],['personas','用户与目标'],['acceptance','逐项验收'],['outOfScope','不在范围'],['risks','风险与待验证']])result.push({id:'field:'+field,label:'字段 '+label,kind:'field'})
   return result
  }
  const doc=asset.document??{},result:RevisionPart[]=[]
  for(const shot of doc.shots??[])result.push({id:'shot:'+shot.id,label:'镜头 '+(shot.id??'')+' · '+(String(shot.prompt??'').slice(0,36)||'无提示'),kind:'shot'})
  for(const [field,label] of [['title','剧名'],['logline','一句话故事'],['script','剧本'],['visuals','视觉设定'],['imagePrompts','图片提示词'],['acceptance','逐项验收']])result.push({id:'field:'+field,label:'字段 '+label,kind:'field'})
  return result
 }
 private replacementOf(kind:TargetKind,asset:any,project:string){
  return this.app.flow.assets.list(kind,project).find((candidate:any)=>candidate.id!==asset.id&&(candidate.previousRef??candidate.lineage?.previousRef)?.contentHash===asset.contentHash)
 }
 private displayVersion(kind:TargetKind,asset:any,project:string){
  let sequence=asset.revision,node=asset;const seen=new Set<string>()
  for(let n=0;n<64;n++){
   const ref=node.previousRef??node.lineage?.previousRef;if(!ref||seen.has(ref.contentHash))break
   seen.add(ref.contentHash)
   try{const prior=this.app.flow.assets.read(kind,ref,project);if(prior.id!==node.id)sequence+=prior.revision;node=prior}catch{break}
  }
  return{revision:asset.revision,sequence,label:'v'+sequence}
 }
 private target(kind:TargetKind,asset:any,project:string){
  const binding=this.bindingOf(kind,asset,project)
  const current=this.app.flow.assets.current(kind,asset.id,project)
  return{kind,ref:toRef(asset),label:kind==='artifact'?'DEMO 页面 '+this.app.flow.assets.current('project',project).positioning:targetLabel(kind,asset),requirementsRef:binding??null,compatibility:binding?requirementsCompatibility(this.app,binding,project):{applicable:false,reasons:['未绑定确认需求；作为历史/工程产物仍可查看，重做须选择当前需求。']},isCurrent:current.contentHash===asset.contentHash&&!this.replacementOf(kind,asset,project),partIds:this.partsFor(kind,asset,project),supersedes:asset.previousRef??null,version:this.displayVersion(kind,asset,project),...(kind==='variants'?{candidates:[...(asset.eligible??[]),...(asset.exploratory??[])].map((candidate:any)=>({id:candidate.id,label:candidate.title??candidate.id,eligibility:candidate.eligibility??'unknown'}))}:{})}
 }
 /** Read-only view of one exact output revision. Never substitutes the current revision. */
 private output(args:any,project:string){
  this.project(project,false)
  const source=args?.source
  if(!isObject(source)||typeof source.kind!=='string'||!(KINDS as readonly string[]).includes(source.kind))fail('INVALID_SOURCE')
  validateRef(source.ref)
  const kind=source.kind as TargetKind,ref=source.ref as Ref
  const asset=this.app.flow.assets.read(kind,ref,project)
  if(asset.projectId&&asset.projectId!==project)fail('NOT_FOUND')
  let current:any
  try{current=this.app.flow.assets.current(kind,asset.id,project)}catch{current=undefined}
  const binding=this.bindingOf(kind,asset,project)
  const compatibility=binding?requirementsCompatibility(this.app,binding,project):{applicable:false,reasons:['未绑定确认需求；作为历史/工程产物仍可查看。']}
  let exposed:any
  if(kind==='variants'){
   exposed=this.variantOutput(asset,project)
  }else if(kind==='artifact'){
   // The UI already has a preview endpoint that materializes project files safely.
   exposed={id:asset.id,revision:asset.revision,contentHash:asset.contentHash,projectId:asset.projectId,specRef:asset.specRef??null,requirementsRef:binding??null,updated:asset.updated??null,resourceCount:Array.isArray(asset.resources)?asset.resources.length:0}
  }else{
   exposed=clone(asset)
  }
  const result:any={kind,ref:toRef(asset),asset:exposed,compatibility,isCurrent:Boolean(current&&current.contentHash===asset.contentHash&&!this.replacementOf(kind,asset,project)),readOnly:true,version:this.displayVersion(kind,asset,project),supersedes:asset.previousRef??null}
  result.evidence=outputEvidence(this.app,kind,asset,project,result.isCurrent&&compatibility.applicable)
  if(kind==='variants')result.preview={kind:'variants',ref:toRef(asset),candidates:exposed.candidates.map((candidate:any)=>({id:candidate.id,title:candidate.title}))}
  if(kind==='artifact')result.preview={kind:'artifact',ref:toRef(asset)}
  return result
 }
 private variantOutput(asset:any,project:string){
  const filesFor=(candidate:any)=>(candidate.imageManifest?.files??[]).map((file:any)=>{
   const query=new URLSearchParams({project,set:asset.id,revision:String(asset.revision),hash:asset.contentHash,candidate:candidate.id,file:String(file.name)})
   return{name:file.name,hash:file.hash,bytes:file.bytes??null,url:'/kb-app/asset?'+query.toString()}
  })
  const view=(candidate:any)=>({
   id:candidate.id,title:candidate.title,rationale:candidate.rationale,tradeoff:candidate.tradeoff,eligibility:candidate.eligibility??'unknown',
   htmlHash:candidate.htmlHash,qualityRunRef:candidate.qualityRunRef??null,revisionNote:candidate.revisionNote??null,previousCandidateHash:candidate.previousCandidateHash??null,
   imageManifest:{viewport:candidate.imageManifest?.viewport??null,files:filesFor(candidate)},imageFiles:filesFor(candidate),
   designSourceUrl:'/kb-app/asset?'+new URLSearchParams({project,set:asset.id,revision:String(asset.revision),hash:asset.contentHash,candidate:candidate.id,file:'design.html'}).toString(),
   knowledgeRefs:candidate.knowledgeRefs??candidate.imageManifest?.knowledgeRefs??[],
  })
  const eligible=(asset.eligible??[]).map(view),exploratory=(asset.exploratory??[]).map(view),candidates=[...eligible,...exploratory]
  return{
   id:asset.id,revision:asset.revision,contentHash:asset.contentHash,projectId:asset.projectId,
   requirementsRef:asset.requirementsRef??null,requirementMatrix:asset.requirementMatrix??[],outputKind:asset.outputKind??null,
   projectRef:asset.projectRef??null,designBriefRef:asset.designBriefRef??null,constraintsHash:asset.constraintsHash??null,tokensHash:asset.tokensHash??null,
   matrixRefs:asset.matrixRefs??[],criteria:asset.criteria??[],viewports:asset.viewports??[],sourceRefs:asset.sourceRefs??[],
   eligible,exploratory,candidates,excluded:asset.excluded??[],blockers:asset.blockers??[],revisionRequest:asset.revisionRequest??null,updated:asset.updated??null,
  }
 }
 targets(project:string){
  this.project(project,false)
  const targets:any[]=[],warnings:string[]=[]
  for(const kind of KINDS){
   let assets:any[]=[]
   try{assets=this.app.flow.assets.list(kind,project)}catch{warnings.push('无法读取 '+kind+' 产物；已跳过，不影响其他成果。');continue}
   for(const asset of assets)try{targets.push(this.target(kind,asset,project))}catch(error){warnings.push((error as any).code??'TARGET_UNAVAILABLE')}
  }
  return{targets,warnings}
 }
 /** Compare two exact matrix revisions of the same requirements session. */
 async impact(args:any,project:string){
  this.project(project,false)
  const requirementsRef=args.requirementsRef
  validateRef(requirementsRef)
  const current=assertRequirementsConfirmed(this.app,requirementsRef,project)
  let sourceRef:Ref|undefined=args.sourceRequirementsRef
  if(sourceRef)validateRef(sourceRef)
  else{
   if(current.revision<=1)fail('SOURCE_REQUIREMENTS_REQUIRED',{message:'缺少原需求版本；请提供生成该成果时绑定的需求 ref。'})
   const prior=this.app.kb.assets.history('requirements',current.id,current.revision-1,project)
   sourceRef=toRef(prior)
  }
  const previous=this.app.kb.assets.read('requirements',sourceRef,project)
  if(previous.id!==current.id)fail('REQUIREMENTS_REF_MISMATCH',{message:'当前需求与原需求不属于同一会话，不能串线比较。'})
  if(sourceRef.revision>=current.revision)fail('REQUIREMENTS_REF_MISMATCH',{message:'原需求版本必须早于当前确认版本。'})
  const baseline=this.matrixChanges(previous,current)
  const emptyChanges=()=>({added:[] as any[],changed:[] as any[],removed:[] as any[],changedIds:new Set<string>()})
  const impacts:any[]=[]
  for(const target of this.targets(project).targets){
   let refs:string[]|undefined
   try{refs=this.requirementIdsOf(target.kind,target.ref,project)}catch{refs=undefined}
   const bound=target.requirementsRef
   if(bound&&bound.id!==current.id){
    impacts.push({kind:target.kind,label:target.label,ref:target.ref,current:false,affected:false,compatibility:target.compatibility,matchedRequirementIds:[],targetRequirementIds:refs??[],comparedRequirementsRef:bound,sourceRequirementsRef:bound,changes:{added:[],changed:[],removed:[]},reason:'该成果属于其他需求会话，不参与本轮重做。',canRedo:false,partIds:target.partIds})
    continue
   }
   const isCurrent=Boolean(bound&&bound.contentHash===current.contentHash)
   // Compare each output against the exact requirements revision it was bound to,
   // never against one baseline diff reused for every output.
   let comparedRef:Ref=bound??sourceRef
   let changes=emptyChanges()
   if(!isCurrent){
    if(bound){
     try{const targetPrevious=this.app.kb.assets.read('requirements',bound,project);changes=this.matrixChanges(targetPrevious,current)}
     catch{changes=baseline}
    }else changes=baseline
   }
   const matched=refs?refs.filter(id=>changes.changedIds.has(id)):[]
   const addedIds=changes.added.map((row:any)=>String(row.id))
   const unmapped=!refs||refs.length===0
   const affected=!isCurrent&&(matched.length>0||addedIds.length>0||unmapped)
   const compared=`对照 ${refText(comparedRef)}`
   const reason=isCurrent?'绑定当前已确认需求。'
    :matched.length?`${compared}，需求 ${matched.join('、')} 已变更或删除；该产物绑定旧需求版本，保留为历史，未重做前不得视为当前有效。`
    :addedIds.length?`${compared}，当前确认矩阵新增 ${addedIds.join('、')}；该成果绑定版本未覆盖新增条目，未重做前保留历史。`
    :unmapped?`${compared}，无法把旧产物映射到具体需求 ID，保守标记为受影响；未重做前保留历史。`
    :!changes.changed.length&&!changes.removed.length?`${compared}，需求版本有更新但矩阵内容没有差异；可保留现状，不必重做。`
    :`${compared}，需求版本已变化但未直接映射到该产物的需求条目；仍保留为历史，不视为当前有效。`
   impacts.push({kind:target.kind,label:target.label,ref:target.ref,current:isCurrent,affected,compatibility:target.compatibility,matchedRequirementIds:matched,targetRequirementIds:refs??[],comparedRequirementsRef:comparedRef,sourceRequirementsRef:comparedRef,changes:{added:changes.added,changed:changes.changed,removed:changes.removed},reason,canRedo:affected,partIds:target.partIds})
  }
  return{requirementsRef:toRef(current),sourceRequirementsRef:sourceRef,changes:{added:baseline.added,changed:baseline.changed,removed:baseline.removed},impacts,warnings:baseline.added.length||baseline.changed.length||baseline.removed.length?[]:['新旧需求矩阵没有差异。']}
 }
 private matrixChanges(previous:any,current:any){
  const oldRows=new Map<string,any>((previous.matrix??[]).map((row:any)=>[String(row.id),row])),newRows=new Map<string,any>((current.matrix??[]).map((row:any)=>[String(row.id),row]))
  const added:any[]=[],changed:any[]=[],removed:any[]=[]
  for(const [id,row] of newRows)if(!oldRows.has(id))added.push({id,requirement:row.requirement,priority:row.priority,acceptance:row.acceptance??null,status:row.status??null})
  for(const [id,row] of oldRows)if(!newRows.has(id))removed.push({id,requirement:row.requirement,priority:row.priority??null,acceptance:row.acceptance??null})
  for(const [id,row] of newRows){
   const old=oldRows.get(id);if(!old)continue
   const fields=['requirement','acceptance','priority','status','dimension','needsReview'].filter(field=>(field==='needsReview'?(old.needsReview===true)!==(row.needsReview===true):old[field]!==row[field]))
   if(fields.length)changed.push({id,fields,before:Object.fromEntries(fields.map(field=>[field,old[field]??null])),after:Object.fromEntries(fields.map(field=>[field,row[field]??null]))})
  }
  return{added,changed,removed,changedIds:new Set<string>([...changed.map(row=>row.id),...removed.map(row=>row.id)])}
 }
 private requirementIdsOf(kind:TargetKind,ref:Ref,project:string):string[]{
  const asset=this.app.flow.assets.read(kind,ref,project)
  if(kind==='variants'){if(Array.isArray(asset.requirementMatrix))return asset.requirementMatrix.map((row:any)=>String(row.id));return[]}
  if(kind==='product'){const doc=asset.document??{};return [...new Set([...(doc.flows??[]).flatMap((flow:any)=>flow.requirementIds??[]),...(doc.sections??[]).flatMap((section:any)=>section.requirementIds??[]),...(doc.acceptance??[]).map((row:any)=>row.requirementId)].filter(Boolean).map(String))]}
  if(kind==='drama'){const doc=asset.document??{};return [...new Set([...(doc.shots??[]).flatMap((shot:any)=>shot.requirementIds??[]),...(doc.acceptance??[]).map((row:any)=>row.requirementId)].filter(Boolean).map(String))]}
  const files=this.app.flow.artifactFiles(asset),html=files[asset.entryPath]?.content.toString()??''
  const ids:any[]=[];for(const part of rawParts(html))if(part.id.startsWith('requirement:'))ids.push(part.id.slice(12))
  return [...new Set(ids.map(String))]
 }
 private conversationFor(project:string,kind:TargetKind,ref:Ref):any[]{
  const rows=this.listJobs(project).sort((a,b)=>String(a.createdAt).localeCompare(String(b.createdAt))),turns:any[]=[]
  for(const job of rows){
   if(job.status!=='completed')continue
   const sameSource=job.source?.kind===kind&&job.source?.ref?.id===ref.id&&job.source?.ref?.contentHash===ref.contentHash
   const produced=(job.newRefs??[]).some((item:any)=>item.id===ref.id&&item.contentHash===ref.contentHash)
   if(sameSource||produced)for(const turn of job.turns??[])if(turn?.role==='user')turns.push(turn)
  }
  return turns.slice(-20)
 }
 async call(action:string,args:any,project?:string):Promise<any>{
  if(this.closed)fail('APPLICATION_CLOSED')
  if(!project)fail('PROJECT_CONTEXT_REQUIRED')
  if(args===undefined||args===null)args={}
  if(!isObject(args))fail('INVALID_ARGUMENTS')
  switch(action){
   case 'studio.revisions.targets':return this.targets(project)
   case 'studio.revisions.output':return this.output(args,project)
   case 'studio.revisions.impact':return this.impact(args,project)
   case 'studio.revisions.start':return this.start(args,project)
   case 'studio.revisions.redo':return this.redo(args,project)
   case 'studio.revisions.videoReuse':return this.videoReuse(args,project)
   case 'studio.revisions.list':return{jobs:this.listJobs(project).slice(0,Math.min(100,Number.isInteger(args.limit)?Math.max(1,args.limit):100))}
   case 'studio.revisions.get':return this.job(String(args.id??''),project)
   case 'studio.revisions.cancel':return this.cancel(String(args.id??''),project)
   case 'studio.revisions.retry':return this.retry(String(args.id??''),project)
   default:fail('INVALID_ACTION',{action})
  }
 }
 private async start(args:any,project:string):Promise<any>{
  this.project(project,true)
  if(this.active(project))fail('PROJECT_TASK_RUNNING',{message:'当前项目已有修订任务在执行，请等待完成或先取消。'})
  const source=this.normalizeSource(args.source)
  validateRef(args.requirementsRef)
  const session=assertRequirementsConfirmed(this.app,args.requirementsRef,project)
  const asset=this.app.flow.assets.read(source.kind,source.ref,project)
  const current=this.app.flow.assets.current(source.kind,source.ref.id,project)
  if(current.contentHash!==source.ref.contentHash||current.revision!==source.ref.revision||this.replacementOf(source.kind,asset,project))fail('STALE_SOURCE',{message:'源成果已有更新版本；请以最新版本为源继续修改。'})
  const bound=this.bindingOf(source.kind,asset,project)
  if(bound&&bound.contentHash!==session.contentHash)fail('SOURCE_REQUIREMENTS_CHANGED',{message:'源成果绑定的需求版本与当前确认版本不一致；请先预览影响并选择重做，不能把旧需求产物悄悄刷新。'})
  const message=cleanText(args.message,MAX_MESSAGE,'INVALID_MESSAGE')
  const scope=args.scope==='partial'?'partial':'all'
  if(args.scope!==undefined&&!['partial','all'].includes(args.scope))fail('INVALID_SCOPE')
  let requested=partIds(args.partIds)
  const available=this.partsFor(source.kind,asset,project),allowed=new Set(available.map(part=>part.id))
  if(source.candidateId&&source.kind==='variants'){
   if(![...(asset.eligible??[]),...(asset.exploratory??[])].some((candidate:any)=>candidate.id===source.candidateId))fail('NOT_FOUND')
   if(scope==='partial'&&!requested.length)requested=['candidate:'+source.candidateId]
  }
  if(scope==='partial'){
   if(!requested.length)fail('REVISION_SCOPE_INVALID',{message:'局部修改必须选择明确范围。',availablePartIds:available.map(part=>part.id)})
   if(!available.length)fail('REVISION_SCOPE_UNSAFE',{message:'该成果没有可安全定位的局部范围，请选择全部重做。',availablePartIds:[]})
   const invalid=requested.filter(id=>!allowed.has(id))
   if(invalid.length)fail('REVISION_SCOPE_INVALID',{message:'选择的修改范围不在该成果可定位范围内。',invalidPartIds:invalid,availablePartIds:available.map(part=>part.id)})
  }else requested=[]
  const prior=this.conversationFor(project,source.kind,source.ref),turns=[...prior,{role:'user',text:message,at:now()}]
  const controller=new AbortController(),job=this.save({
   id:'revisionjob-'+randomUUID(),kind:'revision',targetKind:source.kind,projectId:project,status:'running',createdAt:now(),
   source,requirementsRef:toRef(session),sourceRequirementsRef:bound??null,message,scope,partIds:requested,
   turns,conversation:prior,knowledgeRefs:this.knowledgeOf(source.kind,asset,project),newRefs:[],resultRefs:[],taskIds:[],sessionIds:[],
   messageText:'正在基于原成果和反馈执行修订。',
  })
  this.launch(job,asset,controller)
  return job
 }
 private normalizeSource(raw:any){
  if(!isObject(raw)||typeof raw.kind!=='string'||!(KINDS as readonly string[]).includes(raw.kind))fail('INVALID_SOURCE')
  validateRef(raw.ref)
  if(raw.candidateId!==undefined&&(typeof raw.candidateId!=='string'||!validToken(raw.candidateId)))fail('INVALID_SOURCE')
  return{kind:raw.kind as TargetKind,ref:raw.ref as Ref,...(raw.candidateId?{candidateId:raw.candidateId}:{})}
 }
 private launch(job:any,asset:any,controller:AbortController){
  this.controllers.set(job.id,controller)
  const promise=(async()=>{
   const taskIds:string[]=[],sessionIds:string[]=[]
   const onTask=(id:string)=>{if(typeof id==='string'&&id&&!taskIds.includes(id)){taskIds.push(id);job.taskIds=[...taskIds];this.save(job)}}
   try{
    let result:any
    if(job.source.kind==='variants'){
     const selections:string[]=job.partIds.length?job.partIds:[]
     const byCandidate=new Map<string,{candidateId:string;whole:boolean;selectors:string[]}>()
     if(job.scope==='all')for(const candidate of [...(asset.eligible??[]),...(asset.exploratory??[])])byCandidate.set(candidate.id,{candidateId:candidate.id,whole:true,selectors:[]})
     for(const part of selections){
      if(part.startsWith('candidate:')){
       const rest=part.slice(10),split=rest.indexOf('::')
       const candidateId=split<0?rest:rest.slice(0,split),raw=split<0?null:rest.slice(split+2)
       if(!candidateId)fail('REVISION_SCOPE_INVALID')
       const entry=byCandidate.get(candidateId)??{candidateId,whole:false,selectors:[]}
       if(!raw)entry.whole=true;else entry.selectors.push(selectorFor(raw))
       byCandidate.set(candidateId,entry)
      }else fail('REVISION_SCOPE_INVALID',{partId:part})
     }
     result=await this.app.visual.reviseVariants({setRef:job.source.ref,selections:[...byCandidate.values()],message:job.message,scope:job.scope,partIds:job.partIds,conversation:job.conversation,requirementsRef:job.requirementsRef},job.projectId,{signal:controller.signal,onTask})
     result.newRefs=[toRef(result.set)]
     result.resultReports=[]
    }else if(job.source.kind==='artifact'){
     const selectors=job.partIds.map(selectorFor)
     result=await this.app.visual.reviseArtifact(asset,{message:job.message,scope:job.scope,partIds:job.partIds,selectors,conversation:job.conversation,requirementsRef:job.requirementsRef},job.projectId,{signal:controller.signal,onTask})
     result.newRefs=[toRef(result.artifact)]
     result.resultReports=result.report?[toRef(result.report)]:[]
    }else if(job.source.kind==='product'){
     result=await this.app.product.revise(asset,{message:job.message,scope:job.scope,partIds:job.partIds,conversation:job.conversation,requirementsRef:job.requirementsRef},job.projectId,{signal:controller.signal,onTask})
     result.newRefs=[toRef(result.product)]
    }else{
     result=await this.app.drama.revise(asset,{message:job.message,scope:job.scope,partIds:job.partIds,conversation:job.conversation,requirementsRef:job.requirementsRef},job.projectId,{signal:controller.signal,onTask})
     result.newRefs=[toRef(result.plan)]
    }
    if(controller.signal.aborted)fail('AGENT_CANCELLED')
    assertRequirementsCurrent(this.app,job.requirementsRef,job.projectId)
    if(job.source.kind==='variants'&&this.sourceChanged(job))fail('SOURCE_CHANGED')
    for(const id of result.taskIds??[])onTask(id)
    for(const id of result.sessionIds??[])if(typeof id==='string'&&!sessionIds.includes(id))sessionIds.push(id)
    const knowledgeRefs=this.normalizedRefs(result.knowledgeRefs??[])
    const revision=this.app.kb.assets.save('revision',{
     id:'revision-'+randomUUID(),projectId:job.projectId,sourceKind:job.source.kind,sourceRef:job.source.ref,sourceRequirementsRef:job.sourceRequirementsRef,
     requirementsRef:job.requirementsRef,message:job.message,scope:job.scope,partIds:job.partIds,turns:job.turns,conversation:job.conversation,
     knowledgeRefs,newRefs:result.newRefs,resultReports:result.resultReports??[],taskIds:[...taskIds],sessionIds,preserved:result.preserved??[],status:'completed',at:now(),
    },0,undefined,job.projectId)
    this.save({...job,status:'completed',newRefs:result.newRefs,resultRefs:result.newRefs,resultReports:result.resultReports??[],preserved:result.preserved??[],warnings:result.warnings??[],knowledgeRefs,taskIds:[...taskIds],sessionIds,revisionRef:toRef(revision),messageText:'修订已完成，旧版本仍可查看。'})
   }catch(error){
    const cancelled=controller.signal.aborted||(error as any)?.code==='AGENT_CANCELLED'
    this.save({...job,status:cancelled?'cancelled':'failed',error:{code:cancelled?'AGENT_CANCELLED':(error as any).code??'REVISION_FAILED',...(error as any).details!==undefined?{details:(error as any).details}:{},message:String((error as any).details?.message??(error as any).message??'')},messageText:cancelled?'修订已取消；旧成果保留。':'修订失败；旧成果保留且仍可查看。',finishedAt:now()})
   }finally{this.controllers.delete(job.id)}
  })()
  this.running.add(promise);void promise.finally(()=>this.running.delete(promise))
 }
 /** Check that a source snapshot has not been superseded while the model was running. */
 private sourceChanged(job:any):boolean{
  try{const current=this.app.flow.assets.current(job.source.kind,job.source.ref.id,job.projectId);return current.contentHash!==job.source.ref.contentHash}catch{return true}
 }
 private cancel(id:string,project:string){
  const job=this.job(id,project)
  if(!ACTIVE.has(job.status))return job
  this.controllers.get(job.id)?.abort()
  for(const delegated of job.delegatedTaskIds??[])this.cancelDelegated(delegated,project)
  return this.save({...job,status:'cancelled',messageText:'修订已取消；旧成果保留。',finishedAt:now()})
 }
 private cancelDelegated(id:string,project:string){
  try{
   if(id.startsWith('productjob-'))void this.app.product.call('studio.product.cancel',{id},project).catch(()=>{})
   else if(id.startsWith('dramajob-'))void this.app.drama.call('studio.drama.cancel',{id},project).catch(()=>{})
   else if(id.startsWith('visual-'))void this.app.visual.call('studio.cancel',{id},project).catch(()=>{})
  }catch{}
 }
 private redoKey(target:any){return target?.kind+':'+target?.ref?.id+':'+target?.ref?.revision+':'+target?.ref?.contentHash}
 private pendingRedoTargets(job:any){
  const targets=job.targets??(job.results??[]).map((row:any)=>row.target).filter(Boolean)
  const completed=new Set((job.results??[]).filter((row:any)=>row.status==='completed'&&row.target).map((row:any)=>this.redoKey(row.target)))
  return (Array.isArray(targets)?targets:[]).filter((target:any)=>!completed.has(this.redoKey(target)))
 }
 private async retry(id:string,project:string){
  const job=this.job(id,project)
  const pending=job.mode==='redo'?this.pendingRedoTargets(job):[]
  const partiallyCompleted=job.mode==='redo'&&job.status==='completed'&&pending.length>0
  if(!['failed','cancelled','interrupted','stale'].includes(job.status)&&!partiallyCompleted)fail('INVALID_JOB_STAGE',{status:job.status})
  if(job.mode==='redo'){
   if(!pending.length)fail('INVALID_JOB_STAGE',{message:'上一批次没有未完成的目标，无需重试。'})
   return this.redo({requirementsRef:job.requirementsRef,targets:pending,message:job.message,retryOf:job.id,previousResults:clone(job.results??[]),previousFailed:clone(job.failed??[])},project)
  }
  if(!job.source)fail('INVALID_JOB_STAGE',{message:'任务缺少源成果，不能重试。'})
  return this.start({source:job.source,requirementsRef:job.requirementsRef,message:job.message,scope:job.scope,partIds:job.partIds},project)
 }
 /** Requirements redo: one explicit batch, no implicit all-output regeneration. */
 private async redo(args:any,project:string):Promise<any>{
  this.project(project,true)
  validateRef(args.requirementsRef)
  const session=assertRequirementsConfirmed(this.app,args.requirementsRef,project)
  if(!Array.isArray(args.targets)||!args.targets.length||args.targets.length>MAX_TARGETS)fail('INVALID_TARGETS',{message:'请选择至少一个、最多 '+MAX_TARGETS+' 个真实受影响成果。'})
  const targets=args.targets.map((target:any)=>{if(!isObject(target)||typeof target.kind!=='string'||!(KINDS as readonly string[]).includes(target.kind))fail('INVALID_TARGETS');validateRef(target.ref);return{kind:target.kind as TargetKind,ref:target.ref as Ref}})
  for(const target of targets){const asset=this.app.flow.assets.read(target.kind,target.ref,project),bound=this.bindingOf(target.kind,asset,project);if(bound&&bound.id!==session.id)fail('REQUIREMENTS_REF_MISMATCH',{message:'所选成果属于其他需求会话，不能使用本会话需求重做。'})}
  if(this.active(project))fail('PROJECT_TASK_RUNNING')
  const retryOf=typeof args.retryOf==='string'&&args.retryOf?args.retryOf:null
  const previousResults=retryOf&&Array.isArray(args.previousResults)?clone(args.previousResults):[]
  const previousFailed=retryOf&&Array.isArray(args.previousFailed)?clone(args.previousFailed):[]
  const message=typeof args.message==='string'?sanitize(args.message).slice(0,MAX_MESSAGE):''
  const controller=new AbortController(),job=this.save({id:'revisionjob-'+randomUUID(),kind:'revision',mode:'redo',targetKind:'batch',projectId:project,status:'running',createdAt:now(),source:null,requirementsRef:toRef(session),sourceRequirementsRef:null,targets:clone(targets),message,scope:'all',partIds:[],turns:message.trim()?[{role:'user',text:message.trim(),at:now()}]:[],conversation:[],knowledgeRefs:[],newRefs:[],resultRefs:[],taskIds:[],delegatedTaskIds:[],sessionIds:[],results:[],failed:[],...(retryOf?{retryOf,previousResults,previousFailed}:{}),messageText:retryOf?'正在重试上一批次中未完成的 '+targets.length+' 个成果；已完成结果保留，不会重复生成。':'正在按当前确认需求逐项重做所选成果。'})
  this.controllers.set(job.id,controller)
  const onDelegated=(delegated:string)=>{
   if(typeof delegated!=='string'||!delegated)return
   job.delegatedTaskIds=[...new Set([...(job.delegatedTaskIds??[]),delegated])]
   this.save(job)
   if(controller.signal.aborted)this.cancelDelegated(delegated,project)
  }
  const promise=(async()=>{
   const results:any[]=[],failed:any[]=[]
   try{
    for(const target of targets){
     if(controller.signal.aborted)break
     try{
      const result=await this.redoOne(project,session,target,controller.signal,message,onDelegated)
      results.push({target,status:'completed',...result})
     }catch(error){
      if(controller.signal.aborted)break
      const info={code:(error as any).code??'REVISION_REDO_FAILED',message:String((error as any).details?.message??(error as any).message??'')}
      results.push({target,status:'failed',error:info});failed.push({kind:target.kind,ref:target.ref,error:info})
     }
     job.results=clone(results);job.failed=clone(failed);this.save(job)
    }
    if(controller.signal.aborted)this.save({...job,status:'cancelled',results,failed,knowledgeRefs:this.normalizedRefs(results.flatMap((row:any)=>row.knowledgeRefs??[])),messageText:'批次重做已取消；已完成项保留，旧成果不失效。',finishedAt:now()})
    else this.save({...job,status:results.length&&results.some((row:any)=>row.status==='completed')?'completed':'failed',results,failed,newRefs:results.flatMap((row:any)=>row.resultRefs??[]),resultRefs:results.flatMap((row:any)=>row.resultRefs??[]),taskIds:[...new Set([...(job.delegatedTaskIds??[]),...results.flatMap((row:any)=>row.delegatedTaskIds??[])])],knowledgeRefs:this.normalizedRefs(results.flatMap((row:any)=>row.knowledgeRefs??[])),messageText:retryOf?(failed.length?'重试完成，但仍有未完成项已单列；此前完成结果保留，未全量重跑。':'上一批次未完成项已重试完成；此前完成结果保留，未全量重跑。'):failed.length?'部分成果重做成功，失败项已单列；旧成果仍可查看。':'所选成果已按当前确认需求重做。',finishedAt:now()})
   }catch(error){this.save({...job,status:controller.signal.aborted?'cancelled':'failed',error:{code:(error as any).code??'REVISION_REDO_FAILED',message:String((error as any).message??'')},results,failed,finishedAt:now()})}
   finally{this.controllers.delete(job.id)}
  })()
  this.running.add(promise);void promise.finally(()=>this.running.delete(promise))
  return job
 }
 private async redoOne(project:string,session:any,target:{kind:TargetKind;ref:Ref},signal:AbortSignal,message:string,onDelegated:(id:string)=>void):Promise<any>{
  const source=this.app.flow.assets.read(target.kind,target.ref,project)
  if(signal.aborted)fail('AGENT_CANCELLED')
  if(target.kind==='product'){
   const brief=this.app.experience.briefFromRequirements(toRef(session),project,'product',1),knowledgeRefs=this.normalizedRefs((brief.knowledge??[]).map((item:any)=>item.ref))
   const sub=await this.app.product.call('studio.product.start',{briefRef:toRef(brief),previousRef:target.ref,message},project)
   onDelegated(sub.id)
   const done=await this.waitFor(()=>this.app.product.list(project).jobs.find((row:any)=>row.id===sub.id),signal)
   if(done.status!=='completed')fail(done.error?.code??'PRODUCT_REDO_FAILED',{message:done.message??'产品方案重做失败。'})
   return{resultRefs:[done.resultRef],delegatedTaskIds:[sub.id],knowledgeRefs}
  }
  if(target.kind==='drama'){
   const brief=this.app.experience.briefFromRequirements(toRef(session),project,'drama',1),knowledgeRefs=this.normalizedRefs((brief.knowledge??[]).map((item:any)=>item.ref))
   const sub=await this.app.drama.call('studio.drama.start',{briefRef:toRef(brief),previousRef:target.ref,message},project)
   onDelegated(sub.id)
   const done=await this.waitFor(()=>this.app.drama.list(project).jobs.find((row:any)=>row.id===sub.id),signal)
   if(done.status!=='completed')fail(done.error?.code??'DRAMA_REDO_FAILED',{message:done.message??'短剧计划重做失败。'})
   return{resultRefs:[done.resultRef],delegatedTaskIds:[sub.id],knowledgeRefs}
  }
  if(target.kind==='variants'){
   const outputKind=source.outputKind==='demo'?'demo':'ui'
   const brief=this.app.experience.briefFromRequirements(toRef(session),project,outputKind,this.app.designLibrary.plan(project)?.directions.length??1)
   const done=await this.app.visual.redoVariants(source,brief,project,message,{signal})
   return{resultRefs:[toRef(done.set)],taskIds:done.taskIds,delegatedTaskIds:[],setRef:toRef(done.set),knowledgeRefs:this.normalizedRefs([...(done.knowledgeRefs??[]),...(brief.knowledge??[]).map((item:any)=>item.ref)])}
  }
  // DEMO redo keeps the already selected design/spec. It never selects a new
  // design candidate on the user's behalf.
  let spec:any
  try{spec=this.app.flow.assets.read('spec',source.specRef,project)}catch{fail('SELECTION_REQUIRED',{message:'该 DEMO 没有可沿用的已选规范；请先由用户明确选择设计方案，不能自动代替。'})}
  const brief=this.app.experience.briefFromRequirements(toRef(session),project,'demo',this.app.designLibrary.plan(project)?.directions.length??1)
  const done=await this.app.visual.redoArtifact(source,spec,session,message,project,{signal})
  return{resultRefs:[toRef(done.artifact)],resultReports:[toRef(done.report)],delegatedTaskIds:[],setRef:spec.designSetRef??null,specRef:toRef(done.spec),taskIds:done.taskIds,knowledgeRefs:this.normalizedRefs([...(done.knowledgeRefs??[]),...(brief.knowledge??[]).map((item:any)=>item.ref)])}
 }
 private async waitFor(fn:()=>any,signal:AbortSignal,timeoutMs=600000):Promise<any>{
  const started=Date.now()
  while(true){
   if(signal.aborted)fail('AGENT_CANCELLED')
   const value=fn()
   if(value&&!ACTIVE.has(value.status))return value
   const remaining=timeoutMs-(Date.now()-started)
   if(remaining<=0)fail('REVISION_TIMEOUT',{message:'等待子任务完成超时；其任务记录仍可查看。'})
   await new Promise<void>((resolve,reject)=>{
    const onAbort=()=>{clearTimeout(timer);reject(new StudioError('AGENT_CANCELLED'))}
    const timer=setTimeout(()=>{signal.removeEventListener('abort',onAbort);resolve()},Math.min(250,remaining))
    signal.addEventListener('abort',onAbort,{once:true})
   })
  }
 }
 /** Preview-only; the shared safety decision lives in Drama and never renders. */
 async videoReuse(args:any,project:string){
  this.project(project,false)
  return this.app.drama.videoReuse(args,project)
 }
 stop(){
  if(this.closed)return
  for(const [id,controller]of this.controllers){
   controller.abort()
   try{const row=this.app.kb.state.db.prepare('SELECT detail_json FROM revision_jobs WHERE id=?').get(id);if(row)this.save({...JSON.parse(String(row.detail_json)),status:'interrupted',messageText:'工作台关闭：修订中断；旧成果保留。'})}catch{}
  }
  this.closed=true
 }
 async settled(){await Promise.allSettled([...this.running])}
}
