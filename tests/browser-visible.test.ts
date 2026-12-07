import {test} from 'node:test'
import assert from 'node:assert/strict'
import {BrowserChecker} from '../src/host/browser.ts'
test('a requirement may mark several regions without causing a strict locator error',async()=>{
 const html='<html><body><aside data-requirement-id="filter">筛选</aside><output hidden data-requirement-id="filter">稍后结果</output><i hidden class="missing"></i><i hidden class="missing"></i></body></html>'
 const result=await new BrowserChecker().check({'index.html':{content:html,type:'text/html'}},'index.html',[{id:'visible',kind:'visible',selector:'[data-requirement-id="filter"]',mandatory:true},{id:'hidden',kind:'visible',selector:'.missing',mandatory:true},{id:'absent',kind:'visible',selector:'.absent',mandatory:true}],[{width:1000,height:800}])
 assert.deepEqual(result.items.map((x:any)=>x.status),['pass','fail','fail'])
})
