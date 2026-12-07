import {randomUUID,createHash} from 'node:crypto'
import {mkdirSync,writeFileSync} from 'node:fs'
import {join,dirname} from 'node:path'
import type {Application} from './application.ts'
import {toRef} from './workflow.ts'
import {contentHash} from '../shared/schema.ts'
import {fail} from '../shared/errors.ts'
import {assertRequirementsCurrent} from './requirement-binding.ts'

/** Model output stays in a unique staging location until its checks finish. */
export async function publishRevision(app:Application,source:any,spec:any,html:string,project:string,options:{signal?:AbortSignal;sourceSpecRef?:any;replacementSpec?:any;expectedProjectRef?:any;annotations?:any}={}){
 const entryPath=join('ui',source.id,'v'+(source.revision+1),'revision-'+randomUUID(),'index.html'),path=app.kb.layout.path(join('projects',project,entryPath))
 if(options.signal?.aborted)fail('AGENT_CANCELLED')
 mkdirSync(app.kb.layout.guard(dirname(path)),{recursive:true,mode:0o700});writeFileSync(path,html,{mode:0o600})
 const candidate={id:source.id,projectId:project,specRef:toRef(spec),entryPath,resources:[{path:entryPath,hash:createHash('sha256').update(html).digest('hex')}],schemaVersion:1,revision:source.revision+1,updated:new Date().toISOString(),contentHash:''}
 candidate.contentHash=contentHash(candidate)
 const checked=await app.flow.checkArtifactCandidate({project,sourceRef:toRef(source),specRef:options.sourceSpecRef??toRef(spec),specSnapshot:spec,artifact:candidate,signal:options.signal})
 if(checked.overall==='failed')fail('REVISION_VERIFICATION_FAILED',{message:'候选页面未通过验收；原成果未替换。',issues:checked.items.filter((item:any)=>item.mandatory&&item.status==='fail').map((item:any)=>String(item.reason??item.id))})
 if(options.signal?.aborted)fail('AGENT_CANCELLED')
 // Recheck the staged bytes and both source CAS refs after all asynchronous work.
 app.flow.artifactFiles(candidate)
 if(app.flow.assets.current('artifact',source.id,project).contentHash!==source.contentHash)fail('SOURCE_CHANGED')
 const expectedSpec=options.sourceSpecRef??toRef(spec)
 if(app.flow.assets.current('spec',expectedSpec.id,project).contentHash!==expectedSpec.contentHash)fail('STALE_SPEC')
 assertRequirementsCurrent(app,spec.requirementsRef,project)
 const committedSpec=spec
 const currentProject=app.flow.assets.current('project',project)
 if(options.expectedProjectRef&&currentProject.contentHash!==options.expectedProjectRef.contentHash)fail('PROJECT_CHANGED')
 const result=app.flow.publishCheckedArtifact({projectRef:toRef(currentProject),specRef:options.sourceSpecRef??toRef(committedSpec),...(options.replacementSpec?{replacementSpec:options.replacementSpec}:{} ),entryPath,resourcePaths:[],id:source.id,expectedRevision:source.revision,sourceRef:toRef(source),signal:options.signal},{...checked,...options.annotations,checkedCandidate:{ref:toRef(candidate),resources:candidate.resources},specRef:toRef(committedSpec)})
 if(result.report.overall==='passed')for(const ref of committedSpec.sourceRefs??[])app.kb.state.event('verified',ref,project,{runRef:toRef(result.report)})
 return{...result,spec:app.flow.assets.read('spec',result.artifact.specRef,project),warnings:checked.overall==='passed'?[]:['此版已完成可执行检查，独立语义或人工对照仍有待确认项。']}
}
