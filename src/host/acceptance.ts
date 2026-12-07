import type {Page} from 'playwright'
import {contentHash} from '../shared/schema.ts'
import {safeId} from './paths.ts'
import {fail} from '../shared/errors.ts'
export type AcceptanceTarget={by:'label'|'text'|'role';name:string;role?:string}
export type AcceptanceStep={action:'fill'|'click'|'check'|'uncheck'|'select';target:AcceptanceTarget;value?:string}
export type AcceptanceAssertion={kind:'visible'|'hidden'|'text'|'count'|'value'|'checked';target:AcceptanceTarget;expected?:string|number|boolean}
export type AcceptanceCase={id:string;name:string;given:AcceptanceAssertion[];steps:AcceptanceStep[];assertions:AcceptanceAssertion[]}
export type AcceptanceContract={version:1;approved:boolean;requirementHash:string;preconditions:string;cases:AcceptanceCase[]}
const roles=['button','textbox','row','listitem','status','alert','heading','link','checkbox','option','combobox','region','list','table','cell']
export const acceptanceHash=(row:any)=>contentHash({requirement:row.requirement,acceptance:row.acceptance})
export function normalizeContract(raw:any,row:any):AcceptanceContract|undefined{
 if(raw===undefined||raw===null)return undefined
 const bad=()=>fail('INVALID_ACCEPTANCE_CONTRACT',{message:'请填写有效的验收动作与预期结果，再确认验收契约。'})
 const text=(x:any,max=2000)=>{if(typeof x!=='string'||x.length>max)return bad();return x.trim()}
 const list=(x:any,max=30)=>{if(!Array.isArray(x)||x.length>max)return bad();return x}
 const target=(x:any):AcceptanceTarget=>{if(!x||!['label','text','role'].includes(x.by))return bad();const name=text(x.name,200);if(x.by==='role'&&!roles.includes(x.role)||x.by!=='role'&&!name)return bad();return{by:x.by,name,...(x.by==='role'?{role:x.role}:{})}}
 const assertion=(x:any):AcceptanceAssertion=>{if(!x||!['visible','hidden','text','count','value','checked'].includes(x.kind))return bad();if(x.kind==='count'&&(!Number.isInteger(x.expected)||x.expected<0||x.expected>10000))return bad();if(['text','value'].includes(x.kind)&&(typeof x.expected!=='string'||x.expected.length>2000))return bad();if(x.kind==='checked'&&typeof x.expected!=='boolean')return bad();return{kind:x.kind,target:target(x.target),...(['visible','hidden'].includes(x.kind)?{}:{expected:x.expected})}}
 if(raw.approved===false&&Array.isArray(raw.cases)&&raw.cases.length===0)return undefined
 const seen=new Set<string>()
 if(raw.version!==1||typeof raw.approved!=='boolean')return bad()
 const cases=list(raw.cases,20).map((c:any):AcceptanceCase=>{if(!c||typeof c.id!=='string'||!/^[a-zA-Z0-9_-]{1,64}$/.test(c.id)||seen.has(c.id))return bad();seen.add(c.id);const name=text(c.name,200);if(!name)return bad();const assertions=list(c.assertions).map(assertion);if(!assertions.length)return bad();const steps=list(c.steps).map((s:any):AcceptanceStep=>{if(!s||!['fill','click','check','uncheck','select'].includes(s.action))return bad();return{action:s.action,target:target(s.target),...(['fill','select'].includes(s.action)?{value:text(s.value)}:{})}});return{id:c.id,name,given:list(c.given??[]).map(assertion),steps,assertions}})
 if(!cases.length)return bad()
 return{version:1,approved:raw.approved,requirementHash:raw.requirementHash===undefined?acceptanceHash(row):text(raw.requirementHash,128),preconditions:text(raw.preconditions??''),cases}
}
export function requirementCriteria(rows:any[]):any[]{
 return rows.filter(r=>r.status==='confirmed'&&!r.needsReview).flatMap<any>(row=>{
  safeId(row.id)
  let contract:AcceptanceContract|undefined
  try{contract=normalizeContract(row.acceptanceContract,row)}catch{}
  if(!contract?.approved||contract.requirementHash!==acceptanceHash(row))return[{id:'requirement-'+row.id,requirementId:row.id,kind:'acceptance_unavailable',mandatory:true,reason:'confirmed_acceptance_contract_required',acceptance:row.acceptance}]
  return contract.cases.map(c=>({id:'requirement-'+row.id+'-'+c.id,requirementId:row.id,kind:'acceptance_case',mandatory:true,acceptance:row.acceptance,contractHash:contentHash(contract),case:c}))
 })
}
function locate(page:Page,target:AcceptanceTarget){
 if(target.by==='label')return page.getByLabel(target.name,{exact:true})
 if(target.by==='text')return page.getByText(target.name,{exact:true})
 return page.getByRole(target.role as any,target.name?{name:target.name,exact:true}:{})
}
export async function runAcceptanceCase(page:Page,c:AcceptanceCase):Promise<{passed:boolean;observations:any[]}>{
 const observations:any[]=[]
 const check=async(a:AcceptanceAssertion,phase:string)=>{
  const locator=locate(page,a.target),expected=a.kind==='visible'?true:a.kind==='hidden'?false:a.expected
  const countVisible=async()=>{let n=0;for(const item of await locator.all())if(await item.isVisible())n++;return n}
  const read=async()=>a.kind==='count'?countVisible():['visible','hidden'].includes(a.kind)?locator.isVisible():a.kind==='text'?locator.innerText({timeout:1000}):a.kind==='value'?locator.inputValue({timeout:1000}):locator.isChecked({timeout:1000})
  let actual:any
  const until=Date.now()+1500
  do{actual=await read();if(actual===expected)break;await page.waitForTimeout(50)}while(Date.now()<until)
  observations.push({phase,kind:a.kind,target:a.target,actual,expected,passed:actual===expected})
  return actual===expected
 }
 for(const a of c.given)if(!await check(a,'given'))return{passed:false,observations}
 for(const step of c.steps){const target=locate(page,step.target);if(step.action==='click')await target.click({timeout:1500});else if(step.action==='fill')await target.fill(step.value!,{timeout:1500});else if(step.action==='select')await target.selectOption(step.value!,{timeout:1500});else if(step.action==='check')await target.check({timeout:1500});else await target.uncheck({timeout:1500})}
 let passed=true
 for(const assertion of c.assertions)if(!await check(assertion,'then'))passed=false
 return{passed,observations}
}
