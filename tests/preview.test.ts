import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright'
import { BrowserChecker } from '../src/host/browser.ts'
import { Preview } from '../src/host/preview.ts'
import { Application } from '../src/host/application.ts'
import { managementRoute } from '../src/host/routes.ts'
import { capabilities } from '../src/host/capabilities.ts'
test('real sandbox preview cannot read parent session or send requests to management API', {timeout:30000},async t=>{
 const root=mkdtempSync(join(tmpdir(),'dsh-preview-')),app=new Application(root),route=managementRoute(capabilities(),app);let calls=0
 const server=createServer((req,res)=>{if(req.url==='/kb-app/api')calls++;void route.handler(req,res)});await new Promise<void>(resolve=>server.listen(0,'127.0.0.1',resolve));const origin='http://127.0.0.1:'+(server.address() as any).port
 const preview=new Preview(),url=await preview.start({'index.html':{content:`<!doctype html><title>隔离探针</title><script>let parentRead=false;try{parentRead=!!parent.document.querySelector('meta[name="studio-session"]')}catch{}fetch(${JSON.stringify(origin+'/kb-app/api')},{method:'POST',body:'{}'}).catch(()=>parent.postMessage({probe:true,parentRead,blocked:true},'*'))</script>`,type:'text/html'}})
 const browser=await chromium.launch({headless:true,executablePath:new BrowserChecker().executablePath}),page=await browser.newPage()
 t.after(async()=>{await browser.close();preview.close();server.closeAllConnections();server.close();app.close();rmSync(root,{recursive:true,force:true})})
 assert.notEqual(new URL(url).origin,origin)
 const response=await fetch(url);assert.match(response.headers.get('content-security-policy')!,/connect-src 'none'/);assert.match(response.headers.get('content-security-policy')!,/sandbox allow-scripts/)
 assert.equal((await fetch(new URL('not-in-manifest',url))).status,404)
 assert.equal((await fetch(url,{method:'POST'})).status,404)
 await page.goto(origin+'/kb-app');await page.waitForFunction(()=>document.getElementById('busy')?.textContent==='');const before=calls
 await page.evaluate(url=>{(window as any).probeResult=null;window.addEventListener('message',event=>{if(event.data?.probe)(window as any).probeResult={...event.data,origin:event.origin}});const frame=document.createElement('iframe');frame.setAttribute('sandbox','allow-scripts');frame.src=url;document.body.append(frame)},url)
 await page.waitForFunction(()=>(window as any).probeResult)
 assert.deepEqual(await page.evaluate(()=>(window as any).probeResult),{probe:true,parentRead:false,blocked:true,origin:'null'})
 assert.equal(calls,before)
})
test('missing browser capability is explicit unknown and cannot produce a qualified result',async()=>{
 const checker=new BrowserChecker('/unavailable/dsh-test-browser'),result=await checker.check({'index.html':{content:'<p>test</p>',type:'text/html'}},'index.html',[{id:'visible',kind:'visible',selector:'p',mandatory:true}],[{width:1280,height:900}])
 assert.equal(result.stage,'unavailable');assert.equal(result.items[0].status,'unknown')
})

test('transient Chrome capture failure retries only image capture; other errors remain failures',async()=>{
 const {captureEvidence}=await import('../src/host/browser.ts');let calls=0,waits=0
 const page={screenshot:async()=>{calls++;if(calls===1)throw Error('Protocol error (Page.captureScreenshot): Unable to capture screenshot');return Buffer.from('image')},waitForTimeout:async()=>{waits++}}
 assert.equal((await captureEvidence(page as any,{fullPage:true})).toString(),'image');assert.equal(calls,2);assert.equal(waits,1)
 calls=0;await assert.rejects(captureEvidence({screenshot:async()=>{calls++;throw Error('Target page has been closed')},waitForTimeout:async()=>{throw Error('must not retry')}} as any,{}),/closed/);assert.equal(calls,1)
 calls=0;await assert.rejects(captureEvidence({screenshot:async()=>{calls++;throw Error('Protocol error (Page.captureScreenshot): Unable to capture screenshot')},waitForTimeout:async()=>{}} as any,{}),/Unable to capture/);assert.equal(calls,3)
})
