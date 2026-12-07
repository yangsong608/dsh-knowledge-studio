/** Synthetic scale + unchanged historical corpus. Results are not independent human evaluation. */
import { mkdtempSync, rmSync, readFileSync, mkdirSync, writeFileSync, unlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { performance } from 'node:perf_hooks'
import { KnowledgeService } from '../src/host/knowledge.ts'
import { formatCard, contentHash } from '../src/shared/schema.ts'
const root=mkdtempSync(join(tmpdir(),'dsh-eval-')),kb=new KnowledgeService(root)
try {
 const seed=JSON.parse(readFileSync(new URL('../../kb-spike/seed.json',import.meta.url),'utf8')),extra=JSON.parse(readFileSync(new URL('../../kb-spike/seed50.json',import.meta.url),'utf8'))
 const cards=[...seed.cards,...extra.new_cards],queries=[...seed.queries,...extra.queries_b]
 const snapshot=await kb.snapshot({type:'text',text:'历史原型评测语料；只用于隔离回归，不代表已审定知识。'})
 const evidence=[{snapshotId:snapshot.id,locator:{kind:'lines',value:'1-1'}}]
 const save=(card:any)=>{const value={...card,updated:'2026-11-26T00:00:00.000Z',relations:Object.fromEntries(Object.entries(card.relations??{}).map(([k,v])=>[k,(v as any[]).map(r=>typeof r==='string'?{id:r}:r)])),schemaVersion:1,scope:'global',evidenceStrength:'inferred',evidence,constraints:card.constraints??{},revision:1,contentHash:'',...(card.type==='matrix'?{matrixRef:{id:'matrix-historical',revision:1,contentHash:'0'.repeat(64)}}:{})};value.contentHash=contentHash(value);const dir=join(root,'kb/cards',card.domain);mkdirSync(dir,{recursive:true});writeFileSync(join(dir,card.id+'.md'),formatCard(value))}
 cards.forEach(save);kb.rebuild()
 const rows=queries.map((q:any)=>{const ids=kb.query({intent:q.q,budget:10000}).hits.map((h:any)=>h.ref.id);return {...q,actual:ids,rank:ids.indexOf(q.expect)+1}})
 const historical={corpus:cards.length,queries:queries.length,hit1:rows.filter((r:any)=>r.rank===1).length,hit3:rows.filter((r:any)=>r.rank>0).length,mrr:rows.reduce((sum:number,r:any)=>sum+(r.rank?1/r.rank:0),0)/rows.length,rows}
 const scale:any[]=[]
 for(const size of [150,500,1000]) {
  for(let i=cards.length;i<size;i++)save({...cards[i%cards.length],id:'scale-'+i,title:cards[i%cards.length].title+' 样本 '+i,body:cards[i%cards.length].body+'\n合成性能样本 '+i})
  const before=performance.now();kb.rebuild();const rebuildMs=performance.now()-before,times:number[]=[]
  for(let i=0;i<60;i++){const start=performance.now();kb.query({intent:queries[i%queries.length].q});times.push(performance.now()-start)}
  const neighborTimes:number[]=[];for(let n=0;n<20;n++){const result=kb.write({cardDraft:{...cards[1],id:'neighbor-probe-'+size,schemaVersion:1,scope:'global',body:'专用近邻性能探针 '+size+' '+n,constraints:{},relations:{},evidence,evidenceStrength:'inferred'},expectedRevision:n,operationId:'probe-'+size+'-'+n});neighborTimes.push(result.neighborReviewMs)}neighborTimes.sort((a,b)=>a-b);
  times.sort((a,b)=>a-b);scale.push({cards:size,kind:'synthetic-content-repetition',rebuildMs:Math.round(rebuildMs),queryP50Ms:+times[30]!.toFixed(2),queryP95Ms:+times[57]!.toFixed(2),neighborP95Ms:+neighborTimes[18]!.toFixed(2)});unlinkSync(join(root,'kb/cards',cards[1].domain,'neighbor-probe-'+size+'.md'))
 }
 const result={evidenceKind:'historical-regression-and-synthetic-performance',independentHumanEvaluation:false,historical,scale}
 if(process.argv[2])writeFileSync(process.argv[2],JSON.stringify(result,null,2))
 console.log(JSON.stringify({...result,historical:{...historical,rows:undefined}},null,2))
} finally {kb.close();rmSync(root,{recursive:true,force:true})}
