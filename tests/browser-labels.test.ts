import {test} from 'node:test'
import assert from 'node:assert/strict'
import {BrowserChecker} from '../src/host/browser.ts'
test('basic accessible names accept native wrapping labels and aria-labelledby but reject unnamed controls',async()=>{
 const checker=new BrowserChecker(),criteria=[{id:'names',kind:'a11y_basics',mandatory:true}],viewports=[{width:1280,height:900}]
 const check=async(html:string)=>checker.check({'index.html':{content:html,type:'text/html'}},'index.html',criteria,viewports)
 const valid=await check('<!doctype html><html lang="zh"><body><label><input type="radio" name="scope">全局知识</label><label><input type="checkbox">UI 设计图</label><span id="name">补充需求</span><input aria-labelledby="name"><label for="text">问题</label><textarea id="text"></textarea><label>状态<select><option>确认</option></select></label><input type="hidden"></body></html>')
 assert.equal(valid.items[0].status,'pass');assert.equal(valid.items[0].actual,0)
 const invalid=await check('<!doctype html><html><body><input aria-labelledby="missing"><textarea></textarea><select><option>未命名</option></select></body></html>')
 assert.equal(invalid.items[0].status,'fail');assert.equal(invalid.items[0].actual,3)
})
