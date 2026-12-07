import { fail } from '../shared/errors.ts'
export interface Check { mandatory: boolean; status: 'pass' | 'fail' | 'unknown' }
export function aggregate(items: Check[], stages: Record<string, string>): string {
  if (!items.length || !items.some(i => i.mandatory) || items.some(i => typeof i.mandatory !== 'boolean' || !['pass', 'fail', 'unknown'].includes(i.status))) fail('INVALID_CHECK_PLAN')
  if (items.some(i => i.mandatory && i.status === 'fail')) return 'failed'
  if (items.some(i => i.mandatory && i.status === 'unknown') || ['browser', 'semantic'].some(s => stages[s] !== 'completed') || Object.values(stages).some(s => s !== 'completed')) return 'needs_confirmation'
  return 'passed'
}

/** A completed checker is qualified only when every required measurement exists. */
export function browserQuality(result:any, criteria:any[], viewports:any[]):string {
  const required=criteria.filter(c=>c.mandatory===true),items=Array.isArray(result?.items)?result.items:[]
  if(!required.length||!viewports.length)return 'needs_confirmation'
  let complete=result?.stage==='completed'
  for(const criterion of required)for(const viewport of viewports){
    const measured=items.filter((item:any)=>item.id===criterion.id&&item.viewport?.width===viewport.width&&item.viewport?.height===viewport.height)
    if(measured.some((item:any)=>item.status==='fail'))return 'failed'
    if(measured.length!==1||measured[0].mandatory!==true||measured[0].status!=='pass')complete=false
  }
  return complete?'passed':'needs_confirmation'
}
