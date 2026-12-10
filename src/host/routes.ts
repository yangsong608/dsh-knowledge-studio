import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {themePreview} from './theme-preview.ts'
import {componentPatterns} from './components.ts'
import {componentVariant} from './component-visuals.ts'
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { Capabilities } from './capabilities.ts'
import type { Application } from './application.ts'
import { envelope } from './application.ts'
import { randomUUID, createHash } from 'node:crypto'
import { managementHTML, managementCSS, managementScript } from './ui.ts'
import { fail } from '../shared/errors.ts'
import { toRef } from './workflow.ts'
import { workbenchHTML, workbenchCSS, workbenchScript } from './workbench.ts'

const CURRENT_DIR = dirname(fileURLToPath(import.meta.url))
function readWebAsset(filename: string): string | undefined {
  const candidates = [
    join(CURRENT_DIR, '../web', filename),
    join(CURRENT_DIR, 'web', filename),
    join(CURRENT_DIR, '../../src/web', filename),
    join(CURRENT_DIR, '../../lib/web', filename),
  ]
  for (const p of candidates) {
    if (existsSync(p)) return readFileSync(p, 'utf8')
  }
  return undefined
}

const SECTION_PICKER_SCRIPT = `<script data-ks-picker="1">(()=>{let on=false,ov=null,lbl=null;function ensure(){if(!ov){ov=document.createElement('div');ov.style.cssText='position:fixed;pointer-events:none;z-index:2147483646;border:2px solid #2563eb;background:rgba(37,99,235,0.12);border-radius:6px;display:none;transition:all 80ms';lbl=document.createElement('span');lbl.style.cssText='position:absolute;top:-24px;left:0;background:#2563eb;color:#fff;font:12px/1.2 system-ui,sans-serif;padding:3px 8px;border-radius:4px;white-space:nowrap';ov.appendChild(lbl);document.body.appendChild(ov)}}function findSec(el){while(el&&el!==document.body){if(el.dataset&&el.dataset.section)return el;el=el.parentElement}return null}window.addEventListener('message',e=>{if(e.data&&e.data.type==='ks-select-mode'){on=!!e.data.enabled;ensure();if(!on)ov.style.display='none'}});document.addEventListener('mousemove',e=>{if(!on)return;ensure();const sec=findSec(e.target);if(!sec){ov.style.display='none';return}const r=sec.getBoundingClientRect();ov.style.display='block';ov.style.left=r.left+'px';ov.style.top=r.top+'px';ov.style.width=r.width+'px';ov.style.height=r.height+'px';lbl.textContent=sec.dataset.sectionName||sec.dataset.section},true);document.addEventListener('click',e=>{if(!on)return;const sec=findSec(e.target);if(!sec)return;e.preventDefault();e.stopPropagation();parent.postMessage({type:'ks-section-picked',sectionId:sec.dataset.section,sectionName:sec.dataset.sectionName||sec.dataset.section,componentType:sec.dataset.componentType||''},'*')},true)})();</script>`

function injectSectionPicker(html: string): string {
  if (html.includes('data-ks-picker="1"')) return html
  if (/<\/body>/i.test(html)) return html.replace(/<\/body>/i, `${SECTION_PICKER_SCRIPT}\n</body>`)
  return html + '\n' + SECTION_PICKER_SCRIPT
}

