import type {Application} from './application.ts'
import {uiKnowledgeCategories,uiKnowledgeSources,uiKnowledgeEntries} from './ui-knowledge-catalog.ts'
import {fail} from '../shared/errors.ts'
import {toRef} from './workflow.ts'

/** Curated source excerpts remain distinct from original local component implementations. */
export async function uiKnowledgeAction(app:Application,action:string,args:any):Promise<any>{
 const stored=app.kb.store.list().cards
 if(action==='studio.uiKnowledge.list')return{
  categories:uiKnowledgeCategories,
  sources:uiKnowledgeSources.map(({text,...source})=>source),
  entries:uiKnowledgeEntries.map(entry=>({...entry,ref:stored.find(c=>c.id===entry.id)?toRef(stored.find(c=>c.id===entry.id)!):null})),
 }
 if(action!=='studio.uiKnowledge.import')fail('INVALID_ACTION')
 const ids=args?.ids??uiKnowledgeEntries.map(e=>e.id)
 if(!Array.isArray(ids)||ids.length===0||ids.length>uiKnowledgeEntries.length||ids.some(id=>typeof id!=='string'||!uiKnowledgeEntries.some(e=>e.id===id)))fail('INVALID_INPUT')
 const entries=uiKnowledgeEntries.filter(e=>ids.includes(e.id))
 // Validate the entire request before snapshots or authority writes.
 for(const entry of entries){const source=uiKnowledgeSources.find(s=>s.id===entry.sourceId);if(!source||!entry.quote||!source.text.includes(entry.quote)||!/^https:\/\//.test(source.url))fail('EVIDENCE_REQUIRED')}
 const snapshots=new Map<string,any>(),cards:any[]=[]
 for(const entry of entries){
  const existing=app.kb.store.list().cards.find(c=>c.id===entry.id)
  if(existing){cards.push(app.kb.read(toRef(existing)));continue}
  const source=uiKnowledgeSources.find(s=>s.id===entry.sourceId)!
  let snapshot=snapshots.get(source.id)
  const text=`来源：${source.title}\n原文网址：${source.url}\n版本：${source.version}\n采集：${source.fetchedAt}\n\n${source.text}`
  if(!snapshot){snapshot=await app.kb.snapshot({type:'text',format:'markdown',text});snapshots.set(source.id,snapshot)}
  const start=text.indexOf(entry.quote),line=text.slice(0,start).split('\n').length,end=line+entry.quote.split('\n').length-1
  const current=app.kb.store.list().cards.find(c=>c.id===entry.id)
  if(current){cards.push(app.kb.read(toRef(current)));continue}
  const card=app.kb.write({expectedRevision:0,operationId:'ui-system-import-'+entry.id,cardDraft:{
   schemaVersion:1,id:entry.id,domain:'ui',level:'L2',type:'insight',scope:'global',title:entry.title,intent:entry.conditions,
   body:Array.from([entry.claim,entry.conditions,entry.counterexample].join('\n')).slice(0,400).join(''),
   claim:entry.claim,conditions:entry.conditions,counterexample:entry.counterexample,confidence:0.72,evidenceStrength:'documented',
   evidence:[{snapshotId:snapshot.id,locator:{kind:'lines',value:line+'-'+end},quote:entry.quote}],
   constraints:{applicable:entry.conditions,avoid:entry.counterexample,category:entry.category},
   taxonomy:entry.category,tags:entry.tags,componentIds:entry.componentIds,
   extraction:{method:'curated-primary-source-review',sourceUrl:source.url,sourceVersion:source.version,fetchedAt:source.fetchedAt},
   relations:{},status:'active',
  }}).card
  cards.push(card)
 }
 return{cards,imported:cards.length,scope:'global',automaticProjectAdoption:false}
}
