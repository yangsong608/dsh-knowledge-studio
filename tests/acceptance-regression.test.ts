import {test} from 'node:test'
import assert from 'node:assert/strict'
import {BrowserChecker} from '../src/host/browser.ts'
const target=(by:string,name:string,role?:string)=>({by,name,...(role?{role}:{})})
const searchCase={id:'empty',name:'无匹配空态',given:[{kind:'count',target:target('role','','listitem'),expected:2}],steps:[{action:'fill',target:target('label','关键词'),value:'不存在'}],assertions:[{kind:'count',target:target('role','','listitem'),expected:0},{kind:'visible',target:target('text','暂无结果')}]}
const broken='<html><body><label>关键词<input></label><button onclick="document.querySelector(\'p\').hidden=false">检索</button><p hidden>操作成功</p><ul><li>导航规范</li><li>按钮规范</li></ul></body></html>'
test('a visible requirement and generic feedback cannot pass the confirmed search/empty acceptance',async()=>{
 const checker=new BrowserChecker(),result=await checker.check({'index.html':{content:broken,type:'text/html; charset=utf-8'}},'index.html',[{id:'search-empty',kind:'acceptance_case',mandatory:true,case:searchCase}],[{width:1280,height:900}])
 assert.equal(result.items[0].status,'fail')
 assert.equal(result.items[0].actual.observations[1].actual,2)
})
test('browser runs frozen search and reset steps with exact observable assertions',async()=>{
 const html='<html><body><label>关键词<input oninput="document.querySelectorAll(\'li\').forEach(e=>e.hidden=!e.textContent.includes(this.value));document.querySelector(\'p\').hidden=!this.value"></label><button onclick="document.querySelector(\'input\').value=\'\';document.querySelectorAll(\'li\').forEach(e=>e.hidden=false);document.querySelector(\'p\').hidden=true">清空</button><p hidden>暂无结果</p><ul><li>导航规范</li><li>按钮规范</li></ul></body></html>'
 const reset={...searchCase,id:'reset',steps:[...searchCase.steps,{action:'click',target:target('role','清空','button')}],assertions:[{kind:'count',target:target('role','','listitem'),expected:2},{kind:'hidden',target:target('text','暂无结果')}]}
 const checker=new BrowserChecker(),result=await checker.check({'index.html':{content:html,type:'text/html; charset=utf-8'}},'index.html',[{id:'search-empty',kind:'acceptance_case',mandatory:true,case:searchCase},{id:'search-reset',kind:'acceptance_case',mandatory:true,case:reset}],[{width:1280,height:900}])
 assert.deepEqual(result.items.map((x:any)=>x.status),['pass','pass'])
})
