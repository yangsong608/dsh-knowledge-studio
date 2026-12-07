import {test} from 'node:test'
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {componentPatterns} from '../src/host/components.ts'
import {componentVariant,componentStyles} from '../src/host/component-visuals.ts'

test('primary action and selected pagination text remain readable in every visual style',async t=>{
 const browser=await chromium.launch({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});t.after(()=>browser.close())
 const page=await browser.newPage({viewport:{width:640,height:700}})
 const failures:any[]=[]
 for(const id of ['button','pagination','badge','card','tabs'])for(const style of componentStyles){
  await page.setContent(componentVariant(componentPatterns.find(p=>p.id===id)!,style.id).html)
  const rows=await page.locator('button:not(:disabled),.badge,.tab-panel,.knowledge-card').evaluateAll(elements=>{
   const rgb=(s:string)=>{const a=s.match(/[\d.]+/g)?.map(Number);return a&&a.length>=3?a:null}
   const lum=(a:number[])=>a.slice(0,3).map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4}).reduce((n,v,i)=>n+v*[.2126,.7152,.0722][i]!,0)
   return elements.filter(e=>e.getClientRects().length).map(e=>{
    const css=getComputedStyle(e),fg=rgb(css.color);let element:Element|null=e,bg:number[]|null=null
    while(element){const c=rgb(getComputedStyle(element).backgroundColor);if(c&&(c.length===3||c[3]===1)){bg=c;break}element=element.parentElement}
    if(!fg||!bg)return null;const a=lum(fg),b=lum(bg),ratio=(Math.max(a,b)+.05)/(Math.min(a,b)+.05)
    return {text:e.textContent?.trim().slice(0,50),ratio,foreground:css.color,background:bg}
   }).filter(Boolean)
  })
  for(const row of rows)if(row!.ratio<4.5)failures.push({id,style:style.id,...row})
 }
 assert.deepEqual(failures,[])
})
