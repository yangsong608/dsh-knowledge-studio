import {DesignLibrary} from './design-library.ts'
import {outputEvidence} from './evidence-context.ts'
import {ownWorkspace} from './workspace-owner.ts'
import {StudioSettings} from './settings.ts'
import {ConfiguredAgent} from './configured-agent.ts'
import {ModelRouter} from './providers/model-router.ts'
import {VideoPipelineV2} from './media/video-pipeline.ts'
import {DesignSystemRegistry} from './design-systems.ts'
import {ComponentLibrary} from './component-library-v2.ts'
import {VisualEffectsRegistry} from './visual-effects.ts'
import {DesignParadigmsRegistry} from './design-paradigms.ts'
import {AssetManager} from './asset-manager.ts'
import {UnifiedAssetCatalog} from './unified-assets.ts'
import {DesignGuidelinesRegistry} from './design-guidelines.ts'
import {AssetClassifier} from './media/asset-classifier.ts'
import {StudioGeneratorV2} from './generation/studio-generator.ts'
import {VideoKnowledge} from './video-knowledge.ts'
import type {AgentRunner} from './agent.ts'
import {Drama} from './drama.ts'
import {componentAction} from './components.ts'
import {uiKnowledgeAction} from './ui-knowledge.ts'
import { randomUUID, createHash } from 'node:crypto'
import { mkdirSync, writeFileSync, readFileSync, watch, type FSWatcher } from 'node:fs'
import { join } from 'node:path'
import { KnowledgeService } from './knowledge.ts'
import { Workflow, toRef } from './workflow.ts'
import { Ingest } from './ingest.ts'
import { fail, StudioError } from '../shared/errors.ts'
import { contentHash } from '../shared/schema.ts'
import { within, safeId } from './paths.ts'
import { Preview } from './preview.ts'
import { Experience } from './experience.ts'
import { VisualWorkflow } from './visual.ts'
import { IsolatedReviewer } from './reviewer.ts'
import {ProductDesign} from './product.ts'
import {Discovery} from './discovery.ts'
import {requirementsCompatibility} from './requirement-binding.ts'
import {Requirements} from './requirements.ts'
import {Revisions} from './revisions.ts'
export class Application {
  readonly kb: KnowledgeService; readonly flow: Workflow; readonly ingest: Ingest
  readonly experience: Experience; readonly visual: VisualWorkflow
  readonly reviewer: IsolatedReviewer
  readonly product: ProductDesign
  readonly discovery: Discovery
  readonly requirements: Requirements
  readonly revisions: Revisions
  readonly drama: Drama
  readonly settings: StudioSettings
  readonly videoKnowledge: VideoKnowledge
  readonly designLibrary: DesignLibrary
  readonly designSystems: DesignSystemRegistry
  readonly componentLibrary: ComponentLibrary
  readonly visualEffects: VisualEffectsRegistry
  readonly designParadigms: DesignParadigmsRegistry
  readonly assetManager: AssetManager
  readonly assetsCatalog: UnifiedAssetCatalog
  readonly designGuidelines: DesignGuidelinesRegistry
  readonly assetClassifier: AssetClassifier
  readonly videoPipelineV2: VideoPipelineV2
  readonly generatorV2: StudioGeneratorV2
  readonly agent: AgentRunner
  readonly router: ModelRouter
  readonly runtimeWarnings: string[] = []
  private readonly watchers: FSWatcher[] = []
  private rebuildTimer?: ReturnType<typeof setTimeout>
  private closed = false
  private readonly previews = new Set<Preview>()
  private readonly releaseWorkspace: () => void
  constructor(root: string, options: any = {}) {
    this.releaseWorkspace=ownWorkspace(root,options)
    try {
    this.kb = new KnowledgeService(root, options)
    this.settings = new StudioSettings(this,options.settingsOptions)
    const agent = options.agent ?? new ConfiguredAgent(root,this.settings,options.agentOptions??{})
    this.agent=agent
    this.router = new ModelRouter({
      getProviders: () => this.settings.snapshot().providers,
      getDshLlm: options.getDshLlm,
      getDshDefaultModel: options.getDshDefaultModel,
      dispatchFallback: agent,
      fetcher: options.fetcher,
    })
    this.reviewer = new IsolatedReviewer(root,agent)
    this.flow = new Workflow(this.kb,{...options,semantic:options.semantic??(async(input:any)=>{
      const spec=input.specSnapshot??this.kb.assets.read('spec',input.specRef,input.projectId),artifact=input.artifactSnapshot??this.kb.assets.read('artifact',input.artifactRef,input.projectId)
      const actualImage=input.browserEvidence.items.flatMap((i:any)=>i.evidencePaths??[]).find((p:string)=>p.endsWith('1440x960.png'))
      const designImage=spec.designSourceRef?this.kb.layout.path(join('projects',input.projectId,spec.designSourceRef.path.replace(/design\.html$/,'default.png'))):undefined
      const files=this.flow.artifactFiles(artifact)
      const checkImages=()=>{
        if(spec.designSetRef){const set=this.flow.assets.read('variants',spec.designSetRef,input.projectId);this.visual.asset(set,spec.candidateId,'design.html',input.projectId);this.visual.asset(set,spec.candidateId,'default.png',input.projectId)}
        if(actualImage){const path=this.kb.layout.guard(actualImage),expected=input.browserEvidence.items.flatMap((i:any)=>i.evidenceFiles??[]).find((f:any)=>f.path===path)?.hash;if(!expected||createHash('sha256').update(readFileSync(path)).digest('hex')!==expected)fail('ARTIFACT_CHANGED')}
      }
      checkImages()
      const review=await this.reviewer.review({...input,spec,html:files[artifact.entryPath]?.content.toString(),actualImage,designImage},input.signal)
      checkImages();return review
    })});this.ingest = new Ingest(this.kb)
    this.experience = new Experience(this,agent); this.visual = new VisualWorkflow(this,agent)
    this.designLibrary = new DesignLibrary(this,options.designLibraryOptions)
    this.product = new ProductDesign(this,agent)
    this.discovery = new Discovery(this,agent,{fetcher:options.fetcher,fetchTimeoutMs:options.discoveryFetchTimeoutMs})
    this.requirements = new Requirements(this,agent)
    this.revisions = new Revisions(this,agent)
    this.drama = new Drama(this,agent,options.dramaOptions)
    this.videoKnowledge = new VideoKnowledge(this,agent,this.settings,options.videoKnowledgeOptions)
    this.designSystems = new DesignSystemRegistry(this)
    this.componentLibrary = new ComponentLibrary(this)
    this.visualEffects = new VisualEffectsRegistry(this)
    this.designParadigms = new DesignParadigmsRegistry(this)
    this.designGuidelines = new DesignGuidelinesRegistry(this)
    this.assetManager = new AssetManager(this)
    this.assetsCatalog = new UnifiedAssetCatalog(this)
    this.assetClassifier = new AssetClassifier(this)
    this.videoPipelineV2 = new VideoPipelineV2(this, options.mediaDownloader)
    this.generatorV2 = new StudioGeneratorV2(this)
    if(options.autoRebuild!==false)for(const [path,kind] of [[this.kb.layout.path('kb/cards'),'cards'],[this.kb.layout.path('kb/matrices'),'matrix'],[this.kb.layout.projectRoot,'projects']]) {
      mkdirSync(path!,{recursive:true,mode:0o700})
      try { const watcher=watch(path!,{recursive:true,persistent:false},(_event,file)=>{
        const name=String(file??'').replaceAll('\\','/')
        if(name.endsWith('.tmp')||name.includes('/history/')||name.includes('/.trash/'))return
        if(kind==='projects'&&!/^[^/]+\/(?:cards\/[^/]+\.md|project\.md|design\/[^/]+\/[^/]+\.json)$/.test(name))return
        if(this.rebuildTimer)clearTimeout(this.rebuildTimer)
        this.rebuildTimer=setTimeout(()=>{if(!this.closed)try{this.kb.index.rebuild(false)}catch{if(!this.runtimeWarnings.includes('index_pending'))this.runtimeWarnings.push('index_pending')}},100);this.rebuildTimer.unref()
      }); watcher.on('error',()=>{if(!this.runtimeWarnings.includes('watcher_unavailable'))this.runtimeWarnings.push('watcher_unavailable')});this.watchers.push(watcher) }catch{if(!this.runtimeWarnings.includes('watcher_unavailable'))this.runtimeWarnings.push('watcher_unavailable')}
    }
    } catch(error) { this.close(); throw error }
  }
  get selectedProject(): string | undefined {const row=this.kb.state.db.prepare("SELECT value FROM workspace_settings WHERE key='selected_project'").get();return row?safeId(row.value):undefined}
  activateProject(id?: string): void {if(id){this.flow.assets.current('project',safeId(id));this.kb.state.db.prepare("INSERT OR REPLACE INTO workspace_settings VALUES('selected_project',?)").run(id)}else this.kb.state.db.prepare("DELETE FROM workspace_settings WHERE key='selected_project'").run()}
  async read(ref: any, project?: string, context?: {taskId:string;requestId:string}): Promise<any> {
    if (!ref?.id) fail('INVALID_REF')
    let failure: unknown
    try { return this.kb.read(ref,project,context) }catch(e){failure=e;if(!['NOT_FOUND','REF_MISMATCH'].includes((e as any).code))throw e}
    const attempts: [string,string|undefined][] = [['matrix',project],...(project?[['matrix',undefined] as [string,undefined]]:[]),...['variants','selection','spec','artifact','verification','checklist','requirements','product','drama','video','revision','ui-design-plan','ui-reference'].map(kind=>[kind,project] as [string,string|undefined]),...(project===ref.id?[['project',undefined] as [string,undefined]]:[])]
    for(const [kind,owner] of attempts) {
      try { const asset=this.flow.assets.read(kind,ref,owner);this.kb.state.event('read',asset,project,{},context);return kind==='verification'&&asset.artifactRef?this.flow.report(ref,project!):asset }
      catch(e){if(!['NOT_FOUND','REF_MISMATCH'].includes((e as any).code))throw e;if((e as any).code==='REF_MISMATCH')failure=e}
    }
    throw failure
  }
  async call(name: string, args: any, project?: string, context?: {taskId:string;requestId:string}): Promise<any> {
    if (this.closed) fail('APPLICATION_CLOSED')
    if (!args || typeof args !== 'object' || Array.isArray(args)) fail('INVALID_ARGUMENTS')
    if (args.project !== undefined && args.project !== project || args.projectRef && args.projectRef.id !== project) fail('PROJECT_NOT_AUTHORIZED')
    if (project && ['kb_write','kb_review','kb_ingest','kb_compile'].includes(name) && this.flow.assets.current('project', project).status !== 'active') fail('PROJECT_READ_ONLY')
    if (name === 'kb_read') return args.ref?.kind==='source'?this.kb.sources.read(args.ref.id,project):this.read(args.ref, project,context)
    if (name === 'kb_query') {
      const projectContext = project ? this.flow.assets.current('project', project) : undefined
      return this.kb.query({ ...args, project, refs: projectContext?.refs ?? [], constraints: projectContext?.constraints },context)
    }
    if (name === 'kb_write') return this.kb.write({ ...args, project })
    if (name === 'kb_review') {
      if (!args.reason?.trim()) fail('REVIEW_REASON_REQUIRED')
      const card = this.kb.read(args.ref, project)
      const confidence = args.confidence ?? card.confidence
      const evidence = args.evidenceRefs ?? card.evidence
      if (confidence > Number(card.confidence) && !args.evidenceRefs?.length) fail('EVIDENCE_REQUIRED_FOR_CONFIDENCE')
      return this.kb.write({ cardDraft: { ...card, confidence, evidence, verifiedAt: new Date().toISOString(), review_due: args.review_due ?? card.review_due ?? new Date(Date.now() + 90 * 86400000).toISOString().slice(0, 10), reviewReason: args.reason }, expectedRevision: card.revision, expectedHash: card.contentHash, operationId: args.operationId ?? randomUUID(), project })
    }
    if (name === 'kb_ingest') {
      if(args.action==='extract')return this.studio('studio.ingest',args,project)
      if(args.action==='extraction_get')return this.studio('studio.task',{id:args.jobId},project)
      return this.ingest.run(args.action, args, project)
    }
    if (name === 'kb_project') {
      if ((args.id ?? args.project ?? args.ref?.id) !== project) fail('PROJECT_NOT_AUTHORIZED')
      return this.flow.project(args.action, args)
    }
    if (['kb_generate_variants', 'kb_select', 'kb_spec', 'kb_artifact_register', 'kb_verify'].includes(name) && !project) fail('PROJECT_CONTEXT_REQUIRED')
    if (name === 'kb_generate_variants') return this.flow.variants(args)
    if (name === 'kb_select') return this.flow.select(args)
    if (name === 'kb_spec') return this.flow.spec(args)
    if (name === 'kb_artifact_register') return this.flow.artifact(args)
    if (name === 'kb_verify') {
      if (args.action === 'get') return this.flow.report(args.runRef, project!)
      if (args.action === 'resolve') return this.flow.resolve({ ...args, project })
      if (args.action !== 'run') fail('INVALID_ACTION')
      return this.flow.verify({ ...args, project })
    }
    if (name === 'kb_compile') {
      const cards = await Promise.all((args.refs ?? []).map((ref: any) => this.read(ref, project)))
      if (!cards.length) fail('DEPENDENCIES_REQUIRED')
      for(const card of cards)this.kb.state.event('cited',card,project,{target:args.target},context)
      if (args.target === 'matrix') return this.flow.matrix({ ...args.draft, sourceRefs: cards.map(toRef) }, project)
      if (args.target !== 'checklist') fail('INVALID_ACTION')
      const criteria = cards.flatMap(card => card.criteria ?? card.constraints?.checks ?? [])
      if (!criteria.length || !criteria.some((c: any) => c.mandatory)) fail('INVALID_CHECK_PLAN')
      return this.flow.assets.save('checklist', { id: 'checklist-' + randomUUID(), sourceRefs: cards.map(toRef), criteria }, 0, args.operationId, project)
    }
    if (name === 'kb_export') {
      if (args.format !== 'markdown' || !args.refs?.length) fail('INVALID_EXPORT')
      const cards = await Promise.all(args.refs.map((ref: any) => this.read(ref, project)))
      const text = cards.map(card => '# ' + (card.title ?? card.id) + '\n\n' + (card.body ?? '```json\n' + JSON.stringify(card, null, 2) + '\n```') + '\n\nRef: ' + JSON.stringify(toRef(card))).join('\n\n---\n\n')
      const path = this.kb.layout.path(join(project ? 'projects/' + safeId(project) + '/docs' : 'kb/exports', 'export-' + randomUUID() + '.md'))
      mkdirSync(this.kb.layout.guard(join(path, '..')), { recursive: true, mode: 0o700 }); writeFileSync(path, text, { mode: 0o600 })
      return { path, contentHash: contentHash(text), refs: cards.map(toRef) }
    }
    fail('UNKNOWN_TOOL')
  }
  async preview(project: string, input: any): Promise<any> {
    safeId(project)
    if (this.previews.size >= 12) { const oldest = this.previews.values().next().value!; oldest.close(); this.previews.delete(oldest) }
    const preview = new Preview(); this.previews.add(preview)
    try {
      if (input.kind === 'variants') {
        const set = this.flow.assets.read('variants', input.ref, project), candidate = [...set.eligible, ...set.exploratory].find((c: any) => c.id === input.candidateId)
        if (!candidate) fail('NOT_FOUND')
        return { url: await preview.start({ 'index.html': { content: candidate.html, type: 'text/html; charset=utf-8' } }), eligibility: candidate.eligibility }
      }
      const artifact = this.flow.assets.read('artifact', input.ref, project)
      return { url: await preview.start(this.flow.artifactFiles(artifact), artifact.entryPath) }
    } catch (e) { preview.close(); this.previews.delete(preview); throw e }
  }
  verificationImage(ref:any,project:string,width:number):Buffer {
    safeId(project);safeId(ref?.id)
    const report=this.flow.assets.read('verification',ref,project)
    if(report.projectId!==project||!report.artifactRef||!report.specRef)fail('NOT_FOUND')
    const viewport=report.viewports?.find((v:any)=>v.width===width)
    if(!viewport||!Number.isSafeInteger(viewport.height))fail('NOT_FOUND')
    const path=this.kb.layout.path(join('projects',project,'verification',report.id,viewport.width+'x'+viewport.height+'.png'))
    const expected=report.items?.flatMap((item:any)=>item.evidenceFiles??[]).find((f:any)=>f.path===path)?.hash
    if(typeof expected!=='string')fail('EVIDENCE_UNAVAILABLE')
    const buffer=readFileSync(this.kb.layout.guard(path))
    if(createHash('sha256').update(buffer).digest('hex')!==expected)fail('ARTIFACT_CHANGED')
    return buffer
  }
  async studio(action:string,args:any,project?:string):Promise<any> {
    if(this.closed)fail('APPLICATION_CLOSED')
    if(action==='studio.settings.probe'){const config=this.settings.snapshot();const result=await this.agent.run('只输出严格JSON：{"status":"ready"}。不要调用工具。',{kind:'analysis'});let ok=false;try{ok=JSON.parse(result.text.trim().replace(/^```(?:json)?\s*\n/,'').replace(/\n```$/,'')).status==='ready'}catch{};return{ok,model:config.text.byKind.analysis??config.text.model,settingsRevision:config.revision,taskId:result.taskId}}
    if(action==='studio.settings.probeSlot'){return this.router.probeSlot(args.slot ?? 'text')}
    if(action==='studio.knowledge.hybridQuery'){return this.kb.index.hybridQuery({...args, project, provider: this.router.embeddingProvider()})}
    if(action==='studio.knowledge.reindexEmbeddings'){return this.kb.index.reindexEmbeddings(this.router.embeddingProvider())}
    if(action==='studio.video.analyzeV2'){return this.videoPipelineV2.analyze(args, project)}
    if(action.startsWith('studio.designSystems.')){return this.designSystems.call(action, args, project)}
    if(action==='studio.video.devices'){
      const devices = await this.videoPipelineV2.downloader.android.listDevices()
      return { devices }
    }
    if(action==='studio.projects.delete'){
      const id = String(args.id ?? '').trim()
      if (!id) fail('INVALID_ARGUMENTS', { message: '缺少要删除的项目 ID。' })
      const p = this.flow.assets.current('project', id)
      const userIntentRef = this.flow.intent(id, 'delete', { projectRef: toRef(p) })
      const deleted = this.flow.project('delete', { id, expectedRevision: p.revision, userIntentRef })
      if (this.selectedProject === id) this.activateProject(undefined)
      return { deleted: true, id, status: deleted.status }
    }
    if(action==='studio.projects.overview'){
      const projects = this.flow.assets.list('project').filter((p: any) => p.status !== 'deleted')
      const allArtifacts = this.generatorV2.listAll()
      const items = projects.map((p: any) => {
        const linked = allArtifacts.filter(a => a.projectId === p.id)
        const prds = linked.filter(a => a.kind === 'prd')
        const uiDesigns = linked.filter(a => a.kind === 'ui-design')
        const prototypes = linked.filter(a => a.kind === 'prototype')
        const pages = uiDesigns[0]?.pages ?? prds[0]?.pages ?? []
        const transitions = uiDesigns[0]?.transitions ?? prds[0]?.transitions ?? []
        const cardsCount = this.kb.store.list(p.id).cards.filter((c: any) => c.scope === 'project' && c.projectId === p.id).length
        return {
          id: p.id,
          positioning: p.positioning || p.id,
          audience: p.audience || '',
          platform: p.constraints?.platform === 'mobile' ? 'mobile' : 'web',
          status: p.status || 'active',
          updated: p.updated || '',
          prds,
          uiDesigns,
          prototypes,
          pages,
          transitions,
          cardsCount,
        }
      })
      const unassigned = allArtifacts.filter(a => !a.projectId)
      return { selectedProject: this.selectedProject ?? null, projects: items, unassigned }
    }
    if(action.startsWith('studio.assetsCatalog.'))return this.assetsCatalog.call(action,args,project)
    if(action.startsWith('studio.assetsAdmin.'))return this.assetManager.call(action,args)
    if(action.startsWith('studio.visualEffects.'))return this.visualEffects.call(action,args)
    if(action.startsWith('studio.paradigms.'))return this.designParadigms.call(action,args)
    if(action.startsWith('studio.componentsV2.'))return this.componentLibrary.call(action,args)
    if(action.startsWith('studio.guidelines.'))return this.designGuidelines.call(action,args)
    if(action.startsWith('studio.assets.'))return this.assetClassifier.call(action,args,project)
    if(action.startsWith('studio.v2.')){return this.generatorV2.call(action, args, project)}
    if(action.startsWith('studio.settings.'))return this.settings.call(action,args)
    if(action.startsWith('studio.revisions.'))return this.revisions.call(action,args,project)
    if(['studio.task','studio.cancel','studio.retry'].includes(action)&&String(args.id).startsWith('revisionjob-'))return this.revisions.call('studio.revisions.'+(action==='studio.task'?'get':action.slice(7)),args,project)
    if(action.startsWith('studio.video.'))return this.videoKnowledge.call(action,args,project)
    if(['studio.task','studio.cancel','studio.retry'].includes(action)&&String(args.id).startsWith('video-'))return this.videoKnowledge.call('studio.video.'+(action==='studio.task'?'get':action.slice(7)),args,project)
    if(action.startsWith('studio.drama.'))return this.drama.call(action,args,project)
    if(['studio.task','studio.cancel'].includes(action)&&String(args.id).startsWith('dramajob-'))return this.drama.call('studio.drama.'+action.slice(7),args,project)
    if(['studio.task','studio.cancel','studio.retry'].includes(action)&&String(args.id).startsWith('ui-reference-'))return this.designLibrary.call('studio.library.'+(action==='studio.task'?'reference':action.slice(7)),args,project)
    if(action.startsWith('studio.library.'))return this.designLibrary.call(action,args,project)
    if(action.startsWith('studio.components.'))return componentAction(this,action,args,project)
    if(action.startsWith('studio.uiKnowledge.'))return uiKnowledgeAction(this,action,args)
    if(action==='studio.requirements.brief'){
      if(!project)fail('PROJECT_CONTEXT_REQUIRED')
      return this.experience.briefFromRequirements(args.ref,project,args.outputKind,args.count??1)
    }
    if(action.startsWith('studio.requirements.')){
      if(!project){if(action==='studio.requirements.list')return{sessions:[],jobs:[]};fail('PROJECT_CONTEXT_REQUIRED')}
      return this.requirements.call(action,args,project)
    }
    if(['studio.task','studio.cancel','studio.retry'].includes(action)&&String(args.id).startsWith('reqjob-')){
      if(!project)fail('PROJECT_CONTEXT_REQUIRED')
      const job=this.requirements.listJobs(project).find(j=>j.id===args.id);if(!job)fail('NOT_FOUND')
      if(action==='studio.task')return job
      if(action==='studio.cancel')return this.requirements.call('studio.requirements.cancel',args,project)
      if(!['failed','cancelled','interrupted','stale'].includes(job.status))fail('INVALID_JOB_STAGE')
      const current=this.requirements.get(project,job.sessionId),base=this.kb.assets.read('requirements',job.sessionRef,project)
      const turn=base.turns.filter((t:any)=>t.role==='user').at(-1);if(!turn)fail('INVALID_JOB_STAGE')
      return this.requirements.call('studio.requirements.ask',{ref:toRef(current),message:turn.text,...(turn.replyTo?{replyTo:turn.replyTo}:{}),...(turn.correctsTurnId?{correctsTurnId:turn.correctsTurnId}:{})},project)
    }
    if(action==='studio.product.list'&&!project)return this.product.list()
    if(action.startsWith('studio.product.'))return this.product.call(action,args,project)
    if(['studio.cancel','studio.retry','studio.task'].includes(action)&&String(args.id).startsWith('productjob-'))return this.product.call('studio.product.'+action.slice(7),args,project)
    if(action.startsWith('studio.discovery.')){
      const global=this.discovery.list()
      if(action==='studio.discovery.list'){
        const local=project?this.discovery.list(project):global
        return{jobs:[...new Map([...global.jobs,...local.jobs].map((j:any)=>[j.id,j])).values()],repositories:local.repositories}
      }
      const context=['studio.discovery.get','studio.discovery.cancel','studio.discovery.retry'].includes(action)&&global.jobs.some((j:any)=>j.id===args.id)?undefined:project
      return this.discovery.call(action,args,context)
    }
    if(['studio.cancel','studio.retry','studio.task'].includes(action)&&String(args.id).startsWith('discovery-'))return this.studio('studio.discovery.'+(action==='studio.task'?'get':action.slice(7)),args,project)
    if(action==='studio.probe')return this.reviewer.probe()
    if(['studio.design','studio.select','studio.implement','studio.verify','studio.design.recheck'].includes(action)||['studio.cancel','studio.retry','studio.task'].includes(action)&&String(args.id).startsWith('visual-'))return this.visual.call(action,args,project)
    let extractionProject=project
    if(project&&['studio.task','studio.cancel','studio.retry','studio.drafts'].includes(action)){
      const id=action==='studio.drafts'?args.taskId:args.id
      const row=this.kb.state.db.prepare('SELECT project_id,detail_json FROM studio_tasks WHERE id=?').get(id??'')
      if(row&&row.project_id===null&&JSON.parse(String(row.detail_json)).scope==='global')extractionProject=undefined
    }
    if(project&&['studio.draft.save','studio.confirm','studio.reject'].includes(action)&&args.ref?.id){
      try{this.kb.assets.current('draft',args.ref.id,project)}catch(e){
        if((e as any).code!=='NOT_FOUND')throw e
        try{const draft=this.kb.assets.current('draft',args.ref.id);if(draft.scope==='global'&&!draft.projectId)extractionProject=undefined}catch{}
      }
    }
    const result=await this.experience.call(action,args,extractionProject)
    if(action==='studio.state')result.tasks=[...result.tasks,...this.designLibrary.tasks(project),...this.videoKnowledge.list(project).jobs,...this.drama.list(project).jobs,...this.visual.tasks(project),...this.product.list(project).jobs,...this.requirements.listJobs(project),...this.revisions.listJobs(project),...(await this.studio('studio.discovery.list',{},project)).jobs].sort((a:any,b:any)=>String(b.created??b.createdAt).localeCompare(String(a.created??a.createdAt)))
    if(action==='studio.state'&&project)for(const key of ['latestSet','latestSpec'])if(result[key])result[key]={...result[key],compatibility:requirementsCompatibility(this,result[key].requirementsRef,project)}
    if(action==='studio.state'&&project&&result.latestSet)result.latestSet={...result.latestSet,evidence:outputEvidence(this,'variants',result.latestSet,project,result.latestSet.compatibility?.applicable===true)}
    if(action==='studio.capabilities')Object.assign(result,this.reviewer.status())
    return result
  }
  close() {
    if(this.closed)return
    this.closed=true
    try {
      this.designLibrary?.stop();this.videoKnowledge?.stop();this.drama?.stop();this.revisions?.stop();this.requirements?.stop();this.discovery?.stop();this.product?.stop();this.experience?.stop();this.visual?.stop();this.reviewer?.stop()
      if(this.rebuildTimer)clearTimeout(this.rebuildTimer)
      for(const watcher of this.watchers)watcher.close()
      this.ingest?.stop();for(const preview of this.previews)preview.close()
      this.flow?.close();this.kb?.close()
    } finally {this.releaseWorkspace()}
  }
}

