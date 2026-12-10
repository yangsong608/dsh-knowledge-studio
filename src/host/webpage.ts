import {lookup} from 'node:dns/promises'
import {request as httpsRequest} from 'node:https'
import {isIP,BlockList} from 'node:net'
import {existsSync} from 'node:fs'
import {chromium} from 'playwright'
import {fail} from '../shared/errors.ts'
const blocked=new BlockList()
for(const [net,prefix] of [['0.0.0.0',8],['10.0.0.0',8],['100.64.0.0',10],['127.0.0.0',8],['169.254.0.0',16],['172.16.0.0',12],['192.0.0.0',24],['192.0.2.0',24],['192.168.0.0',16],['198.18.0.0',15],['198.51.100.0',24],['203.0.113.0',24],['224.0.0.0',4],['240.0.0.0',4]] as [string,number][])blocked.addSubnet(net,prefix,'ipv4')
const globalV6=new BlockList();globalV6.addSubnet('2000::',3,'ipv6')
const blockedV6=new BlockList();for(const [net,prefix] of [['2001::',32],['2001:db8::',32],['2002::',16]] as [string,number][])blockedV6.addSubnet(net,prefix,'ipv6')
export function publicAddress(ip:string):boolean {const family=isIP(ip);return family===4?!blocked.check(ip,'ipv4'):family===6&&globalV6.check(ip,'ipv6')&&!blockedV6.check(ip,'ipv6')}
type Response={status:number;headers:Record<string,string|undefined>;body:string}
type Transport={resolveHost?:(host:string)=>Promise<string[]>;request?:(url:URL,address:string,signal:AbortSignal)=>Promise<Response>;signal?:AbortSignal}
function withAbort<T>(task:Promise<T>,signal:AbortSignal):Promise<T>{return new Promise((resolve,reject)=>{
 if(signal.aborted){task.catch(()=>{});return reject(new Error('ABORTED'))}
 let settled=false
 const finish=(action:()=>void)=>{if(settled)return;settled=true;signal.removeEventListener('abort',onAbort);action()}
 const onAbort=()=>finish(()=>reject(new Error('ABORTED')))
 signal.addEventListener('abort',onAbort,{once:true})
 task.then(value=>finish(()=>resolve(value)),error=>finish(()=>reject(error)))
})}
async function pinnedRequest(url:URL,address:string,signal:AbortSignal):Promise<Response>{return new Promise((resolve,reject)=>{
 const req=httpsRequest(url,{method:'GET',signal,agent:false,headers:{'user-agent':'dsh-knowledge-studio/0.1','accept':'text/html,text/plain,text/markdown'},lookup:(_host,options,cb:any)=>{if((options as any).all)cb(null,[{address,family:isIP(address)}]);else cb(null,address,isIP(address))}},res=>{
  const chunks:Buffer[]=[];let size=0;res.on('data',c=>{size+=c.length;if(size>2*1024*1024){req.destroy(new Error('SOURCE_TOO_LARGE'));return}chunks.push(c)})
  res.on('error',reject);res.on('end',()=>resolve({status:res.statusCode||0,headers:{location:res.headers.location,'content-type':res.headers['content-type']},body:Buffer.concat(chunks).toString('utf8')}))
 });req.on('error',reject);req.end()
})}
export async function fetchPublicDocument(raw:string,options:Transport={}):Promise<{url:string;body:string;type:string}>{
 const signal=options.signal?AbortSignal.any([options.signal,AbortSignal.timeout(20000)]):AbortSignal.timeout(20000)
 let url:URL;try{url=new URL(raw)}catch{fail('INVALID_SOURCE')}
 for(let hop=0;hop<=4;hop++){
  if(signal.aborted)fail('SOURCE_TIMEOUT')
  if(url.protocol!=='https:'||url.username||url.password||(url.port&&url.port!=='443')||/^(localhost|.*\.(local|internal|test|invalid))$/.test(url.hostname))fail('SOURCE_NOT_ALLOWED')
  if([...url.searchParams.keys()].some(k=>/token|password|secret|key|authorization/i.test(k)))fail('SENSITIVE_INPUT')
  url.hash='';const host=url.hostname.replace(/^\[|\]$/g,'')
  let addresses:string[]
  if(isIP(host))addresses=[host]
  else{
   const resolveHost=options.resolveHost??(async(h:string)=>(await lookup(h,{all:true})).map(x=>x.address))
   try{addresses=await withAbort(Promise.resolve().then(()=>resolveHost(host)),signal)}
   catch{fail(signal.aborted?'SOURCE_TIMEOUT':'SOURCE_FETCH_FAILED',{host})}
   if(!Array.isArray(addresses)||addresses.some(address=>typeof address!=='string'))fail('SOURCE_FETCH_FAILED',{host})
  }
  if(!addresses.length||addresses.some(a=>!publicAddress(a)))fail('SOURCE_NOT_ALLOWED')
  // A host can advertise IPv6 even when this machine has no usable IPv6 route.
  // Retry only addresses from this already validated DNS answer; never re-resolve in the transport.
  let r:Response|undefined
  for(const address of [...addresses].sort((a,b)=>isIP(a)-isIP(b))){
   const attempt=AbortSignal.any([signal,AbortSignal.timeout(4000)])
   try{r=await withAbort(Promise.resolve().then(()=>(options.request??pinnedRequest)(url,address,attempt)),attempt);break}
   catch(e){if(signal.aborted)fail('SOURCE_TIMEOUT');if((e as Error).message==='SOURCE_TOO_LARGE')fail('SOURCE_TOO_LARGE')}
  }
  if(!r)fail(signal.aborted?'SOURCE_TIMEOUT':'SOURCE_FETCH_FAILED')
  if(signal.aborted)fail('SOURCE_TIMEOUT')
  if(Buffer.byteLength(r.body)>2*1024*1024)fail('SOURCE_TOO_LARGE')
  if([301,302,303,307,308].includes(r.status)){if(hop===4||!r.headers.location)fail('SOURCE_REDIRECT_LIMIT');url=new URL(r.headers.location,url);continue}
  if(r.status===429)fail('SOURCE_RATE_LIMITED');if([401,403].includes(r.status))fail('SOURCE_AUTH_REQUIRED');if(r.status<200||r.status>=300)fail('SOURCE_FETCH_FAILED')
  const type=r.headers['content-type']||'';if(!/^(text\/html|application\/xhtml\+xml|text\/plain|text\/markdown)(;|$)/i.test(type))fail('SOURCE_FORMAT_UNSUPPORTED')
  return{url:url.href,body:r.body,type}
 }fail('SOURCE_REDIRECT_LIMIT')
}
/** Lightweight zero-browser HTML article extractor that preserves headings and <pre><code> snippets. */
export function extractStructuredArticle(html: string): { title: string; markdown: string; codeBlocks: Array<{ lang: string; code: string }> } {
  const titleMatch = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)
  const title = (titleMatch?.[1] ?? '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim()
  const codeBlocks: Array<{ lang: string; code: string }> = []
  let cleaned = html
    .replace(/<(script|style|noscript|svg|nav|footer)[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<pre[^>]*>\s*<code(?:[^>]*class=["'][^"']*language-([a-z0-9_-]+)[^"']*["'])?[^>]*>([\s\S]*?)<\/code>\s*<\/pre>/gi, (_m, lang, code) => {
      const decoded = String(code ?? '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").trim()
      const idx = codeBlocks.length
      if (decoded) codeBlocks.push({ lang: String(lang || 'html'), code: decoded.slice(0, 4000) })
      return `\n\`\`\`${lang || ''}\n${decoded.slice(0, 3000)}\n\`\`\`\n`
    })
    .replace(/<h([1-3])[^>]*>([\s\S]*?)<\/h\1>/gi, (_m, lv, txt) => `\n${'#'.repeat(Number(lv))} ${String(txt).replace(/<[^>]+>/g, '').trim()}\n`)
    .replace(/<(p|li|div|section|article|br)[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
  return { title, markdown: cleaned.slice(0, 14000), codeBlocks }
}

export async function extractDocument(html:string):Promise<{title:string;text:string}>{
 const executablePath=process.env.STUDIO_CHROME_PATH??(existsSync('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome')?'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome':undefined)
 const browser=await chromium.launch({headless:true,executablePath})
 try{const context=await browser.newContext({javaScriptEnabled:false,serviceWorkers:'block'});await context.route('**/*',r=>r.abort());const page=await context.newPage();await page.setContent(html,{waitUntil:'domcontentloaded',timeout:10000});return await page.evaluate(()=>{
  const title=document.title||document.querySelector('h1')?.textContent||'公开文档';document.querySelectorAll('script,style,noscript,nav,header,footer,aside,form,iframe,object,embed,svg,canvas').forEach(e=>e.remove());const root=(document.querySelector('article,main,[role=main]')||document.body) as HTMLElement
  return{title:title.trim(),text:root.innerText.replace(/\n{3,}/g,'\n\n').trim()}
 })}finally{await browser.close()}
}
