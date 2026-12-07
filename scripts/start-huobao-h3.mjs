#!/usr/bin/env node
import {DatabaseSync} from 'node:sqlite'
import {spawn} from 'node:child_process'
import {resolve} from 'node:path'

// Credentials remain in memory; Studio persists only H3_GATEWAY_TOKEN's name.
const args=process.argv.slice(2),separator=args.indexOf('--'),options=separator<0?args:args.slice(0,separator),childArgs=separator<0?[]:args.slice(separator+1)
let dbPath,configId=16,describe=false
for(let i=0;i<options.length;i++){
 const key=options[i]
 if(key==='--db')dbPath=options[++i]
 else if(key==='--config-id')configId=Number(options[++i])
 else if(key==='--describe')describe=true
 else throw new Error('参数无效：使用 --db <火宝数据库> [--config-id 16] [--describe] -- <DSH 参数>')
}
if(!dbPath||!Number.isSafeInteger(configId)||configId<1)throw new Error('需要 --db 和有效配置 ID')
let db,row
try{
 db=new DatabaseSync(resolve(dbPath),{readOnly:true})
 row=db.prepare('SELECT provider, service_type, base_url, api_key, settings, is_active FROM ai_service_configs WHERE id=?').get(configId)
}catch{throw new Error('无法只读打开火宝配置数据库或配置表')}
finally{db?.close()}
if(!row||row.provider!=='comfyui'||row.service_type!=='video'||!row.is_active||!row.api_key)throw new Error('所选配置不是已启用且有凭据的 ComfyUI 视频配置')
let url,settings
try{url=new URL(row.base_url);settings=JSON.parse(row.settings||'{}')}catch{throw new Error('火宝配置格式无效')}
if(!['http:','https:'].includes(url.protocol)||url.username||url.password||url.search||url.hash||typeof settings.workflow_slug!=='string'||!/^[-a-zA-Z0-9_]{1,120}$/.test(settings.workflow_slug))throw new Error('网关地址或命名工作流无效')
const config={provider:'comfyui',mode:'h3',baseUrl:url.href.replace(/\/$/,''),workflowSlug:settings.workflow_slug,model:'comfyui-video',apiKeyEnv:'H3_GATEWAY_TOKEN'}
if(describe){console.log(JSON.stringify({sourceConfigId:configId,video:config,credentialAvailable:true,plaintextHttp:url.protocol==='http:',credentialPersisted:false},null,2));process.exit(0)}
if(!childArgs.length)throw new Error('请在 -- 后提供 DSH 启动参数；--describe 可仅检查配置')
const child=spawn(process.env.DSH_BIN||'dsh',childArgs,{stdio:'inherit',env:{...process.env,H3_GATEWAY_TOKEN:row.api_key}})
child.on('error',()=>{console.error('DSH 启动失败；请设置 DSH_BIN 为可执行文件路径');process.exitCode=1})
child.on('exit',(code,signal)=>{process.exitCode=code??(signal==='SIGINT'?130:143)})
for(const signal of ['SIGTERM','SIGINT'])process.on(signal,()=>child.kill(signal))