export function envelope(action: (requestId: string) => Promise<any>): Promise<any> {
  const requestId = randomUUID()
  return action(requestId).then(data => {
    const ledger: any[] = data?.hits ? [
      ...data.hits.map((hit: any) => ({ kind: 'returned', ref: hit.ref, ...(typeof hit.confidence === 'number' ? { confidence: hit.confidence, lowConfidence: hit.confidence < 0.6 } : {}), ...(hit.stale ? { stale: true } : {}) })),
      ...(data.filtered ?? []).map((item: any) => ({ kind: 'not_used', id: item.id, reason: item.reason })),
      ...(!data.hits.length ? [data.matchedCount > 0 ? { kind: 'not_returned', reason: data.truncationReason } : { kind: 'no_match', reason: 'no_visible_eligible_match' }] : []),
    ] : data?.id && data?.revision ? [{ kind: 'result', ref: toRef(data) }] : []
    return { requestId, ok: true, data, ledger, warnings: data?.warnings ?? [] }
  }).catch(e => {
    const code = e instanceof StudioError ? e.code : 'OPERATION_FAILED'
    const details = e instanceof StudioError && e.details ? e.details : (e instanceof Error && e.message && e.message !== code ? { message: e.message } : undefined)
    return { requestId, ok: false, error: { code, message: code, ...(details ? { details } : {}), retryable: ['OBJECT_BUSY', 'JOB_BUSY', 'RECOVERY_REQUIRED'].includes(code) }, ledger: [], warnings: [] }
  })
}
