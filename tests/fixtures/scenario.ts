import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {Application} from '../../src/host/application.ts'
import {toRef} from '../../src/host/workflow.ts'
import {acceptanceHash} from '../../src/host/acceptance.ts'
export const cases=[{id:'empty',name:'无匹配空态',given:[{kind:'count',target:{by:'role',role:'listitem',name:''},expected:2}],steps:[{action:'fill',target:{by:'label',name:'关键词'},value:'不存在'},{action:'click',target:{by:'role',role:'button',name:'搜索'}}],assertions:[{kind:'count',target:{by:'role',role:'listitem',name:''},expected:0},{kind:'visible',target:{by:'text',name:'暂无结果'}}]},{id:'reset',name:'清空恢复',given:[],steps:[{action:'fill',target:{by:'label',name:'关键词'},value:'不存在'},{action:'click',target:{by:'role',role:'button',name:'搜索'}},{action:'click',target:{by:'role',role:'button',name:'清空'}}],assertions:[{kind:'count',target:{by:'role',role:'listitem',name:''},expected:2},{kind:'hidden',target:{by:'text',name:'暂无结果'}}]}]
export function html(layout='top',sample='按钮规范',broken=false){return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><style>body{margin:32px;font:16px system-ui}main{max-width:1100px}section{min-height:360px;${layout==='side'?'display:grid;grid-template-columns:300px 1fr;gap:48px':'display:block'}}.controls{${layout==='side'?'display:flex;flex-direction:column;gap:24px':'display:flex;align-items:center;gap:16px'}}input,button{padding:12px}ul{padding:32px 48px;background:#f5f2fb}li{margin:20px 0}[hidden]{display:none!important}</style></head><body><main><h1>本地知识检索（演示数据）</h1><section data-requirement-id="search"><div class="controls"><label>关键词<input id="term"></label><button id="search">搜索</button><button id="clear">清空</button></div><div class="results"><ul><li>导航规范</li><li>${sample}</li></ul><p id="empty" hidden>暂无结果</p></div></section></main><script>document.querySelector('#search').onclick=()=>{${broken?'':"const value=document.querySelector('#term').value;document.querySelectorAll('li').forEach(e=>e.hidden=!e.textContent.includes(value));document.querySelector('#empty').hidden=!!document.querySelector('li:not([hidden])')"}};document.querySelector('#clear').onclick=()=>{document.querySelector('#term').value='';document.querySelectorAll('li').forEach(e=>e.hidden=false);document.querySelector('#empty').hidden=true}</script></body></html>`}
export function setup(t:any,pages:string[],count=pages.length){
 const root=mkdtempSync(join(tmpdir(),'scenario-check-'));let n=0
 const app=new Application(root,{autoRebuild:false,agent:{run:async()=>({taskId:'fixture-scenario-'+(++n),text:JSON.stringify({directions:[{title:'方向'+n,rationale:'演示检索',tradeoff:'本地数据',html:pages[n-1]??pages[0]}]})})}})
 t.after(()=>{app.close();rmSync(root,{recursive:true,force:true})})
 const p=app.flow.project('create',{id:'scenario',positioning:'本地知识检索',audience:'设计师',constraints:{platform:'desktop',entries:4,minWidth:1280,hard:[]},tokens:{background:'#ffffff',surface:'#ffffff',text:'#222222',accent:'#7052a3',spacing:16,radius:8,font:'system-ui',motion:0}})
 const row:any={id:'search',dimension:'任务',requirement:'关键词检索，空态与清空恢复',priority:'must',status:'confirmed',acceptance:'无匹配时列表为零并显示暂无结果，清空后恢复两条样例',sourceTurnIds:[],origin:'manual',locked:true}
 row.acceptanceContract={version:1,approved:true,requirementHash:acceptanceHash(row),preconditions:'导航规范和按钮规范两条本地样例',cases}
 const req=app.flow.assets.save('requirements',{id:'requirements-scenario',mode:'demo',projectId:p.id,title:'检索',turns:[],questions:[],matrix:[row]},0,undefined,p.id)
 const brief=app.flow.assets.save('brief',{id:'brief-scenario',projectRef:toRef(p),requirementsRef:toRef(req),requirementMatrix:[row],outputKind:'demo',count,request:'本地知识检索',knowledge:[],gaps:[]},0,undefined,p.id)
 return{app,p,req,brief,root}
}
