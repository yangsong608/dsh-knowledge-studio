import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {Application} from '../src/host/application.ts'
import {ProductDesign} from '../src/host/product.ts'
import {toRef} from '../src/host/workflow.ts'
import {contentHash} from '../src/shared/schema.ts'

// Engineering fixtures exercise state protection; actual model runs are recorded separately.
const REVIEW_TASK='fixture-product-review-task',REVIEW_SESSION='fixture-product-review-session'
const supportedReview=()=>({items:[{requirementId:'search',status:'supported',reason:'方案包含查找流程，并给出输入关键词后的可执行验收。',evidence:'查看出处'}]})
function setup(t:any,run:any,options:any={}){
 const root=mkdtempSync(join(tmpdir(),'studio-product-')),calls:any[]=[]
 const wrappedRun=async(prompt:string,opts:any={})=>{
  calls.push({prompt,options:opts})
  if(opts?.kind==='review'||prompt.startsWith('PRODUCT_CONSISTENCY_REVIEW')){
   const value=typeof options.review==='function'?await options.review(prompt,opts):(options.review??supportedReview()),taskId=options.reviewTaskId??REVIEW_TASK
   opts?.onTask?.(taskId)
   return{taskId,sessionId:options.reviewSessionId??REVIEW_SESSION,text:typeof value==='string'?value:JSON.stringify(value)}
  }
  return run(prompt,opts)
 }
 const app=new Application(root,{agent:{run:wrappedRun},autoRebuild:false})
 app.flow.project('create',{id:'alpha',positioning:'知识检索产品',audience:'设计师',constraints:{platform:'desktop',entries:4,minWidth:1280,hard:[]},tokens:{background:'#ffffff',surface:'#ffffff',text:'#222222',accent:'#2859b8',spacing:16,radius:6,font:'system-ui',motion:100}})
 const matrix=[{id:'search',dimension:'核心任务',requirement:'搜索知识',priority:'must',status:'confirmed',acceptance:'输入关键词后展示相关知识',sourceTurnIds:[],origin:'manual',locked:true}]
 const session=app.flow.assets.save('requirements',{id:'requirements-test',projectId:'alpha',mode:'product',title:'检索',turns:[],matrix,questions:[]},0,undefined,'alpha')
 const brief=app.flow.assets.save('brief',{id:'brief-test',projectRef:toRef(app.flow.assets.current('project','alpha')),request:'设计知识检索',count:1,requirementsRef:toRef(session),requirementMatrix:matrix,outputKind:'product',knowledge:[],gaps:[]},0,undefined,'alpha')
 const service=new ProductDesign(app,{run:wrappedRun});t.after(()=>{service.stop();app.close();rmSync(root,{recursive:true,force:true})});return{app,service,session,brief,calls}
}
const doc={title:'知识检索方案',overview:'帮助设计师检索有出处的知识。',personas:[{name:'设计师',goal:'检索知识'}],flows:[{name:'查找知识',steps:['输入关键词','查看出处'],requirementIds:['search']}],sections:[{title:'信息架构',body:'知识列表及原文详情。',requirementIds:['search']}],acceptance:[{requirementId:'search',scenario:'输入关键词',expected:'展示相关知识'}],outOfScope:['远程协作'],risks:['检索质量待实测']}
async function finish(service:ProductDesign,id:string){for(let i=0;i<100;i++){const state=service.list('alpha').jobs.find((j:any)=>j.id===id);if(!['queued','running'].includes(state.status))return state;await new Promise(r=>setTimeout(r,10))}throw Error('job did not settle')}
test('product proposal covers each frozen requirement, persists Markdown, records the independent review, and becomes stale after edits',async t=>{
 const {app,service,session,brief}=setup(t,async()=>({taskId:'fixture-product',text:JSON.stringify(doc)}))
 const job=await service.call('studio.product.start',{briefRef:toRef(brief)},'alpha'),done=await finish(service,job.id)
 assert.equal(done.status,'completed');const result=await service.call('studio.product.get',{id:done.resultRef.id},'alpha')
 assert.equal(result.compatibility.applicable,true);assert.match(result.product.markdown,/search/);assert.match(result.product.markdown,/输入关键词/)
 assert.deepEqual(result.product.requirementsRef,toRef(session));assert.equal(result.product.execution.taskId,'fixture-product')
 assert.equal(result.product.execution.reviewTaskId,REVIEW_TASK)
 const review=result.product.consistencyReview
 assert.equal(review.passed,true);assert.equal(review.status,'passed');assert.equal(review.taskId,REVIEW_TASK);assert.equal(review.sessionId,REVIEW_SESSION)
 assert.deepEqual(review.requirementsRef,toRef(session));assert.deepEqual(review.requirements,[{id:'search',requirement:'搜索知识',acceptance:'输入关键词后展示相关知识'}])
 assert.deepEqual(review.items[0].suggestedAcceptance,{scenario:'输入关键词',expected:'展示相关知识'})
 assert.equal(review.documentHash,contentHash(result.product.document));assert.equal(result.product.requirementsSnapshot[0].acceptance,'输入关键词后展示相关知识')
 app.flow.assets.save('requirements',{...session,matrix:[{...session.matrix[0],requirement:'新的需求'}]},session.revision,undefined,'alpha')
 assert.equal((await service.call('studio.product.get',{id:done.resultRef.id},'alpha')).compatibility.applicable,false)
 await assert.rejects(service.call('studio.product.start',{briefRef:toRef(brief)},'alpha'),{code:'REQUIREMENTS_CHANGED'})
})
test('an in-flight product result cannot overwrite a changed matrix or cross project scope',async t=>{
 let release:any;const gate=new Promise(r=>release=r),{app,service,session,brief}=setup(t,async()=>{await gate;return{taskId:'fixture-product',text:JSON.stringify(doc)}})
 const job=await service.call('studio.product.start',{briefRef:toRef(brief)},'alpha')
 app.flow.assets.save('requirements',{...session,summary:'需求有变'},session.revision,undefined,'alpha');release()
 assert.equal((await finish(service,job.id)).status,'failed');assert.equal(service.list('alpha').products.length,0)
 await assert.rejects(service.call('studio.product.get',{id:'product-missing'},'beta'))
})
test('missing acceptance coverage is repaired once and never registered as a complete proposal',async t=>{
 let calls=0;const {service,brief}=setup(t,async()=>{calls++;return{taskId:'fixture-product',text:JSON.stringify({...doc,acceptance:[]})}})
 const job=await service.call('studio.product.start',{briefRef:toRef(brief)},'alpha'),done=await finish(service,job.id)
 assert.equal(calls,2);assert.equal(done.status,'failed');assert.equal(service.list('alpha').products.length,0)
})
test('late model task acknowledgement cannot revive a cancelled product job',async t=>{
 let acknowledge:any,release:any;const gate=new Promise(r=>release=r)
 const {service,brief}=setup(t,async(_prompt:string,options:any)=>{acknowledge=()=>options.onTask?.('late-fixture-task');await gate;return{taskId:'late-fixture-task',text:JSON.stringify(doc)}})
 const job=await service.call('studio.product.start',{briefRef:toRef(brief)},'alpha')
 await service.call('studio.product.cancel',{id:job.id},'alpha');acknowledge()
 assert.equal(service.list('alpha').jobs.find((j:any)=>j.id===job.id).status,'cancelled');release()
})
test('a contradicted independent review blocks publication and does not silently change the matrix',async t=>{
 let reviews=0;const {app,service,session,brief}=setup(t,async()=>({taskId:'fixture-product',text:JSON.stringify(doc)}),{review:()=>{reviews++;return{items:[{requirementId:'search',status:'contradicted',reason:'方案把关键词检索写成固定列表浏览，与搜索知识需求矛盾。',evidence:'查看出处'}]}}})
 const current=()=>app.flow.assets.current('requirements','requirements-test','alpha')
 const before=current(),job=await service.call('studio.product.start',{briefRef:toRef(brief)},'alpha'),done=await finish(service,job.id)
 assert.equal(done.status,'failed');assert.equal(done.error.code,'PRODUCT_CONSISTENCY_REVIEW_FAILED');assert.match(done.message,/复核/);assert.equal(done.consistencyReview.status,'blocked');assert.equal(reviews,1)
 assert.equal(service.list('alpha').products.length,0)
 const after=current();assert.equal(after.contentHash,before.contentHash);assert.deepEqual(after.matrix,session.matrix)
})
test('an unknown review blocks a full redo and leaves the prior product untouched',async t=>{
 let mode='supported';const {app,service,session,brief}=setup(t,async()=>({taskId:'fixture-product',text:JSON.stringify(doc)}),{review:()=>mode==='supported'?supportedReview():{items:[{requirementId:'search',status:'unknown',reason:'重做方案没有说明无结果时如何恢复。'}]}})
 const first=await service.call('studio.product.start',{briefRef:toRef(brief)},'alpha'),firstDone=await finish(service,first.id);assert.equal(firstDone.status,'completed')
 const {product}=await service.call('studio.product.get',{id:firstDone.resultRef.id},'alpha')
 mode='unknown'
 const redo=await service.call('studio.product.start',{briefRef:toRef(brief),previousRef:toRef(product),message:'补充无结果说明'},'alpha'),failed=await finish(service,redo.id)
 assert.equal(failed.status,'failed');assert.equal(failed.error.code,'PRODUCT_CONSISTENCY_REVIEW_FAILED')
 assert.equal(service.list('alpha').products.length,1);assert.equal(app.flow.assets.current('product',product.id,'alpha').contentHash,product.contentHash)
})
test('a missing review row fails closed without publishing',async t=>{
 const {service,brief}=setup(t,async()=>({taskId:'fixture-product',text:JSON.stringify(doc)}),{review:()=>({items:[]})})
 const job=await service.call('studio.product.start',{briefRef:toRef(brief)},'alpha'),done=await finish(service,job.id)
 assert.equal(done.status,'failed');assert.equal(done.error.code,'PRODUCT_CONSISTENCY_REVIEW_FORMAT');assert.equal(done.consistencyReview,undefined);assert.equal(service.list('alpha').products.length,0)
})
test('fabricated review evidence fails closed without publishing',async t=>{
 const {service,brief}=setup(t,async()=>({taskId:'fixture-product',text:JSON.stringify(doc)}),{review:()=>({items:[{requirementId:'search',status:'supported',reason:'模型自称方案已经满足全部需求。',evidence:'模型声称已经完全满足需求'}]})})
 const job=await service.call('studio.product.start',{briefRef:toRef(brief)},'alpha'),done=await finish(service,job.id)
 assert.equal(done.status,'failed');assert.equal(done.error.code,'PRODUCT_CONSISTENCY_REVIEW_FORMAT');assert.equal(service.list('alpha').products.length,0)
})
test('partial revision merges only selected parts, preserves unselected hashes, and reviews the whole merged document',async t=>{
 const reviewPrompts:string[]=[]
 const {service,session,brief}=setup(t,async(prompt:string)=>{
  if(prompt.startsWith('REVISION_PRODUCT：'))return{taskId:'fixture-revision',text:JSON.stringify({...doc,title:'知识检索方案（改）',overview:'模型改写的总览不应该被采用。'})}
  return{taskId:'fixture-product',text:JSON.stringify(doc)}
 },{review:(prompt:string)=>{reviewPrompts.push(prompt);return supportedReview()}})
 const first=await service.call('studio.product.start',{briefRef:toRef(brief)},'alpha'),firstDone=await finish(service,first.id),{product}=await service.call('studio.product.get',{id:firstDone.resultRef.id},'alpha')
 const result=await service.revise(product,{requirementsRef:toRef(session),scope:'partial',partIds:['field:title'],message:'只改标题'},'alpha')
 assert.equal(result.product.document.title,'知识检索方案（改）');assert.equal(result.product.document.overview,doc.overview)
 assert.equal(result.product.revision,2);assert.equal(result.product.consistencyReview.passed,true);assert.equal(result.consistencyReview.passed,true);assert.equal(result.review.passed,true)
 assert.equal(result.product.execution.reviewTaskId,REVIEW_TASK);assert.ok(result.taskIds.includes(REVIEW_TASK))
 const preserved=result.preserved.find((row:any)=>row.partId==='field:overview');assert.equal(preserved.hash,contentHash(doc.overview))
 assert.equal(reviewPrompts.length,2);const mergedReview=reviewPrompts.at(-1)??'';assert.ok(mergedReview.includes('知识检索方案（改）'));assert.ok(mergedReview.includes(doc.overview));assert.ok(!mergedReview.includes('模型改写的总览不应该被采用。'))
})
test('a blocked partial revision is not published and the source version stays current',async t=>{
 let mode='supported'
 const {app,service,session,brief}=setup(t,async(prompt:string)=>({taskId:prompt.startsWith('REVISION_PRODUCT：')?'fixture-revision':'fixture-product',text:JSON.stringify(prompt.startsWith('REVISION_PRODUCT：')?{...doc,title:'知识检索方案（改）'}:doc)}),{review:()=>mode==='supported'?supportedReview():{items:[{requirementId:'search',status:'unknown',reason:'修订后方案没有说明检索失败时的反馈。'}]}})
 const first=await service.call('studio.product.start',{briefRef:toRef(brief)},'alpha'),firstDone=await finish(service,first.id),{product}=await service.call('studio.product.get',{id:firstDone.resultRef.id},'alpha')
 mode='unknown'
 await assert.rejects(service.revise(product,{requirementsRef:toRef(session),scope:'partial',partIds:['field:title'],message:'只改标题'},'alpha'),(error:any)=>error.code==='PRODUCT_CONSISTENCY_REVIEW_FAILED')
 assert.equal(service.list('alpha').products.length,1);const current=app.flow.assets.current('product',product.id,'alpha');assert.equal(current.contentHash,product.contentHash);assert.equal(current.revision,product.revision)
})
test('requirements changing during the independent review never publish a stale product',async t=>{
 let reviews=0,change:any
 const {app,service,session,brief}=setup(t,async()=>({taskId:'fixture-product',text:JSON.stringify(doc)}),{review:()=>{reviews++;change?.();return supportedReview()}})
 change=()=>app.flow.assets.save('requirements',{...session,summary:'审核期间需求改变'},session.revision,undefined,'alpha')
 const job=await service.call('studio.product.start',{briefRef:toRef(brief)},'alpha'),done=await finish(service,job.id)
 assert.equal(reviews,1);assert.equal(done.status,'failed');assert.equal(done.error.code,'REQUIREMENTS_CHANGED');assert.equal(service.list('alpha').products.length,0);assert.equal(done.consistencyReview.status,'passed')
})
