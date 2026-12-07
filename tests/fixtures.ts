export function draft(extra: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    schemaVersion: 1, id: 'ui-nav', domain: 'ui', level: 'L2', type: 'pattern', scope: 'global',
    title: '导航结构', intent: '为桌面B端控制台选择导航结构', body: '在入口较多时评估侧栏，并检查入口是否可达。\n保留顶栏适用条件。',
    confidence: 0.75, evidenceStrength: 'documented',
    evidence: [{ snapshotId: 'source-nav', locator: { kind: 'lines', value: '1-2' } }],
    constraints: { desktop: true, count: 7, missing: null, labels: ['导航', 'table'] },
    relations: { specializes: [{ id: 'ui-system', revision: 1 }] }, status: 'active',
    extension: { nested: [false, 0.25, null, { text: '中文' }] }, ...extra,
  }
}
