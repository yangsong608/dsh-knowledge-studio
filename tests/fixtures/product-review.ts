/** Explicit review fixture for preservation/UI tests; semantic negative cases use their own reviewer. */
export function productReviewFixture(prompt:string){
 const requirements=JSON.parse(prompt.split('冻结需求（含版本/哈希）：')[1]!.split('\n方案 JSON：')[0]!).requirements
 const document=JSON.parse(prompt.split('\n方案 JSON：')[1]!.split('\n方案正文')[0]!)
 return{taskId:'fixture-independent-product-review',sessionId:'fixture-independent-product-review-session',text:JSON.stringify({items:requirements.map((r:any)=>({requirementId:r.id,status:'supported',reason:'工程控制用审查返回，仅验证界面与版本保护，不代表真实模型内容认可。',evidence:document.acceptance.find((a:any)=>a.requirementId===r.id)?.expected??document.title}))})}
}
export function withProductReview(run:any){return async(prompt:string,options:any)=>{if(prompt.startsWith('PRODUCT_CONSISTENCY_REVIEW：')){const result=productReviewFixture(prompt);options?.onTask?.(result.taskId);return result}return run(prompt,options)}}
