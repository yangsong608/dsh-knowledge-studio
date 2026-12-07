import { Layout } from './layout.ts'
import { createHash, randomUUID } from 'node:crypto'
import { existsSync, statSync, openSync, closeSync, fsyncSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { extname, join, relative } from 'node:path'
import { fail } from '../shared/errors.ts'
import { contentHash } from '../shared/schema.ts'
import { safeId, within } from './paths.ts'
import { fetchPublicDocument, extractDocument } from './webpage.ts'

export function sanitize(text: string): string {
  if (typeof text !== 'string' || Buffer.byteLength(text) > 2 * 1024 * 1024) fail('SOURCE_TOO_LARGE')
  if (/(?:sk-|gh[pousr]_|github_pat_)[a-zA-Z0-9_-]{20,}|AKIA[A-Z0-9]{16}|-----BEGIN [A-Z ]*PRIVATE KEY-----|(?:api[_-]?key|password|secret)["']?\s*[:=]\s*["']?[a-zA-Z0-9_\-+/]{16,}/i.test(text)) fail('SENSITIVE_INPUT')
  return text.replace(/^(?:authorization|proxy-authorization|cookie|set-cookie):.*(?:\r?\n|$)/gim, '').replace(/\r\n/g, '\n')
}
export function textHash(text: string): string { return createHash('sha256').update(text).digest('hex') }
export class Sources {
  private readonly lifecycle = new AbortController()
  stop() { this.lifecycle.abort() }
  readonly layout: Layout
  readonly root: string; readonly localRoots: string[]; readonly fetcher: typeof fetch
  constructor(root: string, localRoots: string[] = [root], fetcher: typeof fetch = fetch, layout = new Layout(root)) { this.layout = layout; this.root = root; this.localRoots = localRoots; this.fetcher = fetcher }
  async snapshot(input: any, project?: string): Promise<any> {
    if (project) safeId(project)
    let text: string, identity: string, sourceType: string, meta: any = {}, url: string | undefined, requestedRef: string | undefined, resolvedRevision: string | undefined
    const omissions: string[] = []
    if (input?.type === 'text') {
      text = sanitize(input.text); identity = 'text:' + textHash(text); sourceType = 'text'
      if(input.format==='markdown'){sourceType='markdown';meta={title:String(input.fileName??'导入的 Markdown')};identity='markdown-upload:'+meta.title+':'+textHash(text)}
    } else if (input?.type === 'markdown') {
      const file = String(input.path)
      if (extname(file).toLowerCase() !== '.md') fail('INVALID_SOURCE')
      let allowed: string | undefined
      for (const root of this.localRoots) { try { allowed = within(root, file); break } catch {} }
      if (!allowed) fail('SOURCE_NOT_AUTHORIZED')
      if (statSync(allowed).size > 2 * 1024 * 1024) fail('SOURCE_TOO_LARGE')
      text = sanitize(readFileSync(allowed, 'utf8')); identity = 'markdown:' + allowed; sourceType = 'markdown'; meta = { localPath: allowed }
    } else if (input?.type === 'webpage') {
      sanitize(input.url)
      const fetched = await fetchPublicDocument(input.url,{signal:this.lifecycle.signal})
      const doc = /text\/html|xhtml/.test(fetched.type) ? await extractDocument(fetched.body) : {title:new URL(fetched.url).pathname,text:fetched.body}
      text = sanitize(doc.text); identity = fetched.url; sourceType = 'webpage'; url = fetched.url; meta = {title:doc.title, requestedUrl:input.url}
    } else if (input?.type === 'github') {
      const result = await this.github(input.url,input.includeSkills===true,Array.isArray(input.directions)?input.directions.filter((s:any)=>typeof s==='string').slice(0,10):[])
      text = sanitize(result.text); identity = result.identity; sourceType = result.sourceType; meta = result.meta; url = result.identity; requestedRef = result.requestedRef; resolvedRevision = result.resolvedRevision; omissions.push(...result.omissions)
    } else fail('INVALID_SOURCE')
    if (!text.trim()) fail('EMPTY_SOURCE')
    const hash = textHash(text)
    const id = 'src-' + contentHash({ identity, hash, project: project ?? null, requestedRef: requestedRef ?? null, resolvedRevision: resolvedRevision ?? null }).slice(0, 40)
    const dir = this.layout.path(join('kb/raw',id))
    if (existsSync(dir)) return this.read(id, project).manifest
    const manifest: any = { schemaVersion: 1, id, sourceIdentity: identity, sourceType, fetchedAt: new Date().toISOString(), contentHash: hash, rawPath: relative(this.root, join(dir, 'content.md')), meta, completeness: omissions.length ? 'partial' : 'complete', omissions, ...(project ? { projectId: project } : {}), ...(url ? { canonicalUrl: url } : {}), ...(requestedRef ? { requestedRef } : {}), ...(resolvedRevision ? { resolvedRevision } : {}) }
    manifest.manifestHash = contentHash(manifest)
    const parent = this.layout.path('kb/raw'); mkdirSync(parent, { recursive: true, mode: 0o700 })
    const temp = this.layout.guard(join(parent, '.snapshot-' + randomUUID())); mkdirSync(temp, { mode: 0o700 })
    try {
      writeFileSync(join(temp, 'content.md'), text, { mode: 0o600 }); writeFileSync(join(temp, 'manifest.json'), JSON.stringify(manifest, null, 2), { mode: 0o600 })
      for (const file of ['content.md','manifest.json']) { const fd = openSync(join(temp,file),'r'); try { fsyncSync(fd) } finally { closeSync(fd) } }
      try { renameSync(temp, dir) } catch (e) { if (!existsSync(dir)) throw e }
      const fd = openSync(parent,'r'); try { fsyncSync(fd) } finally { closeSync(fd) }
    } finally { rmSync(temp, { recursive: true, force: true }) }
    return this.read(id, project).manifest
  }
  read(id: string, project?: string): { manifest: any; text: string } {
    const dir = this.layout.path(join('kb/raw',safeId(id)))
    if (!existsSync(join(dir, 'manifest.json'))) fail('INVALID_EVIDENCE')
    const manifest = JSON.parse(readFileSync(this.layout.guard(join(dir, 'manifest.json')), 'utf8'))
    const { manifestHash, ...unsigned } = manifest
    if (manifestHash !== contentHash(unsigned)) fail('SNAPSHOT_CORRUPT')
    if (manifest.projectId && manifest.projectId !== project) fail('EVIDENCE_NOT_AUTHORIZED')
    const text = readFileSync(this.layout.guard(join(dir, 'content.md')), 'utf8')
    if (manifest.id !== id || manifest.contentHash !== textHash(text)) fail('SNAPSHOT_CORRUPT')
    return { manifest, text }
  }
  evidence(evidence: any[], project?: string): void {
    if (!Array.isArray(evidence) || !evidence.length) fail('INVALID_EVIDENCE')
    for (const e of evidence) {
      const { text } = this.read(e.snapshotId, project)
      const loc = e.locator; let selected = ''
      if (loc?.kind === 'lines') {
        const match = /^(\d+)-(\d+)$/.exec(loc.value), lines = text.split('\n')
        if (!match || +match[1]! < 1 || +match[2]! < +match[1]! || +match[2]! > lines.length) fail('INVALID_EVIDENCE')
        selected = lines.slice(+match[1]! - 1, +match[2]!).join('\n')
      } else if (loc?.kind === 'section') {
        const lines = text.split('\n'), start = lines.findIndex(l => l.replace(/^#+\s*/, '').trim() === loc.value)
        if (start < 0) fail('INVALID_EVIDENCE')
        const end = lines.findIndex((l, i) => i > start && /^#{1,6}\s/.test(l))
        selected = lines.slice(start, end < 0 ? undefined : end).join('\n')
      } else if (loc?.kind === 'text-range') {
        const m = /^(\d+)-(\d+)$/.exec(loc.value)
        if (!m || +m[2]! <= +m[1]! || +m[2]! > text.length) fail('INVALID_EVIDENCE')
        selected = text.slice(+m[1]!, +m[2]!)
      } else if (loc?.kind === 'comment') {
        const at = text.indexOf('<!-- comment:' + loc.value + ' -->')
        if (at < 0) fail('INVALID_EVIDENCE')
        const end = text.indexOf('<!-- comment:', at + 1); selected = text.slice(at, end < 0 ? undefined : end)
      } else fail('INVALID_EVIDENCE')
      if (!selected.trim() || e.quote !== undefined && !selected.includes(e.quote)) fail('INVALID_EVIDENCE')
    }
  }
  private async api(path: string): Promise<any> {
    const response = await this.fetcher('https://api.github.com' + path, { redirect: 'error', signal: AbortSignal.any([this.lifecycle.signal, AbortSignal.timeout(20000)]), headers: { accept: 'application/vnd.github+json', 'user-agent': 'dsh-knowledge-studio' } })
    if (!response.ok) fail(response.status === 429 || response.status === 403 && response.headers.get('x-ratelimit-remaining') === '0' ? 'SOURCE_RATE_LIMITED' : response.status === 401 || response.status === 403 ? 'SOURCE_AUTH_REQUIRED' : 'SOURCE_FETCH_FAILED')
    const reader = response.body?.getReader(); if (!reader) fail('SOURCE_FETCH_FAILED')
    const chunks: Uint8Array[] = []; let bytes = 0
    try { while (true) { const item = await reader.read(); if (item.done) break; bytes += item.value.length; if (bytes > 2 * 1024 * 1024) { await reader.cancel(); fail('SOURCE_TOO_LARGE') } chunks.push(item.value) } }
    finally { reader.releaseLock() }
    return JSON.parse(sanitize(Buffer.concat(chunks).toString('utf8')))
  }
  private async github(raw: string, includeSkills = false, directions: string[] = []): Promise<any> {
    sanitize(raw)
    let url: URL; try { url = new URL(raw) } catch { fail('INVALID_SOURCE') }
    if (url.protocol !== 'https:' || url.hostname !== 'github.com' || url.username || url.password || url.port) fail('SOURCE_NOT_ALLOWED')
    if ([...url.searchParams.keys()].some(key => /token|password|secret|key|authorization/i.test(key))) fail('SENSITIVE_INPUT')
    url.hash = ''; url.search = ''
    const parts = url.pathname.split('/').filter(Boolean).map(decodeURIComponent)
    const [owner, repo, kind] = parts
    if (!owner || !repo || !/^[\w.-]+$/.test(owner) || !/^[\w.-]+$/.test(repo) || ['search', 'topics'].includes(owner)) fail('INVALID_SOURCE')
    const base = '/repos/' + owner + '/' + repo, identity = url.href
    let text = '', sourceType = 'repo', meta: any = {}, requestedRef: string | undefined, resolvedRevision: string | undefined
    const omissions: string[] = []
    if (kind === 'issues' || kind === 'pull') {
      const number = parts[3]; if (!number || !/^\d+$/.test(number)) fail('INVALID_SOURCE')
      const issue = await this.api(base + '/issues/' + number); sourceType = kind === 'pull' ? 'pr' : 'issue'; meta = { updatedAt: issue.updated_at ?? null }
      text = '# ' + issue.title + '\n' + (issue.body ?? '') + '\n'
      if (kind === 'pull') omissions.push('PR review comments and diff are not included; issue conversation only')
      if (issue.comments) {
        let complete = false
        for (let page = 1; page <= 10; page++) {
          const comments = await this.api(base + '/issues/' + number + '/comments?per_page=100&page=' + page)
          for (const c of comments) text += '\n<!-- comment:' + c.id + ' -->\n' + (c.body ?? '') + '\n'
          if (Buffer.byteLength(text) > 1500000) { omissions.push('conversation size limit'); break }
          if (comments.length < 100) { complete = true; break }
        }
        if (!complete) omissions.push('comment pagination limit')
      }
    } else if (kind === 'releases') {
      const tag = parts.slice(4).join('/'); const release = await this.api(base + (parts[3] === 'latest' ? '/releases/latest' : '/releases/tags/' + encodeURIComponent(tag)))
      text = '# ' + release.name + '\n' + (release.body ?? ''); sourceType = 'release'; requestedRef = release.tag_name; resolvedRevision = (await this.api(base + '/commits/' + encodeURIComponent(release.tag_name))).sha
    } else {
      const metadata = await this.api(base); meta = { license: metadata.license?.spdx_id ?? 'unknown', updatedAt: metadata.updated_at ?? null }
      let file: any
      if (kind === 'blob' || kind === 'tree') {
        const tail = parts.slice(3)
        for (let split = tail.length - (kind === 'blob' ? 1 : 0); split >= 1; split--) {
          const candidate = tail.slice(0, split).join('/')
          try { const commit = await this.api(base + '/commits/' + encodeURIComponent(candidate)); resolvedRevision = commit.sha; requestedRef = candidate; const path = tail.slice(split).join('/'); file = await this.api(base + (path ? '/contents/' + path.split('/').map(encodeURIComponent).join('/') : '/readme') + '?ref=' + resolvedRevision); break }
          catch (e) { if ((e as any).code !== 'SOURCE_FETCH_FAILED') throw e }
        }
        sourceType = kind === 'blob' ? 'file' : 'repo'
      } else if (!kind) {
        requestedRef = metadata.default_branch; resolvedRevision = (await this.api(base + '/commits/' + encodeURIComponent(requestedRef!))).sha
        file = await this.api(base + '/readme?ref=' + resolvedRevision)
      } else fail('INVALID_SOURCE')
      if (!file || file.encoding !== 'base64' || !file.content) fail('SOURCE_CONTENT_UNAVAILABLE')
      text = Buffer.from(file.content, 'base64').toString('utf8'); meta.path = file.path ?? null
      if (sourceType === 'repo') {
        omissions.push('repository snapshot does not include all repository files')
        if(includeSkills&&resolvedRevision){
          meta.skillFiles=[]
          try{
            const tree=await this.api(base+'/git/trees/'+resolvedRevision+'?recursive=1')
            const paths=(Array.isArray(tree.tree)?tree.tree:[]).filter((f:any)=>f.type==='blob'&&typeof f.path==='string'&&/(^|\/)SKILL\.md$/i.test(f.path)&&f.size<=150000).sort((a:any,b:any)=>skillRelevance(b.path,directions)-skillRelevance(a.path,directions)||a.path.localeCompare(b.path))
            if(tree.truncated)omissions.push('skill tree listing truncated by GitHub')
            meta.skillSelection={directions,strategy:'direction-ranked',matched:paths.length};if(paths.length>4)omissions.push('skill snapshot limited to 4 direction-ranked SKILL.md files')
            for(const item of paths.slice(0,4)){
              const skill=await this.api(base+'/contents/'+item.path.split('/').map(encodeURIComponent).join('/')+'?ref='+resolvedRevision)
              if(skill.encoding!=='base64'||typeof skill.content!=='string')continue
              const body=Buffer.from(skill.content,'base64').toString('utf8')
              if(Buffer.byteLength(text+body)>500000){omissions.push('skill source size limit');break}
              text+='\n\n# GitHub Skill: '+item.path+'\n\n'+body
              meta.skillFiles.push({path:item.path,sha:skill.sha??item.sha,url:'https://github.com/'+owner+'/'+repo+'/blob/'+resolvedRevision+'/'+item.path})
            }
          }catch{omissions.push('SKILL.md discovery unavailable; README content retained')}
        }else omissions.push('repository snapshot includes README only')
      }
    }
    return { text, identity, sourceType, meta, requestedRef, resolvedRevision, omissions }
  }
}

export function skillRelevance(path:string,directions:string[]){
 const focus=directions.join(' ').toLowerCase(),name=path.toLowerCase();let terms:string[]=[]
 if(/产品|需求|product/.test(focus))terms.push('create-prd','user-stories','requirements','acceptance','discovery','interview')
 if(/ui|界面|组件|视觉/.test(focus))terms.push('frontend','design-system','component','accessibility','interface')
 if(/短剧|剧本|drama|视频/.test(focus))terms.push('storyboard','screenplay','continuity','character','drama','video')
 if(/demo|原型|交互/.test(focus))terms.push('prototype','frontend','interaction','webapp')
 return (name==='skill.md'?100:0)+terms.filter(t=>name.includes(t)).length*10
}
