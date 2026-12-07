import {assertUIPlanBinding} from './design-eligibility.ts'
import type {Application} from './application.ts'
import {summarizeOutputEvidence,type EvidenceKind} from './evidence-status.ts'
/** Build a read-only view from exact persisted references; never write status onto authority files. */
export function outputEvidence(app:Application,kind:EvidenceKind,asset:any,project:string,applicable:boolean){
 let snapshot=asset,verification:any,selection:any,binding=asset.requirementsRef
 if(kind==='variants'){
  try{assertUIPlanBinding(app.flow.assets,asset,project)}catch{applicable=false}
  verification={}
  for(const c of [...(asset.eligible??[]),...(asset.exploratory??[])])try{verification[c.id]=app.flow.assets.read('verification',c.qualityRunRef,project)}catch{}
  try{selection=app.flow.assets.list('selection',project).filter(s=>s.variantSetRef?.id===asset.id&&s.variantSetRef?.revision===asset.revision&&s.variantSetRef?.contentHash===asset.contentHash).sort((a,b)=>String(b.updated).localeCompare(String(a.updated)))[0]}catch{}
 }
 if(kind==='artifact'){
  try{const spec=app.flow.assets.read('spec',asset.specRef,project);binding=spec.requirementsRef;try{assertUIPlanBinding(app.flow.assets,spec,project)}catch{applicable=false}snapshot={...asset,requirementsRef:binding??null,requirementMatrix:spec.requirementMatrix??[],criteria:spec.criteria,viewports:spec.viewports}}catch{}
  try{verification=app.flow.assets.list('verification',project).filter(r=>r.artifactRef?.id===asset.id&&r.artifactRef?.revision===asset.revision&&r.artifactRef?.contentHash===asset.contentHash&&r.specRef?.contentHash===asset.specRef?.contentHash).sort((a,b)=>String(b.updated).localeCompare(String(a.updated)))[0]}catch{}
 }
 return summarizeOutputEvidence(kind,snapshot,{applicable:binding?(applicable?'current':'historical'):'unbound',verification,selection})
}
