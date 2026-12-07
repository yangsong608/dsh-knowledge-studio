import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
import {contentHash} from '../shared/schema.ts'
import {fail} from '../shared/errors.ts'
import {requirementCriteria} from './acceptance.ts'
import {stateEvidenceGaps} from './state-evidence.ts'
import {safeId} from './paths.ts'
export function assertUIPlanBinding(assets:{current:(kind:string,id:string,project?:string)=>any},asset:any,project:string){
 let plan:any=null
 try{plan=assets.current('ui-design-plan','ui-design-plan',project)}catch(e){if((e as any).code!=='NOT_FOUND')throw e}
 if((plan?.contentHash??null)!==(asset.uiDesignPlanRef?.contentHash??null))fail('UI_DESIGN_PLAN_CHANGED',{message:'主题或组件选择已变化，此成果不能作为当前设计继续签发。'})
}
/** One rule for the workbench, native selection and specification/publication APIs. */
export function assertRequirementCriteria(asset:any){
 if(!asset.requirementsRef)return
 const expected=requirementCriteria(asset.requirementMatrix??[])
 let valid=false
 try{valid=expected.length>0&&expected.every(c=>c.kind!=='acceptance_unavailable'&&(asset.criteria??[]).some((old:any)=>old.id===c.id&&contentHash(old)===contentHash(c)))}catch{}
 if(!valid)fail('CANDIDATE_NOT_ELIGIBLE',{message:'此成果缺少当前确认的逐项行为验收，请核对需求中的验收契约并重新检查或生成。'})
}
export function assertCandidateEvidence(set:any,candidate:any,layout:{path:(relative:string)=>string;guard:(path:string)=>string},project:string,assets?:{current:(kind:string,id:string,project?:string)=>any}){
 if(assets)assertUIPlanBinding(assets,set,project)
 if(!set.requirementsRef)return
 assertRequirementCriteria(set)
 if(stateEvidenceGaps(set.criteria,candidate).length)fail('CANDIDATE_NOT_ELIGIBLE',{message:'此成果缺少当前验收动作对应的状态图，请重新生成；重新检查不会伪补历史图片。'})
 try{
  const root=layout.path(join('projects',safeId(project),'design/images',safeId(set.id),safeId(candidate.id)))
  const source=readFileSync(layout.guard(join(root,'design.html')))
  const hash=(value:Buffer)=>createHash('sha256').update(value).digest('hex')
  if(hash(source)!==candidate.htmlHash)throw new Error('source changed')
  for(const file of candidate.imageManifest.files){if(!/^(?:default|empty|selected|state-[a-zA-Z0-9_-]+)\.png$/.test(file.name)||hash(readFileSync(layout.guard(join(root,file.name))))!==file.hash)throw new Error('state image changed')}
 }catch{fail('CANDIDATE_NOT_ELIGIBLE',{message:'设计源或状态图缺失、变更，或清单无效；请重新生成并核查后选择。'})}
}