function send(res: ServerResponse, status: number, body: string, type: string): void {
  res.writeHead(status, {
    'content-type': type + '; charset=utf-8', 'content-length': Buffer.byteLength(body),
    'cache-control': 'no-store', 'x-content-type-options': 'nosniff',
    'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'self'; base-uri 'none'; form-action 'none'",
    'referrer-policy': 'no-referrer',
  })
  res.end(body)
}
type MediaByteRange = { start: number; end: number }
// Range policy for /kb-app/video: a single byte range is supported for GET.
// Multiple/malformed/unsupported Range values are ignored and get the full
// 200 response as allowed by RFC 9110 section 14.2. HEAD is never ranged.
// Satisfiable single ranges get 206; unsatisfiable ones get 416 with bytes */size.
function mediaByteRange(header: string | string[] | undefined, size: number): MediaByteRange | 'unsatisfiable' | undefined {
  if (typeof header !== 'string') return undefined
  const match = /^bytes=(\d*)-(\d*)$/i.exec(header.trim())
  if (!match) return undefined
  const [, startText, endText] = match
  if (startText === '' && endText === '') return undefined
  if (size <= 0) return 'unsatisfiable'
  if (startText === '') {
    const suffix = Number(endText)
    if (!Number.isSafeInteger(suffix)) return undefined
    if (suffix === 0) return 'unsatisfiable'
    return { start: Math.max(size - suffix, 0), end: size - 1 }
  }
  const start = Number(startText)
  if (!Number.isSafeInteger(start)) return undefined
  const end = endText === '' ? size - 1 : Number(endText)
  if (!Number.isSafeInteger(end)) return undefined
  if (start >= size || start > end) return 'unsatisfiable'
  return { start, end: Math.min(end, size - 1) }
}
export function managementRoute(status: Capabilities, app?: Application) {
  const session = randomUUID()
  return {
    kind: 'prefix' as const, path: '/kb-app',
    async handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
      if (!['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress ?? '') || !/^(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/.test(req.headers.host ?? '')) { send(res, 403, '{"code":"LOCAL_ACCESS_REQUIRED"}', 'application/json'); return }
      if (req.headers.origin && req.headers.origin !== 'http://' + req.headers.host && req.headers.origin !== 'https://' + req.headers.host) {
        send(res, 403, '{"code":"ORIGIN_DENIED"}', 'application/json'); return
      }
      let pathname: string
      try { pathname = new URL(req.url ?? '/', 'http://localhost').pathname } catch { send(res, 400, '{}', 'application/json'); return }
      if (app && pathname === '/kb-app/api' && req.method === 'POST') {
        if (req.headers['x-studio-session'] !== session || req.headers['sec-fetch-site'] === 'cross-site') { send(res, 403, '{"code":"MANAGEMENT_AUTH_REQUIRED"}', 'application/json'); return }
        const result = await envelope(async () => {
          const chunks: Buffer[] = []; let size = 0
          for await (const chunk of req) { size += chunk.length; if (size > 8 * 1024 * 1024) fail('REQUEST_TOO_LARGE'); chunks.push(Buffer.from(chunk)) }
          let input: any
          try { input = JSON.parse(Buffer.concat(chunks).toString()) } catch { fail('INVALID_ARGUMENTS') }
          const args = input.args ?? {}, project = input.project
          if (input.action.startsWith('studio.')) return app.studio(input.action,args,project)
          if (input.action === 'state') {
            const owner = args.project ?? project
            return { selectedProject: app.selectedProject??null, warnings: app.runtimeWarnings, projects: app.flow.assets.list('project'), matrices: [...app.flow.assets.list('matrix'), ...(owner ? app.flow.assets.list('matrix', owner) : [])], ...(owner ? { selections: app.flow.assets.list('selection', owner), specs: app.flow.assets.list('spec', owner), artifacts: app.flow.assets.list('artifact', owner), reports: app.flow.assets.list('verification', owner).filter(r => r.id.startsWith('verify-')).map(r=>app.flow.report(r,owner)), jobs: app.kb.state.db.prepare("SELECT job_id FROM ingest_jobs WHERE json_extract(detail_json,'$.project')=? ORDER BY updated DESC LIMIT 10").all(owner).map(row => app.kb.state.job(String(row.job_id), owner)) } : {}) }
          }
          if (input.action === 'jobs') return app.kb.state.db.prepare("SELECT job_id FROM ingest_jobs WHERE json_extract(detail_json,'$.project') IS ? ORDER BY updated DESC LIMIT 20").all(project ?? null).map(row=>app.kb.state.job(String(row.job_id),project))
          if (input.action === 'cards') { const result = app.kb.store.list(project); const cards = result.cards.filter(card=>(!args.domain||card.domain===args.domain)&&(!args.level||card.level===args.level)); return { hits: cards.slice(0,100).map(card=>({ref:toRef(card),title:card.title,intent:card.intent,confidence:card.confidence,status:card.status,why:{fields:['浏览'],tokens:[],scope:card.scope}})), matchedCount:cards.length, filtered:[],truncated:cards.length>100,warnings:result.diagnostics.map(d=>d.code) } }
          if (input.action === 'tool') return app.call(args.name, args.input, project)
          if (input.action === 'preview') return app.preview(project, args)
          if (input.action === 'project.activate') {app.activateProject(args.id||undefined);return {selectedProject:app.selectedProject??null}}
          if (input.action === 'project.save') {
            if (args.expectedRevision) {const updated=app.flow.project('update', { id: args.id, expectedRevision: args.expectedRevision, patch: Object.fromEntries(['positioning','audience','constraints','tokens','hypotheses'].filter(key=>args[key]!==undefined).map(key=>[key,args[key]])) });app.activateProject(updated.id);return updated}
            const created=app.flow.project('create', args);app.activateProject(created.id);return created
          }
          if (input.action === 'project.lifecycle') {
            const userIntentRef = args.action === 'restore' ? undefined : app.flow.intent(project, args.action, { projectRef: toRef(args.projectRef) })
            return app.flow.project(args.action, { id: project, expectedRevision: args.projectRef.revision, userIntentRef })
          }
          if (input.action === 'matrix.save') return app.flow.matrix(args.draft, project)
          if (input.action === 'select') {
            const userIntentRef = app.flow.intent(project, 'select', { variantSetRef: toRef(args.variantSetRef), variantId: args.variantId })
            const selection = app.flow.select({ ...args, userIntentRef })
            return { selection, spec: app.flow.spec({ projectRef: args.projectRef, selectionRef: selection }) }
          }
          if (input.action === 'resolve') {
            const resolution = args.manualResolution
            const userIntentRef = app.flow.intent(project, 'resolve', { runRef: toRef(args.runRef), criterionId: resolution.criterionId, status: resolution.status })
            return app.flow.resolve({ ...args, project, manualResolution: { ...resolution, userIntentRef } })
          }
          fail('INVALID_ACTION')
        })
        send(res, result.ok ? 200 : 400, JSON.stringify(result), 'application/json'); return
      }
      if (!['GET', 'HEAD'].includes(req.method ?? '')) {
        res.setHeader('allow', 'GET, HEAD'); send(res, 405, '{"code":"READ_ONLY"}', 'application/json'); return
      }
      let path: string
      try { path = new URL(req.url ?? '/', 'http://localhost').pathname } catch { send(res, 400, '{}', 'application/json'); return }
      if (path === '/kb-app/status') { send(res, 200, JSON.stringify(status), 'application/json'); return }
      if(app&&path==='/kb-app/verification-image') {
        try {
          if(req.headers['sec-fetch-site']==='cross-site')fail('ORIGIN_DENIED')
          const q=new URL(req.url!,'http://localhost').searchParams
          const buffer=app.verificationImage({id:q.get('run'),revision:Number(q.get('revision')),contentHash:q.get('hash')},q.get('project')!,Number(q.get('width')))
          res.writeHead(200,{'content-type':'image/png','content-length':buffer.length,'cache-control':'no-store','x-content-type-options':'nosniff','content-security-policy':"default-src 'none'; sandbox"});res.end(buffer)
        } catch {send(res,404,'{"code":"EVIDENCE_UNAVAILABLE"}','application/json')}
        return
      }
      if(app&&path==='/kb-app/video') {
        try {
          if(req.headers['sec-fetch-site']==='cross-site')fail('ORIGIN_DENIED')
          const q=new URL(req.url!,'http://localhost').searchParams
          const buffer=app.drama.media(q.get('id')!,q.get('file')!,q.get('project')!)
          const headers: Record<string, string | number> = {'content-type':'video/mp4','cache-control':'no-store','x-content-type-options':'nosniff','content-security-policy':"default-src 'none'; sandbox",'accept-ranges':'bytes'}
          const range=req.method==='GET'?mediaByteRange(req.headers.range,buffer.length):undefined
          if(range==='unsatisfiable'){res.writeHead(416,{...headers,'content-range':`bytes */${buffer.length}`,'content-length':0});res.end();return}
          if(range){res.writeHead(206,{...headers,'content-range':`bytes ${range.start}-${range.end}/${buffer.length}`,'content-length':range.end-range.start+1});res.end(buffer.subarray(range.start,range.end+1));return}
          res.writeHead(200,{...headers,'content-length':buffer.length});res.end(req.method==='HEAD'?undefined:buffer)
        }catch{send(res,404,'{"code":"MEDIA_UNAVAILABLE"}','application/json')}
        return
      }
      if(app&&path==='/kb-app/asset') {
        try {
          if(req.headers['sec-fetch-site']==='cross-site')fail('ORIGIN_DENIED')
          const q=new URL(req.url!,'http://localhost').searchParams,project=q.get('project')!,ref={id:q.get('set')!,revision:Number(q.get('revision')),contentHash:q.get('hash')!}
          const set=app.flow.assets.read('variants',ref,project),file=app.visual.asset(set,q.get('candidate')!,q.get('file')!,project)
          res.writeHead(200,{'content-type':file.type,'content-length':file.content.length,'cache-control':'no-store','x-content-type-options':'nosniff','content-security-policy':"default-src 'none'; style-src 'unsafe-inline'; sandbox",'content-disposition':'attachment; filename="'+q.get('file')+'"'});res.end(file.content)
        }catch{send(res,404,'{"code":"ASSET_UNAVAILABLE"}','application/json')}
        return
      }
      if(app&&path==='/kb-app/component-fixed-preview') {
        try {
          if(req.headers['sec-fetch-site']==='cross-site')fail('ORIGIN_DENIED')
          const q=new URL(req.url!,'http://localhost').searchParams,project=q.get('project')
          if(!project)fail('PROJECT_REQUIRED')
          const card=app.kb.read({id:q.get('card')!,revision:Number(q.get('revision')),contentHash:q.get('hash')!},project)
          if(card.scope!=='project'||card.projectId!==project||!card.componentId)fail('NOT_FOUND')
          const spec=card.componentSpec as {implementationHtml?:string;implementationHash?:string}|undefined,body=spec?.implementationHtml
          if(typeof body!=='string'||createHash('sha256').update(body).digest('hex')!==spec?.implementationHash)fail('SOURCE_CHANGED')
          res.writeHead(200,{'content-type':'text/html; charset=utf-8','content-length':Buffer.byteLength(body),'cache-control':'no-store','x-content-type-options':'nosniff','referrer-policy':'no-referrer','content-security-policy':"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'; frame-ancestors 'self'; sandbox allow-scripts allow-forms"});res.end(body)
        }catch{send(res,404,'{"code":"COMPONENT_UNAVAILABLE"}','application/json')}
        return
      }
      if(app&&(path==='/kb-app/library-preview'||path==='/kb-app/library-theme-image')) {
        if(req.headers['sec-fetch-site']==='cross-site'){send(res,403,'{"code":"CROSS_SITE_REQUEST"}','application/json');return}
        try{
          const q=new URL(req.url!,'http://localhost').searchParams,svg=path.endsWith('image');let body:string
          if(svg)body=themePreview(q.get('id')!)
          else if(q.get('reference')){const job=app.designLibrary.reference(q.get('project')!,q.get('reference')!);if(!['review','adopted'].includes(job.status)||!job.result?.implementationHtml)fail('NOT_FOUND');body=job.result.implementationHtml;if(createHash('sha256').update(body).digest('hex')!==job.result.implementationHash)fail('SOURCE_CHANGED')}
          else body=app.designLibrary.preview(Object.fromEntries(q))
          res.writeHead(200,{'content-type':svg?'image/svg+xml; charset=utf-8':'text/html; charset=utf-8','content-length':Buffer.byteLength(body),'cache-control':'no-store','x-content-type-options':'nosniff','referrer-policy':'no-referrer','content-security-policy':svg?"default-src 'none'; sandbox":"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'; frame-ancestors 'self'; sandbox allow-scripts allow-forms"});res.end(body)
        }catch{send(res,404,'{"code":"UI_PREVIEW_UNAVAILABLE"}','application/json')}
        return
      }
      if(app&&(path==='/kb-app/component-image'||path==='/kb-app/component-preview')) {
        try {
          const q=new URL(req.url!,'http://localhost').searchParams,pattern=componentPatterns.find(p=>p.id===q.get('id'))
          if(!pattern)fail('NOT_FOUND')
          const variant=componentVariant(pattern,q.get('style')??'clear'),preview=path.endsWith('preview')
          const body=preview?variant.html:(q.has('style')?variant.svg:pattern.svg)
          res.writeHead(200,{'content-type':preview?'text/html; charset=utf-8':'image/svg+xml; charset=utf-8','content-length':Buffer.byteLength(body),'cache-control':'no-store','x-content-type-options':'nosniff','referrer-policy':'no-referrer','content-security-policy':preview?"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'; frame-ancestors 'self'; sandbox allow-scripts allow-forms":"default-src 'none'; sandbox"})
          res.end(body)
        } catch {send(res,404,'{"code":"COMPONENT_UNAVAILABLE"}','application/json')}
        return
      }
      if(app&&path==='/kb-app/v2-screenshot') {
        try {
          if(req.headers['sec-fetch-site']==='cross-site')fail('ORIGIN_DENIED')
          const q=new URL(req.url!,'http://localhost').searchParams
          const buffer=app.generatorV2.getScreenshot(q.get('id')!,Number(q.get('revision')||1),q.get('file')!,q.get('variant')||undefined)
          res.writeHead(200,{'content-type':'image/png','content-length':buffer.length,'cache-control':'no-store','x-content-type-options':'nosniff','content-security-policy':"default-src 'none'; sandbox"});res.end(buffer)
        } catch {send(res,404,'{"code":"SCREENSHOT_UNAVAILABLE"}','application/json')}
        return
      }
      if(app&&path==='/kb-app/v2-draft-preview') {
        try {
          if(req.headers['sec-fetch-site']==='cross-site')fail('ORIGIN_DENIED')
          const q=new URL(req.url!,'http://localhost').searchParams
          const html=app.assetClassifier.renderDraftPreviewHtml(q.get('id')!, q.get('theme')==='light'?'light':'dark')
          res.writeHead(200,{'content-type':'text/html; charset=utf-8','content-length':Buffer.byteLength(html),'cache-control':'no-store','x-content-type-options':'nosniff','referrer-policy':'no-referrer','content-security-policy':"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; font-src data:; base-uri 'none'; form-action 'none'; frame-ancestors 'self'; sandbox allow-scripts allow-forms"})
          res.end(html)
        } catch {send(res,404,'{"code":"DRAFT_PREVIEW_UNAVAILABLE"}','application/json')}
        return
      }
      if(app&&path==='/kb-app/v2-component-preview') {
        try {
          if(req.headers['sec-fetch-site']==='cross-site')fail('ORIGIN_DENIED')
          const q=new URL(req.url!,'http://localhost').searchParams
          const targetId=q.get('id')!, theme=q.get('theme')||'light'
          const html=app.visualEffects.get(targetId)
            ? app.visualEffects.renderPreviewHtml(targetId, theme)
            : app.componentLibrary.renderPreviewHtml(targetId, theme)
          if(!html)fail('NOT_FOUND')
          res.writeHead(200,{'content-type':'text/html; charset=utf-8','content-length':Buffer.byteLength(html),'cache-control':'no-store','x-content-type-options':'nosniff','referrer-policy':'no-referrer','content-security-policy':"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; font-src data:; base-uri 'none'; form-action 'none'; frame-ancestors 'self'; sandbox allow-scripts allow-forms"})
          res.end(html)
        } catch {send(res,404,'{"code":"COMPONENT_PREVIEW_UNAVAILABLE"}','application/json')}
        return
      }
      if(app&&path==='/kb-app/v2-artifact-html') {
        try {
          if(req.headers['sec-fetch-site']==='cross-site')fail('ORIGIN_DENIED')
          const q=new URL(req.url!,'http://localhost').searchParams
          const record=app.generatorV2.get(q.get('id')!)
          const revNum=q.get('revision')?Number(q.get('revision')):record.currentRevision
          const rev=record.revisions.find(r=>r.revision===revNum)
          if(!rev||!['prototype','ui-design'].includes(record.kind))fail('NOT_FOUND')
          const pageId=q.get('page')||undefined
          const variantId=q.get('variant')||record.finalizedVariantId||undefined
          const rawHtml=(pageId&&rev.pageDrafts?.[pageId]?.html)
            ||(record.kind==='ui-design'?(rev.variants?.find(v=>v.id===variantId)??rev.variants?.[0])?.html:rev.content)
          if(!rawHtml)fail('NOT_FOUND')
          const html=injectSectionPicker(rawHtml)
          res.writeHead(200,{'content-type':'text/html; charset=utf-8','content-length':Buffer.byteLength(html),'cache-control':'no-store','x-content-type-options':'nosniff','referrer-policy':'no-referrer','content-security-policy':"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; font-src data:; base-uri 'none'; form-action 'none'; frame-ancestors 'self'; sandbox allow-scripts allow-forms"})
          res.end(html)
        } catch {send(res,404,'{"code":"PROTOTYPE_UNAVAILABLE"}','application/json')}
        return
      }
      if(app&&path==='/kb-app/flowchart.js'){const js=readWebAsset('flowchart.js');if(js){send(res,200,js,'application/javascript');return}}
      if(app&&path==='/kb-app/v2.css'){const css=readWebAsset('styles.css');if(css){send(res,200,css,'text/css');return}}
      if(app&&path==='/kb-app/v2.js'){const js=readWebAsset('app.js');if(js){send(res,200,js,'application/javascript');return}}
      if(app&&path==='/kb-app/workbench.js'){send(res,200,workbenchScript,'application/javascript');return}
      if(app&&path==='/kb-app/workbench.css'){send(res,200,workbenchCSS,'text/css');return}
      if (app && path === '/kb-app/app.js') { send(res, 200, managementScript, 'application/javascript'); return }
      if (app && path === '/kb-app/app.css') { send(res, 200, managementCSS, 'text/css'); return }
      if (!['/kb-app','/kb-app/','/kb-app/v1','/kb-app/legacy','/kb-app/ingest','/kb-app/knowledge','/kb-app/design','/kb-app/components','/kb-app/projects'].includes(path)) { send(res, 404, '{"code":"NOT_FOUND"}', 'application/json'); return }
      if (app) {
        res.setHeader('content-security-policy', "default-src 'none'; script-src 'self'; media-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-src 'self' http://127.0.0.1:*; frame-ancestors 'self'; base-uri 'none'; form-action 'self'")
        const v2Html = readWebAsset('index.html')?.replace('__STUDIO_SESSION__', session)
        const body = path==='/kb-app/legacy'?managementHTML(session):(path==='/kb-app/v1'||!v2Html)?workbenchHTML(session):v2Html
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'content-length': Buffer.byteLength(body), 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer' }); res.end(body); return
      }
      send(res, 200, `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>设计知识工作台 · 接入状态</title>
<style>body{margin:0;background:#f5f5f2;color:#1f2933;font:16px/1.7 system-ui,sans-serif}main{max-width:900px;margin:6vh auto;padding:32px}small{color:#626d77}h1{font-size:30px;line-height:1.3}section{background:white;border:1px solid #d9deda;padding:24px;margin:24px 0}li{margin:10px 0}code{font-size:14px}a{color:#245d46}</style>
<main><small>DSH KNOWLEDGE STUDIO · 开发阶段 1</small><h1>设计知识工作台</h1><p>从可追溯的参考开始，让设计选择有据可查。</p><section><h2>接入状态</h2><ul><li>精确版本读取：已接入 <code>kb_read</code></li><li>知识写入：等待证据与近邻闸门</li><li>隔离预览：待验证</li><li>独立语义验收：待验证</li></ul><a href="/kb-app/status">查看结构化能力报告</a></section><p>当前为只读接入薄片。项目、摄入、候选、规范和验收界面将在后续阶段开放。</p></main></html>`, 'text/html')
    },
  }
}
