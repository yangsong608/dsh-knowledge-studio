import type { Application } from './application.ts'
import { envelope } from './application.ts'

export interface ToolDefinition {
  name: string; description: string; parameters: Record<string, unknown>;
  output: { schema: Record<string, unknown>; render(args: unknown, value: unknown): { type: 'text'; text: string }[] };
  execute(args: unknown, exec?: { signal?: AbortSignal; agent?: any }): Promise<unknown>;
}
const object = { type: 'object' }, string = { type: 'string' }, array = { type: 'array', items: object }
const definitions: [string, string, string[], Record<string, any>][] = [
  ['kb_read', '读取已知Ref的固定版本全文、证据与依赖。来源正文使用 ref={kind:"source",id:snapshotId}，仍校验项目权限和快照哈希。', ['ref'], { ref: object }],
  ['kb_query', '按任务意图检索可见知识；同一任务默认两次query，额外查询说明原因。默认最多三张摘要，附词、字段、状态权重与预算截断原因。依赖用kb_read读取。', ['intent'], { intent: string, reason: string, assetKind: { type: 'string', enum: ['card','matrix'] }, domain: string, level: string, statusMode: string, k: { type: 'integer', minimum: 1, maximum: 3 }, budget: { type: 'integer', minimum: 1 } }],
  ['kb_write', '写知识卡：先检查来源锚点、近邻、作用域与CAS。无证据不得入库；重复不允许force绕过。', ['cardDraft', 'expectedRevision', 'operationId'], { cardDraft: object, expectedRevision: { type: 'integer', minimum: 0 }, expectedHash: string, operationId: string }],
  ['kb_review', '明确复核理由并保存新版本；提高confidence必须补证据，使用频率不会自动上调置信度。', ['ref', 'reason', 'operationId'], { ref: object, reason: string, evidenceRefs: array, confidence: { type: 'number', minimum: 0, maximum: 1 }, review_due: string, operationId: string }],
  ['kb_ingest', 'extract自动解析公开网页/GitHub/Markdown/文本并经DSH模型提炼可审核草稿；extraction_get查看该任务。submit/get/resume保留旧快照接口。草稿由管理界面表单确认入库。', ['action'], { action: string, input: object, domain: string, scope: string, jobId: string, resolution: object, distillerVersion: string, operationId: string }],
  ['kb_project', '管理当前授权项目。归档/删除需要管理界面真实用户意图，不能由模型伪造确认。', ['action', 'id'], { action: string, id: string, patch: object, expectedRevision: { type: 'integer' }, operationId: string, userIntentRef: object, positioning: string, audience: string, constraints: object, tokens: object, hypotheses: array }],
  ['kb_generate_variants', '在项目硬规则与浏览器门槛之后，按差异轴tuple去重，返回最多三套合格候选。不够不补数，探索稿不能选定。', ['projectRef', 'matrixRefs', 'diversityAxes'], { projectRef: object, matrixRefs: array, diversityAxes: { type: 'array', items: string }, maxVariants: { type: 'integer', minimum: 1, maximum: 3 } }],
  ['kb_select', '选定当前合格候选，绑定界面产生的userIntentRef和选择理由；不能自称用户已确认。', ['projectRef', 'variantSetRef', 'variantId', 'why', 'userIntentRef'], { projectRef: object, variantSetRef: object, variantId: string, why: string, userIntentRef: object }],
  ['kb_spec', '根据显式选定生成六节规范及实际token、视口、状态和版本依赖。硬约束未知时阻塞。', ['projectRef', 'selectionRef'], { projectRef: object, selectionRef: object, tokensRef: object }],
  ['kb_artifact_register', '把Agent按spec生成的HTML与全部资源登记为固定hash工件；资源变更须新版本并重验。', ['projectRef', 'specRef', 'entryPath', 'resourcePaths'], { projectRef: object, specRef: object, entryPath: string, resourcePaths: { type: 'array', items: string }, id: string, expectedRevision: { type: 'integer' }, operationId: string }],
  ['kb_verify', 'run执行真实浏览器检查并请求隔离语义评审，缺能力为unknown；get读取报告，resolve追加人工证据保留原机器结果。', ['action'], { action: string, artifactRef: object, specRef: object, criterionRefs: array, runRef: object, manualResolution: object, operationId: string }],
  ['kb_compile', '从固定版本依赖编译checklist或matrix。mandatory判据不能受检索Top-3预算截断。', ['target', 'refs'], { target: string, refs: array, draft: object, operationId: string }],
  ['kb_export', '导出固定版本为本地可审阅Markdown；不执行外部发布。', ['refs', 'format'], { refs: array, format: string }],
]
export function createTools(app: Application, projectFor: (exec?: any) => string | undefined): ToolDefinition[] {
  return definitions.map(([name, description, required, properties]) => ({
    name, description, parameters: { type: 'object', additionalProperties: false, required, properties: { ...properties, project: string } },
    output: { schema: { type: 'object', required: ['requestId', 'ok', 'ledger', 'warnings'], properties: { requestId: string, ok: { type: 'boolean' }, data: {}, error: object, ledger: array, warnings: { type: 'array', items: string } } }, render: (_args, value) => [{ type: 'text' as const, text: JSON.stringify(value) }] },
    async execute(args, exec) { return envelope(async requestId => { exec?.signal?.throwIfAborted(); const result = await app.call(name, args, projectFor(exec), {taskId: exec?.agent?.session?.header?.id ?? requestId,requestId}); return result }).then(result=>{if(result.ok && name==='kb_read')result.ledger=result.ledger.map((entry: any)=>({...entry,kind:'read'}));return result}) },
  }))
}
