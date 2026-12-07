import {chromium} from 'playwright'
import {Preview} from './preview.ts'
import {BrowserChecker,launchPreviewBrowser} from './browser.ts'

/** Necessary, observable checks. They do not replace acceptance cases or visual review. */
export async function inspectDesignChoices(html:string,direction:any,executablePath?:string,viewports?:{width:number;height:number}[]){
 const preview=new Preview();let browser:Awaited<ReturnType<typeof chromium.launch>>|undefined
 const sizes=viewports??(direction.theme.platform==='app'?[{width:390,height:844},{width:320,height:900}]:[{width:1440,height:960}])
 try{
  const url=await preview.start({'index.html':{content:html,type:'text/html; charset=utf-8'}})
  browser=await launchPreviewBrowser(executablePath??new BrowserChecker().executablePath);const page=await browser.newPage({viewport:sizes[0],serviceWorkers:'block',reducedMotion:'reduce'})
  await page.route('**/*',route=>new URL(route.request().url()).origin===new URL(url).origin?route.continue():route.abort());await page.goto(url,{waitUntil:'load',timeout:15000})
  const items:any[]=[]
  for(const viewport of sizes){
   await page.setViewportSize(viewport)
   const checks=await page.evaluate((d:any)=>{
    const visible=(e:Element)=>{const r=e.getBoundingClientRect();if(r.width<=1||r.height<=1)return false;for(let p:Element|null=e;p;p=p.parentElement){const s=getComputedStyle(p);if(s.visibility==='hidden'||s.display==='none'||Number(s.opacity)===0)return false}return true}
    const rgb=(color:string)=>{const e=document.createElement('i');e.style.color=color;document.body.append(e);const value=getComputedStyle(e).color;e.remove();return value}
    const backgrounds=(e:Element)=>{const s=getComputedStyle(e);return[s.backgroundColor,...(s.backgroundImage.match(/rgba?\([^)]*\)/g)??[])]}
    const elements=Array.from(document.querySelectorAll('body,body *')).filter(visible),canvas=rgb(d.theme.tokens.canvas)
    // The document background or a substantial surface must use canvas, not a tiny swatch.
    const canvasElements=elements.filter(e=>{const r=e.getBoundingClientRect();return e===document.body||Math.min(r.width,innerWidth)*Math.min(r.height,innerHeight)>=innerWidth*innerHeight*.5})
    const bodyStyle=getComputedStyle(document.body)
    if(bodyStyle.backgroundColor==='rgba(0, 0, 0, 0)'&&bodyStyle.backgroundImage==='none')canvasElements.push(document.documentElement)
    const colors=elements.filter(e=>{const r=e.getBoundingClientRect();return r.width>=12&&r.height>=12}).flatMap(e=>{const s=getComputedStyle(e);return[s.color,s.borderColor,s.fill,s.stroke,...backgrounds(e)]})
    const result=[{id:'theme-canvas',passed:canvasElements.some(e=>backgrounds(e).includes(canvas)),reason:'页面背景或主要表面使用主题底色'},{id:'theme-accent',passed:colors.includes(rgb(d.theme.tokens.accent)),reason:'可见内容使用主题强调色'}]
    for(const c of d.components){
     const el=elements.find(e=>e.getAttribute('data-ui-region')===c.region&&e.getAttribute('data-ui-component')===c.componentId&&e.getAttribute('data-ui-recipe')===c.recipeId)
     let passed=!!el&&!!(el.textContent?.trim()||el.querySelector('svg,img,input'))
     const progress=el?.matches('[role="progressbar"],progress')?el:el?.querySelector('[role="progressbar"],progress'),value=progress?.getAttribute('aria-valuenow')??progress?.getAttribute('value'),hasProgress=!!progress&&visible(progress)&&value!=null&&value.trim()!==''&&Number.isFinite(Number(value))
     if(passed&&c.componentId==='progress'&&c.recipeId==='ring')passed=Array.from(el!.querySelectorAll('circle')).some(visible)&&hasProgress
     if(passed&&c.componentId==='progress'&&c.recipeId==='runner'){const icons=Array.from(el!.querySelectorAll('[data-runner],[data-runner-icon]')).filter(visible),tracks=[progress,...el!.querySelectorAll('[data-runner-track]')].filter((e):e is Element=>!!e);for(const icon of icons)for(let p=icon.parentElement;p&&p!==el;p=p.parentElement)if(p.getBoundingClientRect().height<=icon.getBoundingClientRect().height*3)tracks.push(p);const horizontal=tracks.some(e=>{const r=e.getBoundingClientRect();return visible(e)&&r.width>=r.height*2});passed=horizontal&&Array.from(el!.querySelectorAll('[data-runner],[data-runner-icon]')).some(e=>visible(e)&&(e.matches('svg,img')||!!e.querySelector('svg,img')))&&hasProgress}
     if(passed&&c.componentId==='card'&&c.recipeId==='illustrated')passed=Array.from(el!.querySelectorAll('svg,img')).some(visible)
     if(passed&&c.componentId==='card'&&c.recipeId==='ticket')passed=[el!,...Array.from(el!.querySelectorAll('*'))].filter(e=>visible(e)&&e.getBoundingClientRect().width>=el!.getBoundingClientRect().width*.5).some(e=>{
      const s=getComputedStyle(e);if((s.clipPath.startsWith('polygon(')&&s.clipPath.split(',').length>=6)||s.maskImage.includes('radial-gradient'))return true
      return['::before','::after'].some(p=>{const edge=getComputedStyle(e,p);return edge.content!=='none'&&edge.content!=='normal'&&parseFloat(edge.width)>4&&parseFloat(edge.height)>4&&edge.borderRadius!=='0px'&&(parseFloat(edge.left)<=0||parseFloat(edge.right)<=0)})
     })
     result.push({id:c.region,passed,reason:c.componentId+' / '+c.recipeId+' 的可见结构检查'})
    }
    return result
   },direction)
   items.push(...checks.map(check=>({...check,viewport})))
  }
  return{passed:items.every(i=>i.passed),items,viewports:sizes,scope:'仅核对各视口的背景、强调色与所选区域关键结构；完整主题落实、美感和交互质量仍需截图及验收用例复核。'}
 }finally{await browser?.close();preview.close()}
}
