import {acceptanceHash} from '../../src/host/acceptance.ts'
/** Explicit engineering contract, never a production user approval. */
export function fixtureContract(row:any,button='检索知识'){
 return{version:1,approved:true,requirementHash:acceptanceHash(row),preconditions:'工程交互样例：点击本地检索，显示状态反馈；不作为真实需求质量认可。',cases:[{id:'result',name:'检索反馈',given:[{kind:'hidden',target:{by:'role',role:'status',name:''}}],steps:[{action:'click',target:{by:'role',role:'button',name:button}}],assertions:[{kind:'visible',target:{by:'role',role:'status',name:''}}]}]}
}
