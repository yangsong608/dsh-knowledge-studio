(() => {
  // Real DSH host theme bridge: mirrors window.parent's --dsw-alias-* tokens into this iframe
  (() => {
    if (window.parent === window) return
    let host
    try { host = window.parent.document; if (!host.documentElement) return } catch { return }
    const root = document.documentElement
    const map = {
      '--ws-canvas': '--dsw-alias-bg-base',
      '--ws-nav': '--dsw-specific-sidebar-fill',
      '--ws-surface': '--dsw-alias-bg-layer-1',
      '--ws-subtle': '--dsw-alias-bg-layer-2',
      '--ws-ink': '--dsw-alias-label-primary',
      '--ws-muted': '--dsw-alias-label-secondary',
      '--ws-line': '--dsw-alias-border-l1',
      '--ws-line-strong': '--dsw-alias-border-l2',
      '--ws-accent': '--dsw-alias-brand-primary',
      '--ws-danger': '--dsw-alias-state-error-primary',
    }
    let pending = 0
    function sync() {
      pending = 0
      try {
        const win = window.parent
        const base = win.getComputedStyle(host.documentElement)
        const body = win.getComputedStyle(host.body || host.documentElement)
        if (!base.getPropertyValue('--dsw-alias-bg-base').trim() && !body.getPropertyValue('--dsw-alias-bg-base').trim()) return
        root.dataset.hostTheme = 'true'
        for (const [local, key] of Object.entries(map)) {
          const val = body.getPropertyValue(key).trim() || base.getPropertyValue(key).trim()
          if (val) root.style.setProperty(local, val)
          else root.style.removeProperty(local)
        }
        const accent = body.getPropertyValue('--dsw-alias-brand-primary').trim() || base.getPropertyValue('--dsw-alias-brand-primary').trim()
        if (accent) {
          const probe = document.createElement('span')
          probe.style.color = accent
          root.appendChild(probe)
          const rgb = getComputedStyle(probe).color.match(/[\d.]+/g)?.map(Number)
          probe.remove()
          if (rgb && rgb.length >= 3) {
            const lum = rgb.slice(0, 3).reduce((s, c, i) => s + [0.2126, 0.7152, 0.0722][i] * (c / 255 <= 0.04045 ? c / 255 / 12.92 : Math.pow((c / 255 + 0.055) / 1.055, 2.4)), 0)
            root.style.setProperty('--host-on-accent', lum > 0.179 ? '#0b1116' : '#ffffff')
          }
        }
        root.style.colorScheme = base.colorScheme === 'normal' ? body.colorScheme : base.colorScheme
        if (body.fontFamily) root.style.setProperty('--host-font', body.fontFamily)
        if (body.fontSize) root.style.setProperty('--host-font-size', body.fontSize)
      } catch {}
    }
    const schedule = () => { if (!pending) pending = requestAnimationFrame(sync) }
    const observer = new MutationObserver(schedule)
    const media = window.parent.matchMedia('(prefers-color-scheme: dark)')
    function connect() {
      observer.observe(host.documentElement, { attributes: true })
      if (host.body) observer.observe(host.body, { attributes: true })
      if (host.head) observer.observe(host.head, { subtree: true, childList: true, characterData: true, attributes: true })
      media.addEventListener('change', schedule)
      schedule()
    }
    window.addEventListener('pageshow', connect)
    connect()
    window.addEventListener('pagehide', () => {
      observer.disconnect(); media.removeEventListener('change', schedule)
      if (pending) cancelAnimationFrame(pending); pending = 0
    })
  })()

  const session = document.querySelector('meta[name="studio-session"]')?.content || ''
  const $ = (id) => document.getElementById(id)

  const state = {
    view: 'role-pm',
    platform: 'web', // 'web' | 'mobile'
    project: '',
    projectsOverview: [],
    selectedProjectDetailId: '',
    designSystems: [],
    swaps: [],
    pinnedCards: [],

    // PM (multi-select + multi-round)
    clarifyRound: 0,
    clarifyQuestions: [],
    clarifyAnswers: {}, // qId -> string[]
    clarifyCustom: {}, // qId -> string
    prds: [],
    activePrd: null,
    pmAuditCollapsed: false,
    pmAuditPollTimer: null,

    // UI (PC 6 / APP 6 + multi-page + section picker + creative components)
    uiSourcePrd: null,
    uiDesigns: [],
    activeUi: null,
    activeUiVariantId: null,
    activeUiPageId: null,
    selectedUiStyles: ['shadcn-ui', 'ant-design-5'],
    selectedPrepickComponents: [],
    uiViewport: 'desktop',
    uiPickMode: false,
    uiPickedSection: null, // { sectionId, sectionName, componentType }

    // v2.3 / v2.4 / v2.5 Unified Multi-dimensional Assets Catalog & Role-Scoped Skills
    compTypes: [],
    compVariants: [],
    paradigms: [],
    selectedParadigmByRole: { pm: 'pm-rigorous-prd', ui: '', fe: 'fe-interactive-craft' },
    assetKindFilter: 'all',
    assetCategoryFilter: 'all',
    assetTagFilter: '',
    assetQuery: '',
    compPreviewTheme: 'light',
    guidelines: [],
    pendingDrafts: null,
    pendingDraftSourceKind: 'text',

    // FE (multi-page DEMO + section picker + dual export)
    feSourceUi: null,
    feSourcePrd: null,
    protos: [],
    activeProto: null,
    feTab: 'preview',
    feViewport: 'desktop',
    fePickMode: false,
    fePickedSection: null,
    feReactCache: {},

    settings: null,
  }

  function toast(msg, isError = false) {
    const el = $('status-banner')
    el.textContent = msg
    el.className = isError ? 'toast error' : 'toast'
    el.hidden = false
    clearTimeout(toast._t)
    toast._t = setTimeout(() => { el.hidden = true }, isError ? 6500 : 4000)
  }

  async function api(action, args = {}) {
    const res = await fetch('/kb-app/api', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-studio-session': session },
      body: JSON.stringify({ action, args, project: state.project || undefined }),
    })
    const payload = await res.json().catch(() => ({ ok: false, error: { message: '服务响应异常' } }))
    if (!payload.ok) throw new Error(payload.error?.details?.message || payload.error?.message || payload.error?.code || '操作未成功')
    return payload.data
  }

  function el(tag, text, parent, cls) {
    const n = document.createElement(tag)
    if (text !== undefined && text !== null) n.textContent = String(text)
    if (cls) n.className = cls
    if (parent) parent.appendChild(n)
    return n
  }

  // Live elapsed timer helper for long AI generations
  function startTimer(btn, baseLabel) {
    const oldText = btn.textContent
    const t0 = Date.now()
    btn.disabled = true
    const tick = () => {
      const sec = Math.floor((Date.now() - t0) / 1000)
      const mm = String(Math.floor(sec / 60)).padStart(2, '0')
      const ss = String(sec % 60).padStart(2, '0')
      btn.textContent = `⏳ ${baseLabel} (${mm}:${ss})`
    }
    tick()
    const timer = setInterval(tick, 1000)
    return () => { clearInterval(timer); btn.textContent = oldText; btn.disabled = false }
  }

  // v2.5 Unified Background Job Watcher (non-blocking submit + live progress + auto-complete + persistent retry card)
  const activeJobPollers = new Map()
  function watchBackgroundJob({ panelId, jobId, btn, baseLabel, onDone, onRetry }) {
    if (activeJobPollers.has(panelId)) {
      activeJobPollers.get(panelId)()
      activeJobPollers.delete(panelId)
    }
    const panel = $(panelId)
    const stopBtn = btn ? startTimer(btn, baseLabel || '后台生成中') : () => {}
    let active = true

    const renderJob = (job) => {
      if (!panel || !job) return
      panel.hidden = false
      panel.classList.toggle('error', job.status === 'failed')
      panel.replaceChildren()
      const head = el('div', '', panel, 'job-head')
      const sec = Math.max(0, Math.floor((Date.now() - (job.startedAt || Date.now())) / 1000))
      const mm = String(Math.floor(sec / 60)).padStart(2, '0')
      const ss = String(sec % 60).padStart(2, '0')
      el('strong', `${job.status === 'failed' ? '❌' : (job.status === 'done' ? '✅' : '⚡')} 后台执行：${job.title}`, head)
      el('span', `${job.percent || 0}% · ${mm}:${ss}`, head, 'muted')
      const track = el('div', '', panel, 'job-bar-track')
      const fill = el('div', '', track, 'job-bar-fill')
      fill.style.width = `${Math.max(6, job.percent || 0)}%`
      const list = el('div', '', panel, 'job-items-list')
      const iconMap = { queued: '🕒', assembling: '🧩', generating: '⚡', screenshotting: '📸', done: '✅', failed: '❌' }
      for (const it of job.items || []) {
        const row = el('div', '', list, 'job-item-row ' + (it.status || ''))
        el('span', `${iconMap[it.status] || '⏳'} ${it.label}`, row)
        el('span', it.error ? `${it.stageText}：${it.error}` : it.stageText, row, 'muted')
      }
      if (job.status === 'failed') {
        if (onRetry) {
          const rb = el('button', '🔄 立即重试', head, 'btn sm primary')
          rb.type = 'button'
          rb.onclick = () => { panel.hidden = true; onRetry() }
        }
        if (job.summary) el('div', job.summary, panel)
      } else if (job.summary) {
        el('div', job.summary, panel, 'muted')
      }
    }

    if (panel) {
      panel.hidden = false
      panel.classList.remove('error')
      panel.replaceChildren()
      el('div', '⚡ 已转入后台执行（可自由切换页面或浏览其他项目）…', panel, 'muted')
    }

    const cleanup = () => {
      active = false
      clearInterval(iv)
      stopBtn()
      if (activeJobPollers.get(panelId) === cleanup) activeJobPollers.delete(panelId)
    }

    const poll = async () => {
      if (!active) return
      try {
        const res = await api('studio.v2.jobStatus', { jobId })
        const job = res?.job
        if (!active || !job) return
        renderJob(job)
        if (job.status === 'done' || job.status === 'partial') {
          cleanup()
          if (panel) panel.hidden = true
          const rec = job.result?.record || (job.artifactId ? await api('studio.v2.get', { id: job.artifactId }).catch(() => null) : null)
          if (onDone) await onDone(rec, job)
        } else if (job.status === 'failed') {
          cleanup()
          toast(job.summary || '后台生成失败，可点击重试', true)
        }
      } catch {}
    }

    const iv = setInterval(poll, 800)
    activeJobPollers.set(panelId, cleanup)
    setTimeout(poll, 220)
    return cleanup
  }

  function appendInline(text, parent) {
    const parts = String(text || '').split(/(\*\*[^*]+\*\*|`[^`]+`)/g)
    for (const part of parts) {
      if (part.startsWith('**') && part.endsWith('**')) el('strong', part.slice(2, -2), parent)
      else if (part.startsWith('`') && part.endsWith('`')) el('code', part.slice(1, -1), parent)
      else if (part) parent.appendChild(document.createTextNode(part))
    }
  }

  function renderMarkdown(md, container) {
    container.replaceChildren()
    const doc = el('div', '', container, 'doc-render')
    const lines = String(md || '').replace(/\r/g, '').split('\n')
    let inCode = false, codeLang = '', codeBuf = [], ul = null, tableRows = []
    const flushUl = () => { ul = null }
    const flushTable = () => {
      if (!tableRows.length) return
      const table = el('table', '', doc, 'md-table')
      const cleanCells = (r) => r.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(c => c.trim())
      const rows = tableRows.filter(r => !/^\|?[\s:-]+(?:\|[\s:-]+)+\|?$/.test(r.trim()))
      rows.forEach((r, idx) => {
        const sec = idx === 0 ? el('thead', '', table) : (table.querySelector('tbody') || el('tbody', '', table))
        const tr = el('tr', '', sec)
        for (const cell of cleanCells(r)) {
          const td = el(idx === 0 ? 'th' : 'td', '', tr)
          appendInline(cell, td)
        }
      })
      tableRows = []
    }
    const flushCode = () => {
      const code = codeBuf.join('\n')
      if (codeLang.toLowerCase() === 'mermaid' && typeof window.renderFlowchartSvg === 'function') {
        const svg = window.renderFlowchartSvg(code)
        if (svg) {
          const box = el('div', '', doc, 'flowchart-box')
          box.appendChild(svg)
          codeBuf = []; codeLang = ''; return
        }
      }
      el('pre', code, doc)
      codeBuf = []; codeLang = ''
    }
    for (const line of lines) {
      if (line.trim().startsWith('```')) {
        flushUl(); flushTable()
        if (inCode) { flushCode(); inCode = false }
        else { inCode = true; codeLang = line.trim().slice(3).trim() }
        continue
      }
      if (inCode) { codeBuf.push(line); continue }
      if (/^\s*\|.+\|\s*$/.test(line)) { flushUl(); tableRows.push(line); continue }
      flushTable()
      if (!line.trim()) { flushUl(); continue }
      if (/^---+$/.test(line.trim())) { flushUl(); el('hr', '', doc, 'md-hr'); continue }
      if (line.startsWith('### ')) { flushUl(); el('h3', line.slice(4), doc); continue }
      if (line.startsWith('## ')) { flushUl(); el('h2', line.slice(3), doc); continue }
      if (line.startsWith('# ')) { flushUl(); el('h1', line.slice(2), doc); continue }
      if (/^[-*]\s+/.test(line.trim())) {
        if (!ul) ul = el('ul', '', doc)
        const li = el('li', '', ul)
        appendInline(line.trim().replace(/^[-*]\s+/, ''), li)
        continue
      }
      flushUl()
      const p = el('p', '', doc)
      appendInline(line, p)
    }
    flushTable()
    if (inCode && codeBuf.length) flushCode()
  }

  function renderSitemapDiagram(pages, transitions, container) {
    container.replaceChildren()
    if (!pages?.length || typeof window.renderFlowchartSvg !== 'function') return
    const lines = ['flowchart LR']
    for (const p of pages) lines.push(`  ${p.id.replace(/[^a-z0-9_]/gi, '_')}[${p.name}]`)
    for (const t of transitions || []) {
      const a = t.from.replace(/[^a-z0-9_]/gi, '_'), b = t.to.replace(/[^a-z0-9_]/gi, '_')
      lines.push(`  ${a} -->|${t.trigger || '跳转'}| ${b}`)
    }
    const svg = window.renderFlowchartSvg(lines.join('\n'))
    if (svg) container.appendChild(svg)
  }

  function downloadText(content, filename, type) {
    const blob = new Blob([content], { type })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url; a.download = filename; a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  // Platform switcher (synced across PM & UI)
  function setPlatform(p) {
    state.platform = p === 'mobile' ? 'mobile' : 'web'
    state.uiViewport = state.platform === 'mobile' ? 'mobile' : 'desktop'
    state.feViewport = state.platform === 'mobile' ? 'mobile' : 'desktop'
    document.querySelectorAll('[data-platform]').forEach(b => b.classList.toggle('active', b.dataset.platform === state.platform))
    document.querySelectorAll('[data-ui-vp]').forEach(b => b.classList.toggle('active', b.dataset.uiVp === state.uiViewport))
    document.querySelectorAll('[data-fe-vp]').forEach(b => b.classList.toggle('active', b.dataset.feVp === state.feViewport))
    const list = state.designSystems.filter(s => s.platform === state.platform)
    if (list.length >= 2) state.selectedUiStyles = [list[0].id, list[1].id]
    else if (list.length === 1) state.selectedUiStyles = [list[0].id]
    renderUiStyleCards()
  }
  document.querySelectorAll('[data-platform]').forEach(b => b.addEventListener('click', () => setPlatform(b.dataset.platform)))

  function updateBadges() {
    const p = state.prds.length > 0, u = state.uiDesigns.length > 0, f = state.protos.length > 0
    $('badge-pm').textContent = p ? '✓' : '1'; $('badge-pm').classList.toggle('done', p)
    $('badge-ui').textContent = u ? '✓' : '2'; $('badge-ui').classList.toggle('done', u)
    $('badge-fe').textContent = f ? '✓' : '3'; $('badge-fe').classList.toggle('done', f)
  }

  function switchView(view) {
    state.view = view
    document.querySelectorAll('.pipe-step, .util-btn').forEach(b => b.classList.toggle('active', b.dataset.view === view))
    document.querySelectorAll('.view-page').forEach(p => { p.hidden = p.dataset.panel !== view })
    if (view === 'role-ui') { renderUiStyleCards(); syncUiLinkedBanner() }
    if (view === 'role-fe') syncFeLinkedBanner()
    if (view === 'projects') loadProjectsOverview()
    if (view === 'library') { loadUnifiedAssets(); loadKnowledge($('kb-search-input').value) }
    if (view === 'settings') loadSettings()
  }
  document.querySelectorAll('[data-view]').forEach(b => b.addEventListener('click', () => switchView(b.dataset.view)))
  document.querySelectorAll('[data-jump]').forEach(b => b.addEventListener('click', () => switchView(b.dataset.jump)))
  $('brand-home').onclick = () => switchView('role-pm')
  $('lib-back-pm').onclick = () => switchView('role-pm')

  // Listen for section clicks from sandboxed preview iframe
  window.addEventListener('message', (e) => {
    if (e.data?.type !== 'ks-section-picked') return
    const info = { sectionId: e.data.sectionId, sectionName: e.data.sectionName || e.data.sectionId, componentType: e.data.componentType || '' }
    if (state.view === 'role-ui') {
      state.uiPickedSection = info
      $('ui-section-bar').hidden = false
      $('ui-section-label').textContent = `🎯 已选中区域：${info.sectionName}`
      $('ui-revise-input').placeholder = `只修改「${info.sectionName}」区域（页面其余部分保持不变）…`
      renderLiveComponentPicker()
      $('ui-revise-input').focus()
    } else if (state.view === 'role-fe') {
      state.fePickedSection = info
      $('fe-section-bar').hidden = false
      $('fe-section-label').textContent = `🎯 已选中区域：${info.sectionName}`
      $('fe-revise-input').placeholder = `只修改「${info.sectionName}」区域（保留其余页面不变）…`
      $('fe-revise-input').focus()
    }
  })

  function sendPickModeToFrame(stageId, enabled) {
    const iframe = $(stageId)?.querySelector('iframe')
    if (iframe?.contentWindow) iframe.contentWindow.postMessage({ type: 'ks-select-mode', enabled }, '*')
  }

  async function refreshArtifacts() {
    try {
      const res = await api('studio.v2.list')
      const all = res.items || []
      state.prds = all.filter(i => i.kind === 'prd')
      state.uiDesigns = all.filter(i => i.kind === 'ui-design')
      state.protos = all.filter(i => i.kind === 'prototype')
      updateBadges()
      renderHistoryStrips()
    } catch {}
  }

  function renderHistoryStrips() {
    const fill = (barId, listId, items, onPick) => {
      $(barId).hidden = items.length === 0
      const box = $(listId); box.replaceChildren()
      for (const item of items.slice(0, 5)) {
        const chip = el('button', `${item.platform === 'mobile' ? '📱' : '💻'} ${item.title} (v${item.currentRevision})`, box, 'chip')
        chip.type = 'button'
        chip.onclick = () => onPick(item)
      }
    }
    fill('pm-history-bar', 'pm-history-list', state.prds, (item) => { state.activePrd = item; showPmResult() })
    fill('ui-history-bar', 'ui-history-list', state.uiDesigns, (item) => {
      state.activeUi = item
      state.activeUiVariantId = item.finalizedVariantId || item.revisions.at(-1)?.variants?.[0]?.id
      state.activeUiPageId = null
      showUiResult()
    })
    fill('fe-history-bar', 'fe-history-list', state.protos, (item) => { state.activeProto = item; showFeResult() })
  }

  // ==================== 1. 产品经理（多选 + 多轮追问 + SVG 流程图 + 页面清单） ====================
  function renderPinnedChips() {
    const box = $('pm-pinned-list'); box.replaceChildren()
    for (const c of state.pinnedCards) {
      const chip = el('span', c.title, box, 'chip')
      const x = el('button', '×', chip); x.type = 'button'
      x.onclick = () => { state.pinnedCards = state.pinnedCards.filter(p => p.id !== c.id); renderPinnedChips() }
    }
  }

  document.querySelectorAll('.example-chip').forEach(chip => {
    chip.addEventListener('click', () => {
      if (chip.dataset.platformHint) setPlatform(chip.dataset.platformHint)
      $('pm-goal').value = chip.dataset.example || ''
      $('pm-goal').focus()
    })
  })

  function collectClarifications() {
    return state.clarifyQuestions.map(q => {
      const picked = [...(state.clarifyAnswers[q.id] || [])]
      const custom = (state.clarifyCustom[q.id] || '').trim()
      if (custom) picked.push(custom)
      return { question: q.question, answers: picked }
    }).filter(x => x.answers.length > 0)
  }

  async function requestClarifyRound(isFollowUp = false) {
    const goal = $('pm-goal').value.trim()
    if (!goal) { toast('请先输入产品想法或点一个示例', true); $('pm-goal').focus(); return }
    const btn = isFollowUp ? $('pm-clarify-more') : $('pm-clarify-btn')
    const stop = startTimer(btn, isFollowUp ? '生成追问' : '生成问题')
    try {
      const prevQA = isFollowUp ? collectClarifications() : []
      const nextRound = isFollowUp ? state.clarifyRound + 1 : 1
      const res = await api('studio.v2.clarify', {
        goal, platform: state.platform, pinnedCardIds: state.pinnedCards.map(c => c.id),
        paradigmId: state.selectedParadigmByRole.pm || undefined,
        previousQA: prevQA, round: nextRound,
      })
      state.clarifyRound = res.round || nextRound
      if (isFollowUp) state.clarifyQuestions = [...state.clarifyQuestions, ...(res.questions || [])]
      else { state.clarifyQuestions = res.questions || []; state.clarifyAnswers = {}; state.clarifyCustom = {} }
      renderClarify()
      $('pm-clarify-box').hidden = false
      $('pm-clarify-title').textContent = `第 ${state.clarifyRound} 轮澄清（每题可多选，支持继续追问）：`
    } catch (err) { toast(err.message, true) }
    finally { stop() }
  }
  $('pm-clarify-btn').onclick = () => requestClarifyRound(false)
  $('pm-clarify-more').onclick = () => requestClarifyRound(true)
  $('pm-clarify-clear').onclick = () => { $('pm-clarify-box').hidden = true }

  function renderClarify() {
    const box = $('pm-clarify-questions'); box.replaceChildren()
    for (const q of state.clarifyQuestions) {
      const card = el('div', '', box, 'clarify-q')
      el('strong', q.question, card)
      const opts = el('div', '', card, 'clarify-opts')
      const selected = new Set(state.clarifyAnswers[q.id] || [])
      for (const opt of q.options) {
        const b = el('button', (selected.has(opt) ? '✓ ' : '') + opt, opts, 'clarify-opt' + (selected.has(opt) ? ' active' : ''))
        b.type = 'button'
        b.onclick = () => {
          if (selected.has(opt)) selected.delete(opt)
          else selected.add(opt)
          state.clarifyAnswers[q.id] = [...selected]
          renderClarify()
        }
      }
      const custom = el('input', '', card, 'clarify-custom')
      custom.placeholder = '补充其他想法（选填）…'
      custom.value = state.clarifyCustom[q.id] || ''
      custom.oninput = () => { state.clarifyCustom[q.id] = custom.value }
    }
  }

  async function runPrd(withClarify) {
    const goal = $('pm-goal').value.trim()
    if (!goal) { toast('请先输入产品想法或点一个示例', true); $('pm-goal').focus(); return }
    const btn = withClarify ? $('pm-gen-with-clarify') : $('pm-gen-prd-btn')
    const jobId = `job-prd-${Date.now()}`
    try {
      const clarifications = withClarify ? collectClarifications() : undefined
      const ack = await api('studio.v2.prd', {
        goal, platform: state.platform, mode: withClarify ? 'standard' : 'lite',
        paradigmId: state.selectedParadigmByRole.pm || undefined,
        jobId, background: true,
        pinnedCardIds: state.pinnedCards.map(c => c.id), clarifications,
      })
      toast('⚡ PRD 已转入后台生成，可自由切换页面')
      watchBackgroundJob({
        panelId: 'pm-job-panel',
        jobId: ack.jobId || jobId,
        btn,
        baseLabel: '后台生成 PRD',
        onRetry: () => runPrd(withClarify),
        onDone: async (rec) => {
          if (!rec) return
          state.activePrd = rec
          if (rec.autoCreatedProjectId) {
            state.project = rec.autoCreatedProjectId
            await loadProjectsSelect()
            toast(`✅ PRD 已生成，并自动创建项目「${rec.title}」`)
          } else {
            toast('✅ 产品方案已生成')
          }
          $('pm-clarify-box').hidden = true
          await refreshArtifacts()
          showPmResult()
        },
      })
    } catch (err) { toast(err.message, true) }
  }
  $('pm-gen-prd-btn').onclick = () => runPrd(false)
  $('pm-gen-with-clarify').onclick = () => runPrd(true)

  function renderPrdPagesCard(prd) {
    const pages = prd.pages || [], transitions = prd.transitions || []
    $('pm-pages-card').hidden = pages.length === 0
    if (!pages.length) return
    renderSitemapDiagram(pages, transitions, $('pm-sitemap-svg'))
    const box = $('pm-pages-list'); box.replaceChildren()
    pages.forEach((p, idx) => {
      const chip = el('span', `${p.isPrimary ? '⭐ ' : ''}${p.name} (${p.route})`, box, 'chip')
      if (pages.length > 1) {
        const x = el('button', '×', chip); x.type = 'button'
        x.onclick = async () => {
          const nextPages = pages.filter((_, i) => i !== idx)
          const nextTrans = transitions.filter(t => t.from !== p.id && t.to !== p.id)
          state.activePrd = await api('studio.v2.updatePages', { id: prd.id, pages: nextPages, transitions: nextTrans })
          renderPrdPagesCard(state.activePrd)
        }
      }
    })
  }
  $('pm-add-page-btn').onclick = async () => {
    if (!state.activePrd) return
    const name = prompt('输入新页面名称（例如：数据统计页）：')
    if (!name?.trim()) return
    const pages = [...(state.activePrd.pages || [])]
    const id = 'page-' + (pages.length + 1)
    pages.push({ id, name: name.trim(), route: '/' + id, summary: name.trim() })
    const transitions = [...(state.activePrd.transitions || []), { from: pages[0].id, to: id, trigger: `进入${name.trim()}` }]
    state.activePrd = await api('studio.v2.updatePages', { id: state.activePrd.id, pages, transitions })
    renderPrdPagesCard(state.activePrd)
    toast(`已添加页面「${name.trim()}」`)
  }

  function renderAppliedAssetsBar(containerId, applied) {
    const box = $(containerId); if (!box) return
    if (!applied) { box.hidden = true; return }
    const guidelines = applied.alwaysOnGuidelines || applied.guidelines || []
    const comps = applied.componentsAndEffects || applied.components || []
    const refCount = typeof applied.referencesCount === 'number' ? applied.referencesCount : (applied.references?.length || 0)
    const pills = []
    if (applied.paradigm) pills.push(`🧭 范式：${applied.paradigm.name}`)
    if (guidelines.length) pills.push(`⭐ 常驻规范：${guidelines.length} 条`)
    if (comps.length) pills.push(`🧩 融合组件/特效：${comps.length} 个`)
    if (refCount) pills.push(`📌 参考灵感：${refCount} 条`)
    if (!pills.length) { box.hidden = true; return }
    box.hidden = false
    box.replaceChildren()
    const det = el('details', '', box)
    el('summary', `📌 本次已应用资产：${pills.join(' · ')}`, det)
    const row = el('div', '', det, 'applied-assets-pills')
    if (applied.paradigm) el('span', `🧭 ${applied.paradigm.name}${applied.paradigm.enTerm ? ` (${applied.paradigm.enTerm})` : ''}`, row, 'chip active')
    for (const g of guidelines) el('span', `⭐ ${g.title}`, row, 'chip')
    for (const c of comps) el('span', `${c.kind === 'visual-effect' ? '✨' : '🧩'} ${c.name}`, row, 'chip')
    if (refCount) el('span', `📌 知识库召回 ${refCount} 条`, row, 'chip')
  }

  function renderPmAuditBox(audit) {
    const box = $('pm-audit-box'); if (!box) return
    if (!audit) { box.hidden = true; return }
    box.hidden = false
    box.replaceChildren()
    const head = el('div', '', box, 'job-head')
    el('strong', `🔍 对照「${audit.paradigmName}」质量评分：${audit.score} 分（${(audit.gaps || []).length} 项建议）`, head)
    const acts = el('div', '', head, 'actions')
    const applyBtn = el('button', '✨ 一键补全升级 PRD', acts, 'btn sm primary')
    applyBtn.type = 'button'
    applyBtn.onclick = () => startPrdAuditBackground(true, audit.gaps)
    const rerunBtn = el('button', '🔄 重新审查', acts, 'btn sm')
    rerunBtn.type = 'button'
    rerunBtn.onclick = () => startPrdAuditBackground(false)
    const togBtn = el('button', state.pmAuditCollapsed ? '展开建议 ▼' : '收起 ▲', acts, 'btn sm')
    togBtn.type = 'button'
    togBtn.onclick = () => {
      state.pmAuditCollapsed = !state.pmAuditCollapsed
      renderPmAuditBox(audit)
    }
    if (state.pmAuditCollapsed) return
    el('div', audit.summary, box, 'muted')
    for (const g of audit.gaps || []) {
      const item = el('div', '', box, 'audit-gap-item')
      el('div', `[${g.dimension}] ${g.issue}`, item, `sev-${g.severity || 'medium'}`)
      if (g.suggestion) el('div', `💡 建议：${g.suggestion}`, item, 'muted')
    }
  }

  function pollAuditJob(jobId, prdId, isApply) {
    clearInterval(state.pmAuditPollTimer)
    const panel = $('pm-audit-job-panel')
    const renderProgress = (job) => {
      if (!panel || !job) return
      panel.hidden = false
      panel.classList.toggle('error', job.status === 'failed')
      panel.replaceChildren()
      const head = el('div', '', panel, 'job-head')
      el('strong', `${job.status === 'failed' ? '❌' : (job.status === 'done' ? '✅' : '⚡')} 后台执行：${job.title}`, head)
      el('span', `${job.percent || 0}%`, head, 'muted')
      const track = el('div', '', panel, 'job-bar-track')
      const fill = el('div', '', track, 'job-bar-fill')
      fill.style.width = `${Math.max(8, job.percent || 0)}%`
      for (const it of job.items || []) {
        const row = el('div', '', panel, 'job-item-row ' + (it.status || ''))
        el('span', it.label, row)
        el('span', it.error ? `${it.stageText}：${it.error}` : it.stageText, row, 'muted')
      }
      if (job.status === 'failed') {
        const rb = el('button', '🔄 重试', head, 'btn sm primary')
        rb.type = 'button'; rb.onclick = () => startPrdAuditBackground(isApply)
      }
    }
    if (panel) {
      panel.hidden = false; panel.classList.remove('error'); panel.replaceChildren()
      el('div', `⚡ 已转入后台执行：${isApply ? '正在按缺口补全升级 PRD（可自由切换页面）…' : '正在对照 Skill 查漏补缺（可自由切换页面）…'}`, panel, 'muted')
    }
    const tick = async () => {
      try {
        const res = await api('studio.v2.jobStatus', { jobId })
        const job = res?.job
        if (!job) return
        renderProgress(job)
        if (job.status === 'done') {
          clearInterval(state.pmAuditPollTimer); state.pmAuditPollTimer = null
          if (panel) panel.hidden = true
          const fresh = await api('studio.v2.get', { id: prdId })
          if (state.activePrd?.id === prdId) {
            state.activePrd = fresh
            state.pmAuditCollapsed = false
            await refreshArtifacts()
            showPmResult()
          }
          toast(isApply ? `✅ 后台补全完成，PRD 已升级至 v${fresh.currentRevision}` : `✅ 后台审查完成：${job.summary || '已生成查漏补缺建议'}`)
        } else if (job.status === 'failed') {
          clearInterval(state.pmAuditPollTimer); state.pmAuditPollTimer = null
          toast(`后台执行失败：${job.summary || '请重试'}`, true)
        }
      } catch {}
    }
    state.pmAuditPollTimer = setInterval(tick, 800)
    setTimeout(tick, 200)
  }

  async function startPrdAuditBackground(autoApply, existingGaps) {
    if (!state.activePrd) return
    const prdId = state.activePrd.id
    const jobId = `job-audit-${autoApply ? 'patch' : 'check'}-${Date.now()}`
    try {
      const res = await api('studio.v2.auditPrd', {
        id: prdId,
        paradigmId: state.selectedParadigmByRole.pm || state.activePrd.paradigmId || undefined,
        autoApply,
        gaps: existingGaps,
        jobId,
        background: true,
      })
      toast(autoApply ? '⚡ 已提交后台补全升级任务，可继续浏览或切换页面' : '⚡ 已提交后台查漏补缺任务，可继续浏览或切换页面')
      pollAuditJob(res.jobId || jobId, prdId, autoApply)
    } catch (err) { toast(err.message, true) }
  }

  function showPmResult() {
    const prd = state.activePrd; if (!prd) return
    const rev = prd.revisions.at(-1)
    $('pm-input-view').hidden = true
    $('pm-result-view').hidden = false
    $('pm-art-title').textContent = prd.title
    $('pm-art-meta').textContent = `${prd.platform === 'mobile' ? '📱 APP 端' : '💻 PC 端'} · v${rev.revision}`
    renderAppliedAssetsBar('pm-applied-bar', rev.appliedAssets || prd.appliedAssets)
    renderPmAuditBox(rev.audit || null)
    renderPrdPagesCard(prd)
    renderMarkdown(rev.content, $('pm-stage'))
    // Re-attach if a background audit/patch job is still running for this PRD
    api('studio.v2.jobStatus', { artifactId: prd.id, kind: 'audit' }).then((r) => {
      if (r?.job && r.job.status === 'running') pollAuditJob(r.job.jobId, prd.id, r.job.title.includes('补全'))
    }).catch(() => {})
  }
  $('pm-audit-btn').onclick = () => {
    if (!state.activePrd) return
    const existingAudit = state.activePrd.revisions.at(-1)?.audit
    if (existingAudit && state.pmAuditCollapsed) {
      state.pmAuditCollapsed = false
      renderPmAuditBox(existingAudit)
      return
    }
    startPrdAuditBackground(false)
  }
  $('pm-back-input').onclick = () => { $('pm-result-view').hidden = true; $('pm-input-view').hidden = false }
  $('pm-download-btn').onclick = () => {
    if (!state.activePrd) return
    const rev = state.activePrd.revisions.at(-1)
    downloadText(rev.content, `${state.activePrd.title.slice(0, 24)}-v${rev.revision}.md`, 'text/markdown;charset=utf-8')
  }
  $('pm-revise-form').addEventListener('submit', async (e) => {
    e.preventDefault()
    if (!state.activePrd) return
    const instruction = $('pm-revise-input').value.trim(); if (!instruction) return
    const stop = startTimer($('pm-revise-btn'), '修改中')
    try {
      state.activePrd = await api('studio.v2.revise', { id: state.activePrd.id, instruction })
      $('pm-revise-input').value = ''
      await refreshArtifacts(); showPmResult(); toast('✅ 已更新方案')
    } catch (err) { toast(err.message, true) }
    finally { stop() }
  })
  $('pm-handoff-ui').onclick = () => {
    state.uiSourcePrd = state.activePrd
    if (state.activePrd?.platform) setPlatform(state.activePrd.platform)
    $('ui-result-view').hidden = true
    $('ui-input-view').hidden = false
    switchView('role-ui')
    toast(`已带入产品方案（${state.platform === 'mobile' ? 'APP 端' : 'PC 端'}），选 1~2 套风格即可出稿`)
  }

  // ==================== 2. UI 设计（分端 6+6 缩略图 + 多页并行 + 局部组件编辑） ====================
  function syncUiLinkedBanner() {
    const linked = state.uiSourcePrd
    $('ui-linked-banner').hidden = !linked
    if (linked) $('ui-linked-text').textContent = `📄 已承接产品方案：《${linked.title}》（${linked.pages?.length || 1} 个页面）`
  }
  $('ui-clear-prd').onclick = () => { state.uiSourcePrd = null; syncUiLinkedBanner() }

  async function loadDesignSystems() {
    try {
      const [res, compRes, guideRes, paraRes] = await Promise.all([
        api('studio.designSystems.list'),
        api('studio.componentsV2.list'),
        api('studio.guidelines.list'),
        api('studio.paradigms.list'),
      ])
      state.designSystems = res.systems || []
      state.swaps = res.swaps || []
      state.compTypes = compRes.types || []
      state.compVariants = compRes.variants || []
      state.guidelines = guideRes.guidelines || []
      state.paradigms = paraRes.paradigms || []
      fillSwapSelects()
      renderUiPrepickChips()
      renderParadigmSelect()
      setPlatform(state.platform)
    } catch {}
  }

  function renderParadigmSelect() {
    const fill = (selId, role, emptyLabel) => {
      const sel = $(selId); if (!sel) return
      sel.replaceChildren(new Option(emptyLabel, ''))
      const list = (state.paradigms || []).filter(p => (p.role || 'all') === role || (p.role || 'all') === 'all')
      for (const p of list) sel.add(new Option(`🧭 ${p.name}${p.enTerm ? ` (${p.enTerm})` : ''}`, p.id))
      const cur = state.selectedParadigmByRole[role] || ''
      if (cur && list.some(p => p.id === cur)) sel.value = cur
      else { sel.value = ''; state.selectedParadigmByRole[role] = '' }
    }
    fill('pm-paradigm-select', 'pm', '不使用产品 Skill（自由模式）')
    fill('ui-paradigm-select', 'ui', '自动匹配（仅应用常驻视觉规范）')
    fill('fe-paradigm-select', 'fe', '自动匹配（默认交互工程规范）')
    const pmPara = state.paradigms.find(p => p.id === state.selectedParadigmByRole.pm)
    if ($('pm-paradigm-hint')) {
      $('pm-paradigm-hint').textContent = pmPara ? `当前生效：${pmPara.summary}` : ''
    }
    renderMountedAssetsSummary()
  }

  function renderMountedAssetsSummary() {
    const bar = $('ui-mounted-assets-bar'); if (!bar) return
    bar.replaceChildren()
    const para = state.paradigms.find(p => p.id === state.selectedParadigmByRole.ui)
    el('span', para ? `🧭 视觉范式：${para.name}` : '🧭 视觉范式：未指定', bar, 'chip' + (para ? ' active' : ''))
    const alwaysCount = (state.guidelines || []).filter(g => g.alwaysOn).length
    el('span', `⭐ 常驻规范：${alwaysCount} 条`, bar, 'chip')
    el('span', `🧩 已搭配组件/特效：${state.selectedPrepickComponents.length} 个`, bar, 'chip' + (state.selectedPrepickComponents.length ? ' active' : ''))
    if (state.pinnedCards.length) el('span', `📌 固定灵感：${state.pinnedCards.length} 条`, bar, 'chip active')
  }

  $('pm-paradigm-select').onchange = () => {
    state.selectedParadigmByRole.pm = $('pm-paradigm-select').value
    renderParadigmSelect()
  }
  $('ui-paradigm-select').onchange = () => {
    state.selectedParadigmByRole.ui = $('ui-paradigm-select').value
    renderMountedAssetsSummary()
  }
  $('fe-paradigm-select').onchange = () => {
    state.selectedParadigmByRole.fe = $('fe-paradigm-select').value
  }
  for (const jumpId of ['pm-jump-paradigms', 'ui-jump-paradigms', 'fe-jump-paradigms']) {
    $(jumpId).onclick = () => {
      state.assetKindFilter = 'paradigm'
      state.assetCategoryFilter = 'all'
      setView('library')
    }
  }

  function fillSwapSelects() {
    for (const id of ['ui-swap-select', 'fe-swap-select']) {
      const sel = $(id); if (!sel) continue
      sel.replaceChildren(new Option('一键替换为融合组件…', ''))
      for (const v of state.compVariants) sel.add(new Option(`[${v.category}] ${v.name}`, v.id))
      for (const sw of state.swaps) {
        if (!state.compVariants.some(v => v.id === sw.id)) sel.add(new Option(`[${sw.category}] ${sw.label}`, sw.id))
      }
    }
  }

  function renderUiPrepickChips() {
    const box = $('ui-prepick-chips'); if (!box) return
    box.replaceChildren()
    const featured = state.compVariants.filter(v => v.tier !== 'atom')
    for (const v of featured) {
      const active = state.selectedPrepickComponents.includes(v.id)
      const b = el('button', `${active ? '✓ ' : '+ '}${v.name}`, box, 'chip' + (active ? ' active' : ''))
      b.type = 'button'
      b.onclick = () => {
        if (active) state.selectedPrepickComponents = state.selectedPrepickComponents.filter(x => x !== v.id)
        else state.selectedPrepickComponents.push(v.id)
        renderUiPrepickChips()
        renderMountedAssetsSummary()
      }
    }
  }

  function renderUiStyleCards() {
    const box = $('ui-style-cards'); box.replaceChildren()
    const filtered = state.designSystems.filter(s => s.platform === state.platform)
    $('ui-style-counter').textContent = `当前 ${state.platform === 'mobile' ? '📱 APP 端' : '💻 PC 端'} · 已选 ${state.selectedUiStyles.length} / 2 套风格做比稿`
    for (const ds of filtered) {
      const idx = state.selectedUiStyles.indexOf(ds.id), active = idx >= 0
      const btn = el('button', '', box, 'style-thumb-card' + (active ? ' active' : ''))
      btn.type = 'button'
      const thumb = el('div', '', btn, 'style-thumb-svg')
      if (ds.previewSvg) thumb.innerHTML = ds.previewSvg
      const meta = el('div', '', btn, 'style-thumb-meta')
      el('strong', ds.name, meta)
      if (active) el('span', idx === 0 ? '方案A' : '方案B', meta, 'style-badge')
      el('div', ds.summary, btn, 'style-thumb-desc')
      btn.onclick = () => {
        if (active) { if (state.selectedUiStyles.length > 1) state.selectedUiStyles = state.selectedUiStyles.filter(id => id !== ds.id) }
        else { if (state.selectedUiStyles.length >= 2) state.selectedUiStyles.shift(); state.selectedUiStyles.push(ds.id) }
        renderUiStyleCards()
      }
    }
  }

  $('ui-toggle-extract').onclick = () => { $('ui-extract-form').hidden = !$('ui-extract-form').hidden }
  $('ui-close-extract').onclick = () => { $('ui-extract-form').hidden = true }
  $('ds-extract-kind').onchange = () => {
    const isImg = $('ds-extract-kind').value === 'image'
    $('ds-extract-file').hidden = !isImg; $('ds-extract-url').hidden = isImg
  }
  $('ui-extract-form').addEventListener('submit', async (e) => {
    e.preventDefault()
    const stop = startTimer($('ds-extract-submit'), '提取中')
    try {
      const kind = $('ds-extract-kind').value
      let image
      if (kind === 'image') {
        const file = $('ds-extract-file').files?.[0]; if (!file) throw new Error('请先选一张截图')
        image = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(new Error('读取失败')); r.readAsDataURL(file) })
      }
      const ds = await api('studio.designSystems.extract', {
        kind, image, url: kind === 'url' ? $('ds-extract-url').value.trim() : undefined,
        name: $('ds-extract-name').value.trim() || undefined, platform: state.platform,
      })
      state.selectedUiStyles = [ds.id, state.selectedUiStyles[0]].filter(Boolean).slice(0, 2)
      $('ui-extract-form').hidden = true
      await loadDesignSystems()
      toast(`✅ 已加入风格「${ds.name}」`)
    } catch (err) { toast(err.message, true) }
    finally { stop() }
  })

  async function runUiGeneration() {
    const sourcePrdId = state.uiSourcePrd?.id
    const goal = $('ui-goal').value.trim() || undefined
    if (!sourcePrdId && !goal) { toast('请先输入想设计的页面，或从产品经理阶段带入方案', true); return }
    const jobId = `job-ui-${Date.now()}`
    try {
      const ack = await api('studio.v2.uiDesign', {
        sourcePrdId, goal, platform: state.platform,
        designSystemIds: state.selectedUiStyles,
        componentVariantIds: state.selectedPrepickComponents,
        paradigmId: state.selectedParadigmByRole.ui || undefined,
        jobId, background: true,
        pinnedCardIds: state.pinnedCards.map(c => c.id),
      })
      toast(`⚡ 已转入后台并行生成 ${state.selectedUiStyles.length} 套设计稿，可自由切换页面`)
      watchBackgroundJob({
        panelId: 'ui-job-panel',
        jobId: ack.jobId || jobId,
        btn: $('ui-gen-btn'),
        baseLabel: `后台并行生成 ${state.selectedUiStyles.length} 套`,
        onRetry: runUiGeneration,
        onDone: async (rec) => {
          if (!rec) return
          state.activeUi = rec
          state.activeUiVariantId = rec.finalizedVariantId || rec.revisions.at(-1)?.variants?.[0]?.id
          state.activeUiPageId = null
          const failedCount = rec.revisions.at(-1)?.failedVariants?.length || 0
          if (failedCount) {
            toast(`⚠️ 已成功生成 ${rec.revisions.at(-1)?.variants?.length || 0} 套，另有 ${failedCount} 套失败（可在顶部一键重试）`, true)
          } else if (rec.autoCreatedProjectId) {
            state.project = rec.autoCreatedProjectId
            await loadProjectsSelect()
            toast(`✅ 视觉稿已生成，并自动创建项目「${rec.title}」`)
          } else toast('✅ 主页面视觉设计稿已生成')
          await refreshArtifacts(); showUiResult()
        },
      })
    } catch (err) { toast(err.message, true) }
  }
  $('ui-gen-btn').onclick = runUiGeneration

  function clearUiPickedSection() {
    state.uiPickedSection = null
    $('ui-section-bar').hidden = true
    $('ui-live-picker').hidden = true
    $('ui-revise-input').placeholder = state.activeUiPageId
      ? '单独修改当前页面，比如：「增加筛选标签」「把顶部按钮改大」…'
      : '微调当前视觉稿，比如：「主色换成深蓝色」「卡片留白大一点」…'
  }
  $('ui-section-clear').onclick = clearUiPickedSection

  $('ui-pick-section-btn').onclick = () => {
    state.uiPickMode = !state.uiPickMode
    $('ui-pick-section-btn').classList.toggle('active-toggle', state.uiPickMode)
    sendPickModeToFrame('ui-stage', state.uiPickMode)
    if (!state.uiPickMode) clearUiPickedSection()
    else toast('🎯 点选模式已开启：把鼠标移到画面任意模块上点击即可局部修改或换组件')
  }

  function showUiResult() {
    const ui = state.activeUi; if (!ui) return
    const rev = ui.revisions.at(-1), variants = rev.variants || []
    const cur = variants.find(v => v.id === state.activeUiVariantId) || variants[0]
    if (!cur) return
    state.activeUiVariantId = cur.id
    $('ui-input-view').hidden = true
    $('ui-result-view').hidden = false
    clearUiPickedSection()
    renderAppliedAssetsBar('ui-applied-bar', rev.appliedAssets || ui.appliedAssets)

    // Render failed variants / failed pages retry bar if any partial failure occurred
    const failBar = $('ui-failed-bar')
    const failedVars = rev.failedVariants || []
    const failedPgs = rev.failedPages || []
    if (failedVars.length || failedPgs.length) {
      failBar.hidden = false; failBar.replaceChildren()
      const msg = el('span', `⚠️ 部分生成失败：${[...failedVars.map(f => `${f.designSystemName}(${f.error})`), ...failedPgs.map(p => `${p.name}(${p.error})`)].join('；')}`, failBar)
      msg.style.flex = '1'
      const acts = el('div', '', failBar, 'actions')
      for (const fv of failedVars) {
        const b = el('button', `🔄 重试 ${fv.designSystemName.split('·')[0].trim()}`, acts, 'btn sm primary')
        b.type = 'button'
        b.onclick = async () => {
          const jobId = `job-retry-v-${Date.now()}`
          try {
            const ack = await api('studio.v2.retryUiVariant', { id: ui.id, designSystemId: fv.designSystemId, jobId, background: true })
            watchBackgroundJob({
              panelId: 'ui-pages-job-panel',
              jobId: ack.jobId || jobId,
              btn: b,
              baseLabel: '后台重试中',
              onDone: async (rec) => {
                if (rec) state.activeUi = rec
                await refreshArtifacts(); showUiResult(); toast(`✅ 已补齐方案「${fv.designSystemName}」`)
              },
            })
          } catch (err) { toast(err.message, true) }
        }
      }
      if (failedPgs.length) {
        const b = el('button', `🔄 仅重试失败的 ${failedPgs.length} 页`, acts, 'btn sm primary')
        b.type = 'button'
        b.onclick = async () => {
          const jobId = `job-retry-p-${Date.now()}`
          try {
            const ack = await api('studio.v2.generatePages', { id: ui.id, pageIds: failedPgs.map(p => p.pageId), concurrency: 2, jobId, background: true })
            watchBackgroundJob({
              panelId: 'ui-pages-job-panel',
              jobId: ack.jobId || jobId,
              btn: b,
              baseLabel: '后台重试中',
              onDone: async (rec) => {
                if (rec) state.activeUi = rec
                await refreshArtifacts(); showUiResult(); toast('✅ 失败页面已重试完成')
              },
            })
          } catch (err) { toast(err.message, true) }
        }
      }
    } else {
      failBar.hidden = true
    }

    // Variant comparison tabs
    const vTabs = $('ui-variant-tabs'); vTabs.replaceChildren()
    for (const v of variants) {
      const b = el('button', v.label, vTabs, 'seg-btn' + (!state.activeUiPageId && v.id === cur.id ? ' active' : ''))
      b.type = 'button'; b.onclick = () => { state.activeUiPageId = null; state.activeUiVariantId = v.id; showUiResult() }
    }

    // Multi-page tabs + "Parallel generate remaining pages" button
    const pages = ui.pages || []
    const drafts = rev.pageDrafts || {}
    const pendingPages = pages.filter(p => !drafts[p.id])
    const pTabs = $('ui-page-tabs')
    pTabs.hidden = pages.length <= 1
    pTabs.replaceChildren()
    if (pages.length > 1) {
      for (const p of pages) {
        const ready = Boolean(drafts[p.id])
        const b = el('button', `${ready ? '📄' : '○'} ${p.name}`, pTabs, 'seg-btn' + (state.activeUiPageId === p.id ? ' active' : ''))
        b.type = 'button'
        b.onclick = () => {
          if (!ready) { toast(`「${p.name}」尚未生成，点右侧「⚡ 并行生成其余页面」即可一键生成`); return }
          state.activeUiPageId = p.id; showUiResult()
        }
      }
    }
    $('ui-gen-rest-pages').hidden = pendingPages.length === 0
    $('ui-gen-rest-pages').textContent = `⚡ 并行生成其余 ${pendingPages.length} 页`

    $('ui-rationale-bar').textContent = state.activeUiPageId
      ? `📄 当前单独编辑页面：${drafts[state.activeUiPageId]?.name}（修改只影响本页，不影响其他页面）`
      : `💡 设计思路：${cur.rationale}`

    const stage = $('ui-stage'); stage.replaceChildren()
    const frame = el('iframe', '', stage, 'proto-frame' + (state.uiViewport === 'mobile' ? ' mobile' : ''))
    frame.setAttribute('sandbox', 'allow-scripts allow-forms')
    frame.src = state.activeUiPageId
      ? `/kb-app/v2-artifact-html?id=${encodeURIComponent(ui.id)}&revision=${rev.revision}&page=${encodeURIComponent(state.activeUiPageId)}`
      : `/kb-app/v2-artifact-html?id=${encodeURIComponent(ui.id)}&revision=${rev.revision}&variant=${encodeURIComponent(cur.id)}`
    frame.onload = () => { if (state.uiPickMode) sendPickModeToFrame('ui-stage', true) }
  }

  $('ui-gen-rest-pages').onclick = async () => {
    if (!state.activeUi) return
    const jobId = `job-pages-${Date.now()}`
    try {
      if (!state.activeUi.finalizedVariantId && state.activeUiVariantId) {
        state.activeUi = await api('studio.v2.finalizeUi', { id: state.activeUi.id, variantId: state.activeUiVariantId })
      }
      const ack = await api('studio.v2.generatePages', { id: state.activeUi.id, concurrency: 2, jobId, background: true })
      toast('⚡ 其余页面已转入后台并行生成，可自由切换页面')
      watchBackgroundJob({
        panelId: 'ui-pages-job-panel',
        jobId: ack.jobId || jobId,
        btn: $('ui-gen-rest-pages'),
        baseLabel: '后台并行生成其余页',
        onDone: async (rec) => {
          if (rec) state.activeUi = rec
          await refreshArtifacts(); showUiResult()
          const fp = state.activeUi.revisions.at(-1)?.failedPages?.length || 0
          toast(fp ? `⚠️ 部分页面已完成，另有 ${fp} 页失败（已保留成功页面，可一键重试失败页）` : '✅ 其余全部页面已并行生成，点击顶部页面标签即可逐页查看和单独修改！', Boolean(fp))
        },
      })
    } catch (err) { toast(err.message, true) }
  }

  async function applyUiComponentSwap(componentVariantId) {
    if (!state.activeUi || !state.uiPickedSection || !componentVariantId) return
    const scope = $('ui-swap-scope')?.value || 'section'
    const stop = startTimer($('ui-swap-apply'), '替换中')
    try {
      state.activeUi = await api('studio.v2.reviseSection', {
        id: state.activeUi.id, pageId: state.activeUiPageId || undefined, variantId: state.activeUiVariantId || undefined,
        sectionId: state.uiPickedSection.sectionId, sectionName: state.uiPickedSection.sectionName,
        mode: 'swap', componentVariantId, swapPresetId: componentVariantId, scope,
      })
      $('ui-live-picker').hidden = true
      await refreshArtifacts(); showUiResult()
      toast(`✅ 已完成「${state.uiPickedSection?.sectionName || '目标区域'}」组件替换`)
    } catch (err) { toast(err.message, true) }
    finally { stop() }
  }

  $('ui-swap-apply').onclick = () => {
    const id = $('ui-swap-select').value
    if (!id) { toast('请先选择一种组件样式，或点「🧩 活体组件抽屉」挑选', true); return }
    applyUiComponentSwap(id)
  }

  function renderLiveComponentPicker() {
    const grid = $('ui-live-picker-grid'); if (!grid) return
    grid.replaceChildren()
    const targetType = state.uiPickedSection?.componentType || ''
    const sorted = [...state.compVariants].sort((a, b) => (a.typeId === targetType ? -1 : 0) - (b.typeId === targetType ? -1 : 0))
    const dsId = state.activeUi?.designSystemId || 'light'
    for (const v of sorted) {
      const btn = el('button', '', grid, 'live-pick-card')
      btn.type = 'button'
      const stage = el('div', '', btn, 'live-pick-stage')
      const ifr = el('iframe', '', stage)
      ifr.setAttribute('sandbox', 'allow-scripts')
      ifr.loading = 'lazy'
      ifr.src = `/kb-app/v2-component-preview?id=${encodeURIComponent(v.id)}&theme=${encodeURIComponent(dsId)}`
      const meta = el('div', '', btn, 'live-pick-meta')
      el('strong', v.name, meta)
      el('span', v.typeId === targetType ? '⭐ 推荐' : v.category, meta, 'muted')
      btn.onclick = () => applyUiComponentSwap(v.id)
    }
  }
  $('ui-toggle-live-picker').onclick = () => {
    $('ui-live-picker').hidden = !$('ui-live-picker').hidden
    if (!$('ui-live-picker').hidden) renderLiveComponentPicker()
  }
  $('ui-live-picker-close').onclick = () => { $('ui-live-picker').hidden = true }

  $('ui-back-input').onclick = () => { $('ui-result-view').hidden = true; $('ui-input-view').hidden = false }
  document.querySelectorAll('[data-ui-vp]').forEach(b => b.addEventListener('click', () => {
    state.uiViewport = b.dataset.uiVp
    document.querySelectorAll('[data-ui-vp]').forEach(x => x.classList.toggle('active', x === b))
    showUiResult()
  }))

  $('ui-revise-form').addEventListener('submit', async (e) => {
    e.preventDefault()
    if (!state.activeUi) return
    const instruction = $('ui-revise-input').value.trim(); if (!instruction) return
    const stop = startTimer($('ui-revise-btn'), state.uiPickedSection ? '局部修改' : '微调中')
    try {
      if (state.uiPickedSection) {
        state.activeUi = await api('studio.v2.reviseSection', {
          id: state.activeUi.id, pageId: state.activeUiPageId || undefined, variantId: state.activeUiVariantId || undefined,
          sectionId: state.uiPickedSection.sectionId, sectionName: state.uiPickedSection.sectionName,
          mode: 'ai', instruction,
        })
      } else if (state.activeUiPageId) {
        state.activeUi = await api('studio.v2.revisePage', { id: state.activeUi.id, pageId: state.activeUiPageId, instruction })
      } else {
        state.activeUi = await api('studio.v2.revise', { id: state.activeUi.id, variantId: state.activeUiVariantId, instruction })
      }
      $('ui-revise-input').value = ''
      await refreshArtifacts(); showUiResult(); toast('✅ 已更新页面')
    } catch (err) { toast(err.message, true) }
    finally { stop() }
  })

  $('ui-finalize-handoff').onclick = async () => {
    if (!state.activeUi || !state.activeUiVariantId) return
    try {
      const fin = await api('studio.v2.finalizeUi', { id: state.activeUi.id, variantId: state.activeUiVariantId })
      state.activeUi = fin
      state.feSourceUi = fin
      state.feSourcePrd = state.prds.find(p => p.id === fin.sourcePrdId) || state.uiSourcePrd
      $('fe-result-view').hidden = true; $('fe-input-view').hidden = false
      await refreshArtifacts(); switchView('role-fe')
      toast('已定稿并交给前端开发，点击即可生成多页可交互 DEMO')
    } catch (err) { toast(err.message, true) }
  }

  // ==================== 3. 前端开发 ====================
  function syncFeLinkedBanner() {
    const has = Boolean(state.feSourceUi || state.feSourcePrd)
    $('fe-linked-banner').hidden = !has
    if (has) {
      const parts = []
      if (state.feSourceUi) parts.push(`🎨 UI 定稿：《${state.feSourceUi.title}》`)
      if (state.feSourcePrd) parts.push(`📄 产品方案：《${state.feSourcePrd.title}》`)
      $('fe-linked-text').textContent = parts.join(' ＋ ')
    }
  }
  $('fe-clear-links').onclick = () => { state.feSourceUi = null; state.feSourcePrd = null; syncFeLinkedBanner() }

  async function runFeGeneration() {
    const notes = $('fe-notes').value.trim()
    if (!state.feSourceUi && !state.feSourcePrd && !notes) { toast('请先输入想开发的交互需求，或从 UI 定稿交接', true); return }
    const jobId = `job-fe-${Date.now()}`
    try {
      const ack = await api('studio.v2.prototype', {
        sourceUiDesignId: state.feSourceUi?.id,
        sourceVariantId: state.feSourceUi?.finalizedVariantId || undefined,
        sourcePrdId: state.feSourcePrd?.id,
        platform: state.platform,
        paradigmId: state.selectedParadigmByRole.fe || undefined,
        jobId, background: true,
        goal: (!state.feSourceUi && !state.feSourcePrd) ? notes : undefined,
        interactionNotes: (state.feSourceUi || state.feSourcePrd) ? notes : undefined,
        pinnedCardIds: state.pinnedCards.map(c => c.id),
      })
      toast('⚡ 前端交互原型已转入后台生成，可自由切换页面')
      watchBackgroundJob({
        panelId: 'fe-job-panel',
        jobId: ack.jobId || jobId,
        btn: $('fe-gen-btn'),
        baseLabel: '后台生成 DEMO',
        onRetry: runFeGeneration,
        onDone: async (rec) => {
          if (!rec) return
          state.activeProto = rec
          state.feTab = 'preview'
          if (rec.autoCreatedProjectId) { state.project = rec.autoCreatedProjectId; await loadProjectsSelect() }
          await refreshArtifacts(); showFeResult(); toast('✅ 可交互 DEMO 已生成')
        },
      })
    } catch (err) { toast(err.message, true) }
  }
  $('fe-gen-btn').onclick = runFeGeneration

  function clearFePickedSection() {
    state.fePickedSection = null
    $('fe-section-bar').hidden = true
    $('fe-revise-input').placeholder = '修改交互或样式，比如：「顶部加个按日期筛选」「点击行打开详情抽屉」…'
  }
  $('fe-section-clear').onclick = clearFePickedSection
  $('fe-pick-section-btn').onclick = () => {
    state.fePickMode = !state.fePickMode
    $('fe-pick-section-btn').classList.toggle('active-toggle', state.fePickMode)
    sendPickModeToFrame('fe-stage', state.fePickMode)
    if (!state.fePickMode) clearFePickedSection()
    else toast('🎯 点选模式已开启：点击画面任意组件区域可单独修改或替换')
  }
  $('fe-swap-apply').onclick = async () => {
    if (!state.activeProto || !state.fePickedSection) return
    const swapPresetId = $('fe-swap-select').value
    if (!swapPresetId) { toast('请先选择组件样式', true); return }
    const stop = startTimer($('fe-swap-apply'), '替换中')
    try {
      state.activeProto = await api('studio.v2.reviseSection', {
        id: state.activeProto.id, sectionId: state.fePickedSection.sectionId, sectionName: state.fePickedSection.sectionName,
        mode: 'swap', swapPresetId,
      })
      await refreshArtifacts(); showFeResult(); toast('✅ 已替换局部组件')
    } catch (err) { toast(err.message, true) }
    finally { stop() }
  }

  function showFeResult() {
    const proto = state.activeProto; if (!proto) return
    const rev = proto.revisions.at(-1)
    $('fe-input-view').hidden = true
    $('fe-result-view').hidden = false
    $('fe-vp-tabs').hidden = state.feTab !== 'preview'
    clearFePickedSection()
    renderAppliedAssetsBar('fe-applied-bar', rev.appliedAssets || proto.appliedAssets)
    document.querySelectorAll('[data-fe-tab]').forEach(t => t.classList.toggle('active', t.dataset.feTab === state.feTab))

    const stage = $('fe-stage'); stage.replaceChildren()
    if (state.feTab === 'preview') {
      const frame = el('iframe', '', stage, 'proto-frame' + (state.feViewport === 'mobile' ? ' mobile' : ''))
      frame.setAttribute('sandbox', 'allow-scripts allow-forms')
      frame.src = `/kb-app/v2-artifact-html?id=${encodeURIComponent(proto.id)}&revision=${rev.revision}`
      frame.onload = () => { if (state.fePickMode) sendPickModeToFrame('fe-stage', true) }
    } else if (state.feTab === 'html') {
      el('pre', rev.content, stage, 'code-view')
    } else {
      const code = rev.reactCode || state.feReactCache[`${proto.id}:${rev.revision}`]
      if (code) el('pre', code, stage, 'code-view')
      else {
        const b = el('button', '⚛️ 生成 React + Tailwind 代码', stage, 'btn primary')
        b.type = 'button'; b.onclick = () => triggerExportReact(false)
      }
    }
  }
  $('fe-back-input').onclick = () => { $('fe-result-view').hidden = true; $('fe-input-view').hidden = false }
  document.querySelectorAll('[data-fe-tab]').forEach(t => t.addEventListener('click', () => { state.feTab = t.dataset.feTab; showFeResult() }))
  document.querySelectorAll('[data-fe-vp]').forEach(b => b.addEventListener('click', () => {
    state.feViewport = b.dataset.feVp
    document.querySelectorAll('[data-fe-vp]').forEach(x => x.classList.toggle('active', x === b))
    showFeResult()
  }))
  $('fe-export-html').onclick = () => {
    if (!state.activeProto) return
    const rev = state.activeProto.revisions.at(-1)
    downloadText(rev.content, `${state.activeProto.title.slice(0, 24)}-v${rev.revision}.html`, 'text/html;charset=utf-8')
  }
  async function triggerExportReact(download = true) {
    if (!state.activeProto) return
    const rev = state.activeProto.revisions.at(-1)
    const stop = startTimer($('fe-export-react'), '生成 React')
    try {
      const res = await api('studio.v2.exportReact', { id: state.activeProto.id, revision: rev.revision })
      state.feReactCache[`${state.activeProto.id}:${rev.revision}`] = res.code
      if (download) { downloadText(res.code, res.filename, 'text/plain;charset=utf-8'); toast(`✅ 已导出 ${res.filename}`) }
      else { showFeResult(); toast('✅ React 代码已生成') }
    } catch (err) { toast(err.message, true) }
    finally { stop() }
  }
  $('fe-export-react').onclick = () => triggerExportReact(true)
  $('fe-revise-form').addEventListener('submit', async (e) => {
    e.preventDefault()
    if (!state.activeProto) return
    const instruction = $('fe-revise-input').value.trim(); if (!instruction) return
    const stop = startTimer($('fe-revise-btn'), state.fePickedSection ? '局部修改' : '修改中')
    try {
      if (state.fePickedSection) {
        state.activeProto = await api('studio.v2.reviseSection', {
          id: state.activeProto.id, sectionId: state.fePickedSection.sectionId, sectionName: state.fePickedSection.sectionName,
          mode: 'ai', instruction,
        })
      } else {
        state.activeProto = await api('studio.v2.revise', { id: state.activeProto.id, instruction })
      }
      $('fe-revise-input').value = ''
      await refreshArtifacts(); showFeResult(); toast('✅ 已更新原型')
    } catch (err) { toast(err.message, true) }
    finally { stop() }
  })

  // ==================== 公共：项目管理（左列表 + 右详情） ====================
  async function loadProjectsOverview() {
    try {
      const data = await api('studio.projects.overview')
      state.projectsOverview = data.projects || []
      const list = $('projects-list'); list.replaceChildren()
      if (!state.projectsOverview.length) {
        el('div', '还没有项目；生成第一份 PRD 或设计稿时会自动为你创建项目。', list, 'muted')
        $('project-detail-pane').replaceChildren(el('div', '暂无项目详情，开始创作即可自动建项。', null, 'empty-state'))
        return
      }
      if (!state.selectedProjectDetailId || !state.projectsOverview.some(p => p.id === state.selectedProjectDetailId)) {
        state.selectedProjectDetailId = state.project || state.projectsOverview[0].id
      }
      for (const p of state.projectsOverview) {
        const btn = el('button', '', list, 'proj-item' + (p.id === state.selectedProjectDetailId ? ' active' : ''))
        btn.type = 'button'
        el('strong', `${p.platform === 'mobile' ? '📱' : '💻'} ${p.positioning}`, btn)
        el('small', `PRD ${p.prds.length} · UI ${p.uiDesigns.length} · DEMO ${p.prototypes.length}`, btn)
        btn.onclick = () => { state.selectedProjectDetailId = p.id; renderProjectDetail(p); loadProjectsOverview() }
      }
      const active = state.projectsOverview.find(p => p.id === state.selectedProjectDetailId) || state.projectsOverview[0]
      if (active) renderProjectDetail(active)
    } catch (err) { toast(err.message, true) }
  }

  function renderProjectDetail(p) {
    const pane = $('project-detail-pane'); pane.replaceChildren()
    const head = el('div', '', pane, 'proj-detail-head')
    const left = el('div', '', head)
    el('h1', `${p.platform === 'mobile' ? '📱' : '💻'} ${p.positioning}`, left)
    el('p', `项目代号：${p.id} · 面向：${p.audience || '通用用户'} · 私有灵感 ${p.cardsCount} 条`, left, 'muted')
    const headActions = el('div', '', head, 'actions')
    const actBtn = el('button', state.project === p.id ? '当前活跃项目 ✓' : '设为当前工作项目', headActions, state.project === p.id ? 'btn sm' : 'btn sm primary')
    actBtn.type = 'button'
    actBtn.onclick = async () => {
      await api('project.activate', { id: p.id })
      state.project = p.id
      await loadProjectsSelect(); await refreshArtifacts(); loadProjectsOverview()
      toast(`已切换到项目「${p.positioning}」`)
    }
    const delBtn = el('button', '🗑️ 删除项目', headActions, 'btn sm')
    delBtn.type = 'button'
    delBtn.style.color = 'var(--danger)'
    delBtn.onclick = async () => {
      if (!window.confirm(`确定要删除项目「${p.positioning}」吗？（项目下的私有卡片将移入回收站，历史产物保留）`)) return
      try {
        await api('studio.projects.delete', { id: p.id })
        if (state.project === p.id) state.project = ''
        if (state.selectedProjectDetailId === p.id) state.selectedProjectDetailId = null
        await loadProjectsSelect(); await refreshArtifacts(); await loadProjectsOverview()
        toast(`已删除项目「${p.positioning}」`)
      } catch (err) { toast(err.message, true) }
    }

    // 1. 页面清单与跳转图
    if (p.pages?.length) {
      const sec = el('div', '', pane, 'proj-section')
      el('h3', `🗺️ 页面清单与跳转关系（${p.pages.length} 页）`, sec)
      const mapBox = el('div', '', sec, 'flowchart-box')
      renderSitemapDiagram(p.pages, p.transitions || [], mapBox)
      const chips = el('div', '', sec, 'chip-list')
      for (const pg of p.pages) el('span', `${pg.isPrimary ? '⭐ ' : ''}${pg.name} (${pg.route})`, chips, 'chip')
    }

    // 2. 产品需求 (PRD)
    const prdSec = el('div', '', pane, 'proj-section')
    el('h3', `📄 产品需求文档 (${p.prds.length})`, prdSec)
    if (!p.prds.length) el('p', '暂无 PRD', prdSec, 'muted')
    for (const prd of p.prds) {
      const row = el('div', '', prdSec, 'proj-artifact-row')
      el('strong', `${prd.title} (v${prd.currentRevision})`, row)
      const open = el('button', '查看 / 编辑', row, 'btn sm')
      open.type = 'button'
      open.onclick = () => { state.activePrd = prd; switchView('role-pm'); showPmResult() }
    }

    // 3. UI 视觉设计稿（含所有页面）
    const uiSec = el('div', '', pane, 'proj-section')
    el('h3', `🎨 UI 视觉设计稿 (${p.uiDesigns.length})`, uiSec)
    if (!p.uiDesigns.length) el('p', '暂无 UI 设计稿', uiSec, 'muted')
    for (const ui of p.uiDesigns) {
      const row = el('div', '', uiSec, 'proj-artifact-row')
      const rev = ui.revisions.at(-1)
      const pageCount = Object.keys(rev?.pageDrafts || {}).length
      el('strong', `${ui.title} · ${ui.finalizedVariantId ? '✅ 已定稿' : '比稿中'}${pageCount > 1 ? ` · 已出 ${pageCount} 页` : ''}`, row)
      const open = el('button', '打开设计稿', row, 'btn sm')
      open.type = 'button'
      open.onclick = () => {
        state.activeUi = ui
        state.activeUiVariantId = ui.finalizedVariantId || rev?.variants?.[0]?.id
        state.activeUiPageId = null
        switchView('role-ui'); showUiResult()
      }
    }

    // 4. 前端交互产物
    const feSec = el('div', '', pane, 'proj-section')
    el('h3', `💻 前端交互产物 (${p.prototypes.length})`, feSec)
    if (!p.prototypes.length) el('p', '暂无前端交互 DEMO', feSec, 'muted')
    for (const proto of p.prototypes) {
      const row = el('div', '', feSec, 'proj-artifact-row')
      el('strong', `${proto.title} (v${proto.currentRevision})`, row)
      const open = el('button', '打开交互 DEMO', row, 'btn sm primary')
      open.type = 'button'
      open.onclick = () => { state.activeProto = proto; state.feTab = 'preview'; switchView('role-fe'); showFeResult() }
    }
  }

  $('proj-new-toggle').onclick = () => { $('proj-new-form').hidden = !$('proj-new-form').hidden }
  $('proj-new-cancel').onclick = () => { $('proj-new-form').hidden = true }
  $('proj-new-form').addEventListener('submit', async (e) => {
    e.preventDefault()
    try {
      const created = await api('project.save', {
        id: $('proj-new-id').value.trim(),
        positioning: $('proj-new-pos').value.trim(),
        audience: '产品团队',
        constraints: { platform: $('proj-new-platform').value === 'mobile' ? 'mobile' : 'desktop', entries: 5, hard: [], preferences: [] },
      })
      $('proj-new-form').hidden = true; $('proj-new-id').value = ''; $('proj-new-pos').value = ''
      state.project = created.id; state.selectedProjectDetailId = created.id
      await loadProjectsSelect(); await loadProjectsOverview()
      toast(`✅ 已创建项目「${created.positioning}」`)
    } catch (err) { toast(err.message, true) }
  })

  async function loadProjectsSelect() {
    try {
      const data = await api('state')
      state.project = data.selectedProject || ''
      const sel = $('project-select'); sel.replaceChildren(new Option('自动建项', ''))
      for (const p of (data.projects || []).filter(x => x.status !== 'deleted')) sel.add(new Option(p.positioning?.slice(0, 12) || p.id, p.id))
      sel.value = state.project
    } catch {}
  }
  $('project-select').onchange = async () => {
    await api('project.activate', { id: $('project-select').value || '' })
    await loadProjectsSelect(); await refreshArtifacts()
  }

  // ==================== v2.3 统一多维资产库（清单 · 分类 · 标签 · 活体示例） ====================
  async function loadAndroidDevices() {
    try {
      const res = await api('studio.video.devices')
      const online = (res.devices || []).filter(d => d.state === 'device')
      $('android-device-hint').textContent = online.length
        ? `📱 已连安卓手机：${online.map(d => d.model || d.serial).join(' / ')}（抖音口令将自动走清屏录屏 + 智能抽帧 + AI 自动分流）`
        : '💡 B站/公开视频直接下载；抖音链接可连接开启 USB 调试的安卓手机自动清屏录屏，或填本地 MP4 / 贴字幕'
    } catch {}
  }

  function openAssetDetailModal(item) {
    $('adm-title').textContent = item.name
    const enEl = $('adm-en-term')
    enEl.textContent = item.enTerm || item.kindLabel
    enEl.hidden = !enEl.textContent
    const prev = $('adm-preview'); prev.replaceChildren()
    if (item.preview?.kind === 'live-iframe' && item.preview.previewUrl) {
      const ifr = el('iframe', '', prev)
      ifr.setAttribute('sandbox', 'allow-scripts')
      ifr.src = `${item.preview.previewUrl}&theme=${encodeURIComponent(state.compPreviewTheme)}`
    } else if (item.preview?.svg) {
      prev.innerHTML = item.preview.svg
    }
    $('adm-summary').textContent = item.summary || ''
    const tagsBox = $('adm-tags'); tagsBox.replaceChildren()
    el('span', item.kindLabel, tagsBox, 'chip active')
    el('span', item.category, tagsBox, 'chip')
    for (const t of item.tags || []) el('span', `#${t}`, tagsBox, 'asset-tag-mini')

    const prin = $('adm-principles'); prin.replaceChildren()
    if (item.principles?.length) {
      el('strong', '📌 设计原则 / 实现要点', prin)
      const ul = el('ul', '', prin)
      for (const r of item.principles) el('li', r, ul)
    }
    const pr = $('adm-prompt'); pr.replaceChildren()
    el('strong', '🤖 AI 融合指令 / 提示词规范', pr)
    el('p', item.promptSpec || '', pr, 'muted')

    const codeWrap = $('adm-code-wrap')
    if (item.code?.html || item.code?.css) {
      codeWrap.hidden = false
      $('adm-code').textContent = [
        item.code.html ? `<!-- HTML -->\n${item.code.html}` : '',
        item.code.css ? `/* CSS */\n${item.code.css}` : '',
        item.code.js ? `// JS\n${item.code.js}` : '',
      ].filter(Boolean).join('\n\n')
    } else {
      codeWrap.hidden = true
    }
    $('asset-detail-modal').hidden = false
  }
  $('adm-close').onclick = () => { $('asset-detail-modal').hidden = true }
  $('asset-detail-modal').addEventListener('click', (e) => { if (e.target === $('asset-detail-modal')) $('asset-detail-modal').hidden = true })

  async function loadUnifiedAssets() {
    try {
      const typeSel = $('comp-type-select')
      if (typeSel && !typeSel.options.length) {
        for (const t of state.compTypes) typeSel.add(new Option(t.name, t.id))
      }
      const res = await api('studio.assetsCatalog.list', {
        kind: state.assetKindFilter,
        category: state.assetCategoryFilter,
        tag: state.assetTagFilter || undefined,
        query: state.assetQuery || undefined,
      })
      $('assets-total-pill').textContent = `共 ${res.total} 项`

      // Update kind tab counts
      const kindMap = {
        all: '全部',
        theme: '🎨 UI 主题',
        'component-variant': '🧩 组件变种',
        'composite-component': '🧱 组合组件',
        'visual-effect': '✨ 视觉效果',
        guideline: '💡 设计规范',
        paradigm: '🧭 设计范式',
      }
      document.querySelectorAll('[data-asset-kind]').forEach(btn => {
        const k = btn.dataset.assetKind
        const cnt = res.countsByKind?.[k] ?? 0
        btn.textContent = `${kindMap[k] || k} (${cnt})`
        btn.classList.toggle('active', k === state.assetKindFilter)
      })

      // Render category filter chips
      const catBox = $('asset-cat-filters'); catBox.replaceChildren()
      const allCat = el('button', '全部分类', catBox, 'chip' + (state.assetCategoryFilter === 'all' ? ' active' : ''))
      allCat.type = 'button'; allCat.onclick = () => { state.assetCategoryFilter = 'all'; loadUnifiedAssets() }
      for (const cat of res.categories || []) {
        const b = el('button', cat, catBox, 'chip' + (state.assetCategoryFilter === cat ? ' active' : ''))
        b.type = 'button'; b.onclick = () => { state.assetCategoryFilter = cat; loadUnifiedAssets() }
      }

      // Render hot tag cloud
      const tagBox = $('asset-tag-filters'); tagBox.replaceChildren()
      if (state.assetTagFilter) {
        const clr = el('button', `✕ 清除标签: #${state.assetTagFilter}`, tagBox, 'chip active')
        clr.type = 'button'; clr.onclick = () => { state.assetTagFilter = ''; loadUnifiedAssets() }
      }
      for (const t of (res.tags || []).slice(0, 14)) {
        const b = el('button', `#${t.tag} (${t.count})`, tagBox, 'asset-tag-mini' + (state.assetTagFilter === t.tag ? ' active' : ''))
        b.type = 'button'; b.onclick = () => { state.assetTagFilter = state.assetTagFilter === t.tag ? '' : t.tag; loadUnifiedAssets() }
      }

      // Render unified asset cards
      const grid = $('unified-assets-grid'); grid.replaceChildren()
      if (!res.items?.length) { el('div', '没有匹配条件的资产，试试清除标签或换个关键词。', grid, 'empty-state'); return }

      for (const item of res.items) {
        const card = el('div', '', grid, 'comp-live-card' + (item.alwaysOn ? ' guide-card-always' : ''))
        if (item.preview?.kind === 'live-iframe' && item.preview.previewUrl) {
          const ifr = el('iframe', '', card, 'comp-live-frame')
          ifr.setAttribute('sandbox', 'allow-scripts')
          ifr.loading = 'lazy'
          ifr.src = `${item.preview.previewUrl}&theme=${encodeURIComponent(state.compPreviewTheme)}`
        } else if (item.preview?.svg) {
          const stage = el('div', '', card, 'asset-svg-stage')
          stage.innerHTML = item.preview.svg
        }

        const body = el('div', '', card, 'comp-live-body')
        const head = el('div', '', body, 'comp-live-head')
        el('strong', item.name, head)
        el('span', item.kindLabel, head, 'chip')

        if (item.enTerm) {
          const enRow = el('div', '', body)
          el('span', item.enTerm, enRow, 'asset-en-pill')
        }
        el('p', item.summary, body)

        const tagsRow = el('div', '', body, 'asset-tags-row')
        for (const t of (item.tags || []).slice(0, 4)) {
          const tg = el('button', `#${t}`, tagsRow, 'asset-tag-mini')
          tg.type = 'button'
          tg.onclick = () => { state.assetTagFilter = t; loadUnifiedAssets() }
        }

        const foot = el('div', '', body, 'actions')
        foot.style.marginTop = '4px'
        const detBtn = el('button', '👁️ 示例与规范', foot, 'btn sm')
        detBtn.type = 'button'; detBtn.onclick = () => openAssetDetailModal(item)

        if (item.kind === 'guideline') {
          const tog = el('button', item.alwaysOn ? '⭐ 常驻生效中' : '☆ 设为常驻', foot, item.alwaysOn ? 'btn sm primary' : 'btn sm')
          tog.type = 'button'
          tog.onclick = async () => {
            try { await api('studio.guidelines.toggle', { id: item.id, alwaysOn: !item.alwaysOn }); await loadDesignSystems(); loadUnifiedAssets() }
            catch (err) { toast(err.message, true) }
          }
        } else if (item.kind === 'paradigm') {
          const rawPara = state.paradigms.find(p => p.id === item.id)
          const roleKey = ['pm', 'ui', 'fe'].includes(rawPara?.role) ? rawPara.role : 'ui'
          const isMounted = state.selectedParadigmByRole[roleKey] === item.id
          const roleNames = { pm: '产品设计', ui: 'UI 设计', fe: '前端开发' }
          const mBtn = el('button', isMounted ? `✓ 已挂载到${roleNames[roleKey]}` : `🧭 挂载到${roleNames[roleKey]}`, foot, isMounted ? 'btn sm primary' : 'btn sm')
          mBtn.type = 'button'
          mBtn.onclick = () => {
            state.selectedParadigmByRole[roleKey] = isMounted ? '' : item.id
            renderParadigmSelect(); loadUnifiedAssets()
            toast(isMounted ? `已取消挂载「${item.name}」` : `✅ 已将「${item.name}」挂载到 ${roleNames[roleKey]} (L0 最高优先级)`)
          }
        } else if (item.kind === 'component-variant' || item.kind === 'composite-component' || item.kind === 'visual-effect') {
          const picked = state.selectedPrepickComponents.includes(item.id)
          const pickBtn = el('button', picked ? '✓ 已搭配创作' : '+ 搭配创作', foot, picked ? 'btn sm primary' : 'btn sm')
          pickBtn.type = 'button'
          pickBtn.onclick = () => {
            if (picked) state.selectedPrepickComponents = state.selectedPrepickComponents.filter(x => x !== item.id)
            else state.selectedPrepickComponents.push(item.id)
            renderUiPrepickChips(); renderMountedAssetsSummary(); loadUnifiedAssets()
            toast(picked ? `已取消搭配「${item.name}」` : `✅ 已将「${item.name}」加入 UI 设计搭配`)
          }
        }

        if (!item.builtin && (item.kind === 'component-variant' || item.kind === 'composite-component' || item.kind === 'visual-effect' || item.kind === 'guideline' || item.kind === 'paradigm')) {
          const del = el('button', '删除', foot, 'btn-link')
          del.type = 'button'; del.style.color = 'var(--danger)'
          del.onclick = async () => {
            try {
              if (item.kind === 'guideline') await api('studio.guidelines.delete', { id: item.id })
              else if (item.kind === 'visual-effect') await api('studio.visualEffects.delete', { id: item.id })
              else if (item.kind === 'paradigm') await api('studio.paradigms.delete', { id: item.id })
              else await api('studio.componentsV2.delete', { id: item.id })
              await loadDesignSystems(); loadUnifiedAssets(); toast(`已删除「${item.name}」`)
            } catch (err) { toast(err.message, true) }
          }
        }
      }
    } catch (err) { toast(err.message, true) }
  }

  document.querySelectorAll('[data-asset-kind]').forEach(btn => btn.addEventListener('click', () => {
    state.assetKindFilter = btn.dataset.assetKind
    state.assetCategoryFilter = 'all'
    loadUnifiedAssets()
  }))
  $('asset-search-input').addEventListener('input', () => {
    state.assetQuery = $('asset-search-input').value.trim()
    clearTimeout(loadUnifiedAssets._t)
    loadUnifiedAssets._t = setTimeout(loadUnifiedAssets, 160)
  })
  document.querySelectorAll('[data-comp-theme]').forEach(b => b.addEventListener('click', () => {
    state.compPreviewTheme = b.dataset.compTheme
    document.querySelectorAll('[data-comp-theme]').forEach(x => x.classList.toggle('active', x === b))
    loadUnifiedAssets()
  }))
  function closeMoreMenu() { const m = $('assets-more-menu'); if (m) m.open = false }
  document.addEventListener('click', (e) => {
    const m = $('assets-more-menu')
    if (m?.open && !m.contains(e.target)) m.open = false
  })
  $('toggle-comp-add').onclick = () => { closeMoreMenu(); $('comp-add-form').hidden = !$('comp-add-form').hidden }
  $('comp-add-cancel').onclick = () => { $('comp-add-form').hidden = true }
  $('comp-add-form').addEventListener('submit', async (e) => {
    e.preventDefault()
    try {
      await api('studio.componentsV2.save', {
        name: $('comp-label').value.trim(),
        typeId: $('comp-type-select').value,
        adaptInstruction: $('comp-instruction').value.trim(),
      })
      $('comp-label').value = ''; $('comp-instruction').value = ''; $('comp-add-form').hidden = true
      await loadDesignSystems(); loadUnifiedAssets()
      toast('✅ 已保存到资产库，可在活体预览与画布点选中直接使用')
    } catch (err) { toast(err.message, true) }
  })

  $('toggle-gh-discover').onclick = () => { closeMoreMenu(); $('gh-discover-box').hidden = !$('gh-discover-box').hidden }
  $('gh-discover-close').onclick = () => { $('gh-discover-box').hidden = true }
  $('gh-search-btn').onclick = async () => {
    const stop = startTimer($('gh-search-btn'), '搜索中')
    try {
      const res = await api('studio.guidelines.discoverGithub', { query: $('gh-query-input').value.trim() })
      const box = $('gh-results-list'); box.replaceChildren()
      if (!res.repos?.length) { el('div', '未搜到相关仓库，换个关键词试试。', box, 'muted'); return }
      for (const r of res.repos) {
        const row = el('div', '', box, 'draft-row')
        const info = el('div', '', row); info.style.flex = '1'
        el('strong', `${r.fullName} (★ ${r.stars})`, info)
        el('div', r.description, info, 'muted')
        const imp = el('button', '✨ 提炼入库', row, 'btn sm primary')
        imp.type = 'button'
        imp.onclick = async () => {
          const s2 = startTimer(imp, '提炼中')
          try { await api('studio.guidelines.ingestGithub', { fullName: r.fullName, alwaysOn: false }); await loadDesignSystems(); loadUnifiedAssets(); toast(`✅ 已从 ${r.fullName} 提炼规范入库`) }
          catch (err) { toast(err.message, true) }
          finally { s2() }
        }
      }
    } catch (err) { toast(err.message, true) }
    finally { stop() }
  }

  // v2.4 Assets Lifecycle Admin Drawer (Backup / Restore / Export / Import / Clear)
  async function loadBackupsList() {
    const box = $('admin-backups-list'); if (!box) return
    try {
      const res = await api('studio.assetsAdmin.listBackups')
      box.replaceChildren()
      if (!res.backups?.length) { el('div', '暂无历史快照，点击「立即备份快照」创建第一份备份。', box, 'muted'); return }
      for (const b of res.backups) {
        const row = el('div', '', box, 'backup-row')
        const info = el('div', '', row)
        el('strong', `${b.label || '快照'} · ${b.filename}`, info)
        const c = b.counts || {}
        el('div', `${b.createdAt ? new Date(b.createdAt).toLocaleString() : ''} · 主题 ${c.themes || 0} / 组件 ${c.components || 0} / 视觉特效 ${c.visualEffects || 0} / 规范 ${c.guidelines || 0} / 范式 ${c.paradigms || 0}`, info, 'muted')
        const btn = el('button', '♻️ 恢复此快照', row, 'btn sm')
        btn.type = 'button'
        btn.onclick = async () => {
          if (!confirm(`确定恢复快照「${b.filename}」？恢复前会自动备份当前状态。`)) return
          const stop = startTimer(btn, '恢复中')
          try {
            await api('studio.assetsAdmin.restore', { filename: b.filename })
            await loadDesignSystems(); await loadUnifiedAssets(); await loadBackupsList()
            toast('✅ 已恢复资产快照')
          } catch (err) { toast(err.message, true) }
          finally { stop() }
        }
      }
    } catch (err) { toast(err.message, true) }
  }
  $('toggle-assets-admin').onclick = () => {
    $('assets-admin-drawer').hidden = !$('assets-admin-drawer').hidden
    if (!$('assets-admin-drawer').hidden) loadBackupsList()
  }
  $('assets-admin-close').onclick = () => { $('assets-admin-drawer').hidden = true }
  $('admin-backup-btn').onclick = async () => {
    const stop = startTimer($('admin-backup-btn'), '备份中')
    try {
      const r = await api('studio.assetsAdmin.backup', { label: '手动快照' })
      await loadBackupsList()
      toast(`✅ 已创建快照：${r.filename}`)
    } catch (err) { toast(err.message, true) }
    finally { stop() }
  }
  $('admin-export-btn').onclick = async () => {
    try {
      const res = await api('studio.assetsAdmin.export')
      downloadText(JSON.stringify(res.bundle || res, null, 2), `dsh-assets-bundle-${new Date().toISOString().slice(0, 10)}.json`, 'application/json;charset=utf-8')
      toast('✅ 已导出资产包 JSON')
    } catch (err) { toast(err.message, true) }
  }
  $('admin-import-file').addEventListener('change', async (e) => {
    const file = e.target.files?.[0]; if (!file) return
    try {
      const text = await file.text()
      const parsed = JSON.parse(text)
      const bundle = parsed?.bundle || parsed
      const r = await api('studio.assetsAdmin.import', { bundle, mode: 'merge' })
      await loadDesignSystems(); await loadUnifiedAssets(); await loadBackupsList()
      toast(`✅ 导入成功（已自动备份 ${r.safetyBackup}）`)
    } catch (err) { toast('导入失败：' + err.message, true) }
    finally { e.target.value = '' }
  })
  $('admin-clear-btn').onclick = async () => {
    if (!confirm('确定清空全部自定义资产？（清空前会自动创建安全备份，内置种子资产不受影响）')) return
    const stop = startTimer($('admin-clear-btn'), '清空中')
    try {
      const r = await api('studio.assetsAdmin.clearCustom', { resetAlwaysOn: false })
      await loadDesignSystems(); await loadUnifiedAssets(); await loadBackupsList()
      toast(`✅ 已清空自定义资产（已自动备份 ${r.safetyBackup}）`)
    } catch (err) { toast(err.message, true) }
    finally { stop() }
  }

  // v2.4 Design Paradigm / Skill Import Drawer
  $('toggle-paradigm-add').onclick = () => { closeMoreMenu(); $('paradigm-add-drawer').hidden = !$('paradigm-add-drawer').hidden }
  $('paradigm-add-close').onclick = () => { $('paradigm-add-drawer').hidden = true }
  $('paradigm-gh-import-btn').onclick = async () => {
    const url = $('paradigm-gh-url').value.trim()
    if (!url) { toast('请先粘贴 GitHub 仓库或 SKILL.md 链接', true); return }
    const stop = startTimer($('paradigm-gh-import-btn'), '导入中')
    try {
      const saved = await api('studio.paradigms.importGithub', { url, role: $('paradigm-gh-role').value })
      $('paradigm-gh-url').value = ''
      await loadDesignSystems(); await loadUnifiedAssets()
      toast(`✅ 已从 GitHub 导入 Skill「${saved.name}」`)
    } catch (err) { toast(err.message, true) }
    finally { stop() }
  }
  $('paradigm-scan-btn').onclick = async () => {
    const stop = startTimer($('paradigm-scan-btn'), '扫描中')
    try {
      const res = await api('studio.paradigms.scanLocal')
      const box = $('paradigm-scan-list'); box.replaceChildren()
      const items = res.skills || []
      if (!items.length) { el('div', '未在本机常用目录发现 SKILL.md，可直接上传 .md 或粘贴正文创建。', box, 'muted'); return }
      for (const c of items) {
        const row = el('div', '', box, 'backup-row')
        const info = el('div', '', row)
        el('strong', `${c.name} [${(c.suggestedRole || 'all').toUpperCase()}]`, info)
        el('div', `${c.description || c.path}`, info, 'muted')
        const btn = el('button', '✨ 导入为范式', row, 'btn sm primary')
        btn.type = 'button'
        btn.onclick = async () => {
          try {
            await api('studio.paradigms.save', { role: c.suggestedRole || 'all', name: c.name, summary: c.description, skillBody: c.preview, source: { kind: 'local-skill', path: c.path } })
            await loadDesignSystems(); await loadUnifiedAssets()
            toast(`✅ 已导入范式「${c.name}」`)
          } catch (err) { toast(err.message, true) }
        }
      }
    } catch (err) { toast(err.message, true) }
    finally { stop() }
  }
  $('paradigm-md-file').addEventListener('change', async (e) => {
    const file = e.target.files?.[0]; if (!file) return
    try {
      const text = await file.text()
      if (!$('paradigm-name').value.trim()) $('paradigm-name').value = file.name.replace(/\.md$/i, '')
      $('paradigm-body').value = text
      toast(`已载入 ${file.name}，确认后点保存即可`)
    } catch (err) { toast(err.message, true) }
    finally { e.target.value = '' }
  })
  $('paradigm-manual-form').addEventListener('submit', async (e) => {
    e.preventDefault()
    try {
      await api('studio.paradigms.save', {
        role: $('paradigm-role').value || 'pm',
        name: $('paradigm-name').value.trim(),
        enTerm: $('paradigm-enterm').value.trim() || undefined,
        summary: $('paradigm-summary').value.trim() || undefined,
        skillBody: $('paradigm-body').value.trim(),
        source: { kind: 'manual' },
      })
      $('paradigm-name').value = ''; $('paradigm-enterm').value = ''; $('paradigm-summary').value = ''; $('paradigm-body').value = ''
      $('paradigm-add-drawer').hidden = true
      await loadDesignSystems(); await loadUnifiedAssets()
      toast('✅ 已保存为设计范式，可在 UI 设计页挂载为 L0 最高优先级规范')
    } catch (err) { toast(err.message, true) }
  })

  // v2.4 Unified 5-Dim Live Draft Review & Per-Draft AI Refinement
  function renderPendingDrafts() {
    const d = state.pendingDrafts
    if (!d) { $('asset-drafts-box').hidden = true; return }
    $('asset-drafts-box').hidden = false
    const drafts = d.drafts || []
    $('asset-drafts-summary').textContent = `🤖 AI 5 维拆解结果（共 ${drafts.length} 项）：${d.summary || ''}`
    const list = $('asset-drafts-list'); list.replaceChildren()
    if (!drafts.length) { el('div', '未拆解出有效资产草稿，请换一段更具体的素材。', list, 'muted'); return }

    const kindOptions = [
      ['theme', '🎨 UI 主题'],
      ['component-variant', '🧩 组件变种'],
      ['composite-component', '🧱 组合组件'],
      ['visual-effect', '✨ 视觉效果'],
      ['guideline', '💡 设计规范'],
    ]

    for (const draft of drafts) {
      const card = el('div', '', list, 'draft-card-v24')

      // Left: Live isolated preview iframe or swatch/principles preview
      const prevPane = el('div', '', card, 'draft-preview-pane')
      const hasCode = draft.kind === 'component-variant' || draft.kind === 'composite-component' || draft.kind === 'visual-effect'
      let iframeEl = null
      if (hasCode) {
        iframeEl = el('iframe', '', prevPane)
        iframeEl.setAttribute('sandbox', 'allow-scripts')
        iframeEl.src = `/kb-app/v2-draft-preview?id=${encodeURIComponent(draft.draftId)}&theme=${encodeURIComponent(state.compPreviewTheme)}&t=${Date.now()}`
      } else {
        const ph = el('div', '', prevPane, 'draft-preview-placeholder')
        if (draft.kind === 'theme' && draft.tokens) {
          const tk = draft.tokens
          el('div', `🎨 主色 ${tk.primary || '-'} · 背景 ${tk.bg || '-'}`, ph)
          el('div', `圆角 ${tk.radiusCard || '12px'} · 平台 ${draft.platform || 'web'}`, ph)
        } else {
          el('div', `💡 ${(draft.principles || []).slice(0, 3).join('；') || draft.summary}`, ph)
        }
      }

      // Right: Editable metadata + dedup resolution + per-draft AI refine
      const editPane = el('div', '', card, 'draft-edit-pane')
      const head = el('div', '', editPane, 'draft-head-row')
      const cb = document.createElement('input'); cb.type = 'checkbox'; cb.checked = draft.selected !== false
      cb.onchange = () => { draft.selected = cb.checked }
      head.appendChild(cb)

      const kindSel = document.createElement('select')
      for (const [val, lbl] of kindOptions) kindSel.add(new Option(lbl, val))
      kindSel.value = draft.kind
      kindSel.onchange = () => { draft.kind = kindSel.value }
      head.appendChild(kindSel)

      const nameIn = document.createElement('input'); nameIn.type = 'text'; nameIn.value = draft.name || ''; nameIn.placeholder = '资产名称'; nameIn.style.flex = '1'
      nameIn.oninput = () => { draft.name = nameIn.value }
      head.appendChild(nameIn)

      const enIn = document.createElement('input'); enIn.type = 'text'; enIn.value = draft.enTerm || ''; enIn.placeholder = '英文专有名词'; enIn.style.width = '150px'
      enIn.oninput = () => { draft.enTerm = enIn.value }
      head.appendChild(enIn)

      el('div', draft.summary || '', editPane, 'muted')

      if (draft.duplicateMatch) {
        const dupRow = el('div', '', editPane, 'draft-head-row')
        el('span', `⚠️ 与已有「${draft.duplicateMatch.existingName}」相似（${draft.duplicateMatch.reason}）`, dupRow, 'dup-badge')
        const resSel = document.createElement('select')
        resSel.add(new Option('新增为独立项', 'create'))
        resSel.add(new Option('覆盖更新已有项', 'merge'))
        resSel.add(new Option('跳过此项', 'skip'))
        resSel.value = draft.resolution || 'create'
        resSel.onchange = () => { draft.resolution = resSel.value }
        dupRow.appendChild(resSel)
      }

      const refineRow = el('div', '', editPane, 'draft-refine-row')
      const refIn = document.createElement('input'); refIn.type = 'text'; refIn.placeholder = '一句话 AI 微调此草稿（如：改成玻璃拟态渐变青色光束）…'
      const refBtn = el('button', '✨ AI 微调', refineRow, 'btn sm')
      refBtn.type = 'button'
      refineRow.appendChild(refIn); refineRow.appendChild(refBtn)
      refBtn.onclick = async () => {
        const instruction = refIn.value.trim(); if (!instruction) return
        const stop = startTimer(refBtn, '微调中')
        try {
          const updated = await api('studio.assets.refineDraft', { draftId: draft.draftId, instruction, draft })
          Object.assign(draft, updated)
          renderPendingDrafts()
          toast(`✅ 已微调「${draft.name}」`)
        } catch (err) { toast(err.message, true) }
        finally { stop() }
      }
    }
  }

  async function runAssetClassify(sourceKind, payload, btn) {
    const stop = startTimer(btn, 'AI 5 维拆解中')
    try {
      state.pendingDraftSourceKind = sourceKind
      state.pendingDrafts = await api('studio.assets.analyze', { sourceKind, ...payload })
      renderPendingDrafts()
      toast(`✅ AI 已拆解出 ${(state.pendingDrafts.drafts || []).length} 项资产草稿，可预览、微调后确认入库`)
    } catch (err) { toast(err.message, true) }
    finally { stop() }
  }

  $('vid-classify-btn').onclick = () => runAssetClassify('video', {
    inputText: $('vid-url').value.trim() || undefined,
    localVideoPath: $('vid-local').value.trim() || undefined,
    transcript: $('vid-transcript').value.trim() || undefined,
    analysisMode: $('vid-mode').value,
  }, $('vid-classify-btn'))

  $('img-classify-form').addEventListener('submit', async (e) => {
    e.preventDefault()
    const files = Array.from($('img-classify-file').files || []).slice(0, 4)
    if (!files.length) return
    const imagesBase64 = await Promise.all(files.map(f => new Promise((res, rej) => {
      const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(new Error('读取失败')); r.readAsDataURL(f)
    })))
    await runAssetClassify('image', {
      imageBase64: imagesBase64[0],
      imagesBase64,
      inputText: $('img-classify-name').value.trim() || files.map(f => f.name).join(', '),
    }, $('img-classify-btn'))
  })

  $('web-ingest-form').addEventListener('submit', (e) => {
    e.preventDefault()
    runAssetClassify('url', { inputText: $('web-url-input').value.trim() }, $('web-classify-btn'))
  })

  $('text-ingest-form').addEventListener('submit', (e) => {
    e.preventDefault()
    runAssetClassify('text', { inputText: $('text-note-input').value.trim() }, $('text-classify-btn'))
  })

  $('asset-drafts-cancel').onclick = () => { state.pendingDrafts = null; $('asset-drafts-box').hidden = true }
  $('asset-drafts-commit').onclick = async () => {
    if (!state.pendingDrafts) return
    const stop = startTimer($('asset-drafts-commit'), '入库中')
    try {
      const res = await api('studio.assets.commit', {
        drafts: state.pendingDrafts.drafts || [],
        summary: state.pendingDrafts.summary,
        sourceKind: state.pendingDraftSourceKind,
      })
      state.pendingDrafts = null; $('asset-drafts-box').hidden = true
      await loadDesignSystems(); loadUnifiedAssets()
      toast(`✅ 入库完成：主题 ${res.savedThemes} · 组件 ${res.savedComponents} · 视觉特效 ${res.savedVisualEffects} · 规范 ${res.savedGuidelines}${res.skipped ? ` · 跳过 ${res.skipped}` : ''}`)
    } catch (err) { toast(err.message, true) }
    finally { stop() }
  }

  $('toggle-add-material').onclick = () => {
    $('add-material-drawer').hidden = !$('add-material-drawer').hidden
    if (!$('add-material-drawer').hidden) loadAndroidDevices()
  }
  document.querySelectorAll('[data-add-tab]').forEach(btn => btn.addEventListener('click', () => {
    const tab = btn.dataset.addTab
    document.querySelectorAll('[data-add-tab]').forEach(b => b.classList.toggle('active', b === btn))
    document.querySelectorAll('[data-add-panel]').forEach(p => { p.hidden = p.dataset.addPanel !== tab })
  }))
  $('video-v2-form').addEventListener('submit', async (e) => {
    e.preventDefault(); const stop = startTimer($('vid-submit'), '解析中')
    try {
      const res = await api('studio.video.analyzeV2', { url: $('vid-url').value.trim() || undefined, localVideoPath: $('vid-local').value.trim() || undefined, analysisMode: $('vid-mode').value, domain: $('vid-domain').value, transcript: $('vid-transcript').value.trim() || undefined, scope: state.project ? 'project' : 'global' })
      $('vid-result-meta').textContent = `✅ 已入库：${res.title}（抽取 ${res.keyframeCount} 帧 · ${res.usedScrcpyFallback ? '安卓清屏录屏' : '直连解析'}）`
      $('vid-url').value = ''; $('vid-transcript').value = ''; await loadKnowledge()
    } catch (err) { toast(err.message, true) }
    finally { stop() }
  })

  async function loadKnowledge(query = '') {
    try {
      const res = query.trim() ? await api('studio.knowledge.hybridQuery', { intent: query.trim(), k: 15 }) : await api('cards', {})
      const items = res.hits || [], list = $('kb-list'); list.replaceChildren()
      if (!items.length) { el('div', '还没有灵感素材，点右上角「+ 添加灵感」试试。', list, 'muted'); return }
      for (const item of items) {
        const card = el('div', '', list, 'note-card')
        el('strong', item.title || item.ref?.id, card)
        el('p', item.intent || '', card)
        const pinned = state.pinnedCards.some(p => p.id === item.ref.id)
        const b = el('button', pinned ? '已加入创作 ✓' : '+ 用于创作', card, 'btn sm')
        b.type = 'button'
        b.onclick = () => {
          if (state.pinnedCards.some(p => p.id === item.ref.id)) state.pinnedCards = state.pinnedCards.filter(p => p.id !== item.ref.id)
          else state.pinnedCards.push({ id: item.ref.id, title: item.title || item.ref.id })
          renderPinnedChips(); loadKnowledge($('kb-search-input').value)
        }
      }
    } catch (err) { toast(err.message, true) }
  }
  $('kb-search-btn').onclick = () => loadKnowledge($('kb-search-input').value)

  async function loadSettings() {
    try {
      const s = await api('studio.settings.get'); state.settings = s
      $('settings-rev-pill').textContent = `v${s.revision}`
      const p = s.providers || {}
      $('slot-text-backend').value = p.text?.backend || 'dsh-llm'; $('slot-text-model').value = p.text?.model || s.text?.model || ''; $('slot-text-url').value = p.text?.baseUrl || ''; $('slot-text-env').value = p.text?.apiKeyEnv || ''
      $('slot-vision-backend').value = p.vision?.backend || 'dsh-llm'; $('slot-vision-model').value = p.vision?.model || ''; $('slot-vision-url').value = p.vision?.baseUrl || ''; $('slot-vision-env').value = p.vision?.apiKeyEnv || ''
      $('slot-code-backend').value = p.code?.backend || 'dsh-llm'; $('slot-code-model').value = p.code?.model || s.text?.model || ''; $('slot-code-url').value = p.code?.baseUrl || ''; $('slot-code-env').value = p.code?.apiKeyEnv || ''
      $('slot-emb-backend').value = p.embedding?.backend || 'local-hash'; $('slot-video-mode').value = s.media?.defaultAnalysisMode || 'auto'
    } catch {}
  }
  $('v2-settings-form').addEventListener('submit', async (e) => {
    e.preventDefault(); if (!state.settings) return
    try {
      state.settings = await api('studio.settings.save', {
        expectedRevision: state.settings.revision,
        patch: {
          providers: {
            text: { backend: $('slot-text-backend').value, model: $('slot-text-model').value.trim(), baseUrl: $('slot-text-url').value.trim(), apiKeyEnv: $('slot-text-env').value.trim() },
            vision: { backend: $('slot-vision-backend').value, model: $('slot-vision-model').value.trim(), baseUrl: $('slot-vision-url').value.trim(), apiKeyEnv: $('slot-vision-env').value.trim() },
            code: { backend: $('slot-code-backend').value, model: $('slot-code-model').value.trim(), baseUrl: $('slot-code-url').value.trim(), apiKeyEnv: $('slot-code-env').value.trim() },
            embedding: { backend: $('slot-emb-backend').value },
          },
          media: { defaultAnalysisMode: $('slot-video-mode').value },
        },
      })
      toast('✅ 配置已保存')
    } catch (err) { toast(err.message, true) }
  })
  document.querySelectorAll('[data-probe-slot]').forEach(btn => btn.addEventListener('click', async () => {
    $('probe-summary').textContent = '测试中…'
    try { const r = await api('studio.settings.probeSlot', { slot: btn.dataset.probeSlot }); $('probe-summary').textContent = `${r.ok ? '✅' : '⚠️'} ${r.message} (${r.latencyMs}ms)` }
    catch (err) { $('probe-summary').textContent = '⚠️ ' + err.message }
  }))

  async function reattachRunningJobs() {
    const specs = [
      { kind: 'prd', panelId: 'pm-job-panel', btn: $('pm-gen-prd-btn'), label: '后台生成 PRD', onDone: async (rec) => { if (!rec) return; state.activePrd = rec; await loadProjectsSelect(); await refreshArtifacts(); showPmResult(); toast('✅ 后台 PRD 已生成') } },
      { kind: 'ui-design', panelId: 'ui-job-panel', btn: $('ui-gen-btn'), label: '后台生成 UI 稿', onDone: async (rec) => { if (!rec) return; state.activeUi = rec; state.activeUiVariantId = rec.finalizedVariantId || rec.revisions.at(-1)?.variants?.[0]?.id; await refreshArtifacts(); showUiResult(); toast('✅ 后台 UI 设计稿已生成') } },
      { kind: 'prototype', panelId: 'fe-job-panel', btn: $('fe-gen-btn'), label: '后台生成 DEMO', onDone: async (rec) => { if (!rec) return; state.activeProto = rec; state.feTab = 'preview'; await refreshArtifacts(); showFeResult(); toast('✅ 后台交互 DEMO 已生成') } },
    ]
    for (const s of specs) {
      try {
        const res = await api('studio.v2.jobStatus', { kind: s.kind })
        if (res?.job && res.job.status === 'running') {
          watchBackgroundJob({ panelId: s.panelId, jobId: res.job.jobId, btn: s.btn, baseLabel: s.label, onDone: s.onDone })
        }
      } catch {}
    }
  }

  loadProjectsSelect(); loadDesignSystems(); refreshArtifacts(); reattachRunningJobs()
})()
