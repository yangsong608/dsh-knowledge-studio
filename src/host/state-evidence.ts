import {contentHash} from '../shared/schema.ts'
/** State names are derived only from validated, fixed acceptance criteria. */
export function stateFilename(criterion:any){
 if(!/^requirement-[a-zA-Z0-9_-]+$/.test(criterion.id)||criterion.id.length>200)throw new Error('INVALID_STATE_ID')
 return 'state-'+criterion.id.slice('requirement-'.length)+'.png'
}
/** Recompute coverage instead of trusting a persisted complete/eligible boolean. */
export function stateEvidenceGaps(criteria:any[],candidate:any):any[]{
 const manifest=candidate.imageManifest,coverage=manifest?.stateCoverage,missing:any[]=[]
 if(!criteria.some(c=>c.kind==='acceptance_case'))missing.push({id:'state-contracts',mandatory:true,status:'unknown',reason:'confirmed_acceptance_contract_required'})
 for(const c of criteria.filter(c=>c.kind==='acceptance_unavailable'))missing.push({id:c.id,requirementId:c.requirementId,mandatory:true,status:'unknown',reason:'confirmed_acceptance_contract_required'})
 if(manifest?.sourceHash!==candidate.htmlHash||!manifest?.files?.some((f:any)=>f.name==='default.png'))missing.push({id:'state-default',mandatory:true,status:'unknown',reason:'state_evidence_required'})
 for(const criterion of criteria.filter(c=>c.kind==='acceptance_case')){
  const file=stateFilename(criterion),caseHash=contentHash({contractHash:criterion.contractHash,case:criterion.case})
  const proof=coverage?.captured?.find((p:any)=>p.id===criterion.id&&p.file===file&&p.caseHash===caseHash)
  if(!proof||!manifest?.files?.some((f:any)=>f.name===file&&f.caseHash===caseHash&&f.criterionId===criterion.id))missing.push({id:criterion.id,requirementId:criterion.requirementId,mandatory:true,status:'unknown',reason:'state_evidence_required'})
 }
 return missing
}
