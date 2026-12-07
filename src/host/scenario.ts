import {chromium} from 'playwright'
import {launchPreviewBrowser} from './browser.ts'
import {Preview} from './preview.ts'
import {contentHash} from '../shared/schema.ts'
import {fail} from '../shared/errors.ts'
export interface ScenarioSnapshot {schemaVersion:1;title:string;texts:string[];fields:any[];media:any[];hash:string}
export interface LayoutSnapshot {viewport:{width:number;height:number};anchors:Record<string,number[]>}
/** Freeze observed rendered content, rather than model-reported sample data or the requirement matrix. */
export async function inspectScenario(html:string,executablePath?:string,viewport={width:1440,height:960}):Promise<{scenario:ScenarioSnapshot;layout:LayoutSnapshot}>{
 const preview=new Preview();let browser:Awaited<ReturnType<typeof chromium.launch>>|undefined
 try{
  const url=await preview.start({'index.html':{content:html,type:'text/html; charset=utf-8'}})
  browser=await launchPreviewBrowser(executablePath)
  const page=await browser.newPage({viewport,serviceWorkers:'block'})
  await page.route('**/*',r=>new URL(r.request().url()).origin===new URL(url).origin?r.continue():r.abort())
  await page.goto(url,{waitUntil:'load'});await page.waitForTimeout(50)
  const data=await page.evaluate(()=>{
   const visible=(e:Element)=>{const r=e.getBoundingClientRect();if(r.width===0||r.height===0)return false;for(let p:Element|null=e;p;p=p.parentElement){const s=getComputedStyle(p);if(s.visibility==='hidden'||s.display==='none'||s.opacity==='0')return false}return true}
   const texts:string[]=[],numericGroups=new Set<Element>(),walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT)
   let node:Node|null
   while(node=walker.nextNode()){
    const parent=node.parentElement;if(!parent||parent.closest('script,style,noscript,template')||!visible(parent))continue
    const range=document.createRange();range.selectNodeContents(node);if(!range.getClientRects().length)continue
    let numeric:Element|undefined,numericText=''
    for(let e:Element|null=parent;e&&e!==document.body;e=e.parentElement){const value=((e as HTMLElement).innerText??e.textContent??'').normalize('NFKC').trim().replace(/^([+-]?\d+(?:[.,]\d+)?)\s+(%|℃|°C|kg|mmHg)$/,'$1$2');if(!/^[+-]?\d+(?:[.,]\d+)?(?:%|℃|°C|kg|mmHg)$/.test(value))continue;numeric=e;numericText=value}
    if(numeric){if(!numericGroups.has(numeric)){numericGroups.add(numeric);texts.push(numericText)}continue}
    const text=(node.textContent??'').normalize('NFKC').replace(/\s+/g,' ').trim();if(text)texts.push(text)
   }
   const fields=Array.from(document.querySelectorAll<HTMLInputElement|HTMLTextAreaElement|HTMLSelectElement>('input,textarea,select')).filter(visible).map(e=>({type:e instanceof HTMLInputElement?e.type:e.tagName.toLowerCase(),label:e.getAttribute('aria-label')??Array.from(e.labels??[]).map(l=>l.textContent?.trim()).join(' '),value:e.value,...(e instanceof HTMLInputElement&&['checkbox','radio'].includes(e.type)?{checked:e.checked}:{})})).sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b)))
   const anchors:Record<string,number[]>={}
   const origin=document.querySelector('main')?.getBoundingClientRect()??{x:0,y:0}
   for(const selector of ['h1','h2','nav','aside','main','input','button','ul','table','form','[data-requirement-id]','[data-ui-region]','[role="progressbar"]'])Array.from(document.querySelectorAll(selector)).filter(visible).slice(0,20).forEach((e,i)=>{const r=e.getBoundingClientRect();anchors[selector+':'+i]=[(r.x-origin.x)/innerWidth,(r.y-origin.y)/innerHeight,r.width/innerWidth,r.height/innerHeight]})
   const media=Array.from(document.querySelectorAll<HTMLImageElement>('img')).filter(visible).map(e=>({alt:e.alt,src:e.getAttribute('src')??''})).sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b)))
   return{media,title:document.querySelector('h1')?.textContent?.trim()??document.title,texts:texts.sort(),fields,anchors}
  })
  if(!data.texts.length||data.texts.length>4000||JSON.stringify(data.texts).length>200000)fail('DESIGN_SCENARIO_INVALID')
  const scenario={schemaVersion:1 as const,title:data.title,texts:data.texts,fields:data.fields,media:data.media}
  return{scenario:{...scenario,hash:contentHash(scenario)},layout:{viewport,anchors:data.anchors}}
 }finally{await browser?.close();preview.close()}
}
/** Require a material change in measured composition, not a comment/color/minor padding change. */
export function layoutDistance(a:LayoutSnapshot,b:LayoutSnapshot):number{
 const keys=[...new Set([...Object.keys(a.anchors),...Object.keys(b.anchors)])]
 if(!keys.length)return 0
 let total=0
 for(const key of keys){const x=a.anchors[key],y=b.anchors[key];total+=!x||!y?1:Math.max(...x.map((n,i)=>Math.abs(n-y[i]!)))}
 return total/keys.length
}
