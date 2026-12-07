export type ComponentStyleId='clear'|'soft'|'dark'
export interface ComponentImplementationContext {
  id:string
  name:string
  description:string
  styleId:ComponentStyleId
}
export interface ComponentImplementationPart {
  body:string
  script:string
  css?:string
}
export function escapeHTML(value:string):string {
  return value.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
}
export function statusLine(id:string,text:string,role:'status'|'alert'='status',extra=''):string {
  return `<p id="${id}" class="status" role="${role}" aria-live="${role==='alert'?'assertive':'polite'}"${extra}>${escapeHTML(text)}</p>`
}
export function field(ctx:ComponentImplementationContext,label:string,forId:string,control:string,hint='',descriptionId?:string):string {
  const describedBy=descriptionId?` aria-describedby="${descriptionId}"`:''
  if(ctx.styleId==='clear'){
    return `<div class="field field--clear"><label for="${forId}"${describedBy}>${escapeHTML(label)}</label>${control}${hint?`<p class="hint">${escapeHTML(hint)}</p>`:''}</div>`
  }
  if(ctx.styleId==='soft'){
    return `<div class="field field--soft"><div class="field-label"><label for="${forId}"${describedBy}>${escapeHTML(label)}</label><span class="field-mark" aria-hidden="true">协作</span></div>${control}${hint?`<p class="hint">${escapeHTML(hint)}</p>`:''}</div>`
  }
  return `<div class="field field--dark"><div class="field-label"><span class="field-index" aria-hidden="true">01</span><label for="${forId}"${describedBy}>${escapeHTML(label)}</label></div>${control}${hint?`<p class="hint">${escapeHTML(hint)}</p>`:''}</div>`
}
export function actionButton(label:string,attrs='',kind=''):string {
  return `<button type="button" class="btn${kind?' '+kind:''}" ${attrs}>${escapeHTML(label)}</button>`
}
