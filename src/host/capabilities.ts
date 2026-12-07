export interface Capabilities {
  stage: string; tools: { read: boolean; write: boolean }; management: { ok: boolean; path: string };
  preview: { ok: boolean; reason: string }; semantic: { ok: false; reason: string; declaredIsolatedProvider: boolean };
}
export function capabilities(subagents?: unknown): Capabilities {
  let declaredIsolatedProvider = false
  try {
    const service = subagents as { list?(): string[]; getProvider?(name: string): { inheritsParentContext?: boolean } | undefined } | undefined
    declaredIsolatedProvider = service?.list?.().some(name => service.getProvider?.(name)?.inheritsParentContext === false) ?? false
  } catch { /* Discovery alone never grants verification capability. */ }
  return {
    stage: 'v1-local', tools: { read: true, write: true }, management: { ok: true, path: '/kb-app' },
    preview: { ok: true, reason: 'separate_loopback_origin_csp_sandbox' },
    semantic: { ok: false, reason: declaredIsolatedProvider ? 'context_isolation_probe_not_run' : 'isolated_reviewer_not_available', declaredIsolatedProvider },
  }
}
