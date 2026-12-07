import type {Assets} from './assets.ts'
type BoundStore = {flow:{assets:Assets}} | {assets:Assets}
import {fail} from '../shared/errors.ts'

export function assertRequirementsCurrent(app:BoundStore,ref:any,project:string):void {
 if(!ref)return
 const assets='flow' in app?app.flow.assets:app.assets
 const snapshot=assets.read('requirements',ref,project),current=assets.current('requirements',ref.id,project)
 if(snapshot.projectId!==project||current.contentHash!==ref.contentHash)fail('REQUIREMENTS_CHANGED',{message:'需求矩阵已更新，请重新确认并依据当前矩阵准备生成。'})
}
/**
 * A revision/redo may only run from a user-confirmed matrix. AI-proposed rows,
 * rows awaiting review, or missing acceptance must not be silently treated as
 * approved just because a conversation exists.
 */
export function assertRequirementsConfirmed(app:BoundStore,ref:any,project:string){
 if(!ref)fail('REQUIREMENTS_REQUIRED')
 const assets='flow' in app?app.flow.assets:app.assets
 const session=assets.read('requirements',ref,project)
 if(session.projectId!==project)fail('NOT_FOUND')
 assertRequirementsCurrent(app,ref,project)
 const matrix=Array.isArray(session.matrix)?session.matrix:[]
 if(!matrix.length)fail('REQUIREMENT_MATRIX_EMPTY',{message:'需求矩阵为空，不能据此修改或重做成果。'})
 if(matrix.some((row:any)=>row?.needsReview===true))fail('REQUIREMENTS_NEEDS_REVIEW',{message:'需求仍有待复核项，请先复核并重新确认后再修改或重做。'})
 const must=matrix.filter((row:any)=>row?.priority==='must')
 if(!must.length)fail('NO_CONFIRMED_MUST',{message:'没有 must 需求，不能据此修改或重做成果。'})
 const invalid=must.filter((row:any)=>row?.status!=='confirmed'||typeof row?.acceptance!=='string'||!row.acceptance.trim())
 if(invalid.length)fail('NO_CONFIRMED_MUST',{message:'仍有 must 需求未确认或缺少验收条件，请先重新确认需求矩阵。',rows:invalid.map((row:any)=>({id:row?.id,status:row?.status}))})
 return session
}
export function requirementsCompatibility(app:BoundStore,ref:any,project:string){
 try{assertRequirementsCurrent(app,ref,project);return{applicable:true,reasons:[] as string[]}}
 catch{return{applicable:false,reasons:['需求矩阵已更新或不可用；此产物保留为历史版本，请重新生成。']}}
}
