/**
 * Zero-dependency offline Mermaid flowchart (TD/LR) -> crisp adaptive SVG renderer.
 * Works under strict CSP (`script-src 'self'`) and adapts to DSH dark/light CSS variables.
 */
(() => {
  const SVG_NS = 'http://www.w3.org/2000/svg'

  function svgEl(tag, attrs = {}, parent) {
    const el = document.createElementNS(SVG_NS, tag)
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v))
    if (parent) parent.appendChild(el)
    return el
  }

  function parseNodeToken(raw) {
    const s = raw.trim()
    const m = /^([A-Za-z0-9_-]+)\s*(?:(\(\[|\[\[|\(\(|\(\s*|\[\s*|\{\s*)([\s\S]*?)(?:\]\)|\]\]|\)\)|\)|\]|\}))?$/.exec(s)
    if (!m) return { id: s.replace(/[^A-Za-z0-9_-]/g, '_') || 'n', label: s, shape: 'rect' }
    const id = m[1]
    const open = m[2] || ''
    const label = (m[3] || id).replace(/^["']|["']$/g, '').trim()
    const shape = open.startsWith('{') ? 'diamond' : open.startsWith('(') ? 'pill' : 'rect'
    return { id, label, shape }
  }

  function parseFlowchart(code) {
    const lines = String(code || '').replace(/\r/g, '').split('\n')
    let dir = 'TD'
    const nodes = new Map()
    const edges = []

    const upsert = (token) => {
      const parsed = parseNodeToken(token)
      const prev = nodes.get(parsed.id)
      if (!prev || (prev.label === prev.id && parsed.label !== parsed.id)) {
        nodes.set(parsed.id, { ...prev, ...parsed })
      }
      return parsed.id
    }

    for (const rawLine of lines) {
      const line = rawLine.trim()
      if (!line || line.startsWith('%%') || line.startsWith('subgraph') || line === 'end' || line.startsWith('style ') || line.startsWith('classDef ')) continue
      const header = /^(?:flowchart|graph)\s+(TD|TB|LR|RL)\b/i.exec(line)
      if (header) {
        const d = header[1].toUpperCase()
        dir = (d === 'LR' || d === 'RL') ? 'LR' : 'TD'
        continue
      }

      // Split chained arrows: A --> B -->|yes| C
      const arrowRe = /\s*(?:--+[->]|==+>|\.-+>)\s*(?:\|([^|]*)\|\s*)?/g
      let match
      let lastEnd = 0
      const segments = []
      const labels = []
      while ((match = arrowRe.exec(line)) !== null) {
        segments.push(line.slice(lastEnd, match.index).trim())
        labels.push((match[1] || '').trim())
        lastEnd = match.index + match[0].length
      }
      if (segments.length > 0) {
        segments.push(line.slice(lastEnd).trim())
        for (let i = 0; i < segments.length - 1; i++) {
          if (!segments[i] || !segments[i + 1]) continue
          const from = upsert(segments[i])
          const to = upsert(segments[i + 1])
          edges.push({ from, to, label: labels[i] || '' })
        }
      } else if (/^[A-Za-z0-9_-]+\s*[\[\(\{]/.test(line)) {
        upsert(line)
      }
    }
    return { dir, nodes: [...nodes.values()], edges }
  }

  function renderFlowchartSvg(code) {
    const { dir, nodes, edges } = parseFlowchart(code)
    if (!nodes.length) return null

    // Layered topological placement (BFS from in-degree 0)
    const inDeg = new Map(nodes.map(n => [n.id, 0]))
    const adj = new Map(nodes.map(n => [n.id, []]))
    for (const e of edges) {
      if (adj.has(e.from) && inDeg.has(e.to)) {
        adj.get(e.from).push(e.to)
        inDeg.set(e.to, (inDeg.get(e.to) || 0) + 1)
      }
    }

    const level = new Map()
    const queue = nodes.filter(n => (inDeg.get(n.id) || 0) === 0).map(n => n.id)
    if (!queue.length) queue.push(nodes[0].id)
    for (const id of queue) level.set(id, 0)

    const visited = new Set(queue)
    while (queue.length) {
      const cur = queue.shift()
      const lv = level.get(cur) || 0
      for (const nxt of adj.get(cur) || []) {
        if (!visited.has(nxt)) {
          visited.add(nxt)
          level.set(nxt, lv + 1)
          queue.push(nxt)
        }
      }
    }
    for (const n of nodes) {
      if (!level.has(n.id)) level.set(n.id, 0)
    }

    const layers = []
    for (const n of nodes) {
      const lv = level.get(n.id) || 0
      if (!layers[lv]) layers[lv] = []
      layers[lv].push(n)
    }

    const nodeW = 184, nodeH = 48, gapX = 48, gapY = 64, pad = 28
    const pos = new Map()
    let maxW = 0, maxH = 0

    if (dir === 'TD') {
      const maxCols = Math.max(...layers.map(l => (l ? l.length : 1)))
      const totalW = Math.max(420, maxCols * nodeW + (maxCols - 1) * gapX + pad * 2)
      layers.forEach((layer, rowIdx) => {
        if (!layer) return
        const rowW = layer.length * nodeW + (layer.length - 1) * gapX
        const startX = (totalW - rowW) / 2
        layer.forEach((n, colIdx) => {
          const x = startX + colIdx * (nodeW + gapX)
          const y = pad + rowIdx * (nodeH + gapY)
          pos.set(n.id, { x, y, cx: x + nodeW / 2, cy: y + nodeH / 2, w: nodeW, h: nodeH, node: n })
          maxW = Math.max(maxW, x + nodeW + pad)
          maxH = Math.max(maxH, y + nodeH + pad)
        })
      })
    } else {
      const maxRows = Math.max(...layers.map(l => (l ? l.length : 1)))
      const totalH = Math.max(200, maxRows * nodeH + (maxRows - 1) * gapY + pad * 2)
      layers.forEach((layer, colIdx) => {
        if (!layer) return
        const colH = layer.length * nodeH + (layer.length - 1) * gapY
        const startY = (totalH - colH) / 2
        layer.forEach((n, rowIdx) => {
          const x = pad + colIdx * (nodeW + 136)
          const y = startY + rowIdx * (nodeH + gapY)
          pos.set(n.id, { x, y, cx: x + nodeW / 2, cy: y + nodeH / 2, w: nodeW, h: nodeH, node: n })
          maxW = Math.max(maxW, x + nodeW + pad)
          maxH = Math.max(maxH, y + nodeH + pad)
        })
      })
    }

    const svg = svgEl('svg', {
      viewBox: `0 0 ${Math.ceil(maxW)} ${Math.ceil(maxH)}`,
      width: '100%',
      style: `max-width:${Math.ceil(maxW)}px;height:auto;display:block;margin:8px auto;`,
      class: 'ks-flowchart-svg',
    })

    const defs = svgEl('defs', {}, svg)
    const marker = svgEl('marker', {
      id: 'ks-arrow', viewBox: '0 0 10 10', refX: '8', refY: '5',
      markerWidth: '6', markerHeight: '6', orient: 'auto-start-reverse',
    }, defs)
    svgEl('path', { d: 'M 0 1 L 10 5 L 0 9 z', fill: 'var(--text-muted, #6b7280)' }, marker)

    // Draw edges
    for (const e of edges) {
      const a = pos.get(e.from), b = pos.get(e.to)
      if (!a || !b) continue
      let x1, y1, x2, y2, d
      if (dir === 'TD') {
        if (b.cy > a.cy) {
          x1 = a.cx; y1 = a.y + a.h; x2 = b.cx; y2 = b.y
          const midY = (y1 + y2) / 2
          d = `M ${x1} ${y1} C ${x1} ${midY}, ${x2} ${midY}, ${x2} ${y2}`
        } else {
          x1 = a.x + a.w; y1 = a.cy; x2 = b.x + b.w; y2 = b.cy
          const loopX = Math.max(x1, x2) + 28
          d = `M ${x1} ${y1} C ${loopX} ${y1}, ${loopX} ${y2}, ${x2} ${y2}`
        }
      } else {
        x1 = a.x + a.w; y1 = a.cy; x2 = b.x; y2 = b.cy
        const midX = (x1 + x2) / 2
        d = `M ${x1} ${y1} C ${midX} ${y1}, ${midX} ${y2}, ${x2} ${y2}`
      }
      svgEl('path', {
        d, fill: 'none', stroke: 'var(--text-muted, #6b7280)', 'stroke-width': '1.5',
        'marker-end': 'url(#ks-arrow)', opacity: '0.85',
      }, svg)
      if (e.label) {
        const lx = (x1 + x2) / 2, ly = (y1 + y2) / 2 - 4
        const lw = Math.min(120, Math.max(28, e.label.length * 11 + 10))
        svgEl('rect', {
          x: lx - lw / 2, y: ly - 10, width: lw, height: 18, rx: 4,
          fill: 'var(--surface, #fff)', stroke: 'var(--border, #e5e7eb)', 'stroke-width': '1',
        }, svg)
        const txt = svgEl('text', {
          x: lx, y: ly + 3, 'text-anchor': 'middle', 'font-size': '11',
          fill: 'var(--text-muted, #6b7280)',
        }, svg)
        txt.textContent = e.label.slice(0, 12)
      }
    }

    // Draw nodes
    for (const p of pos.values()) {
      const g = svgEl('g', {}, svg)
      const isDiamond = p.node.shape === 'diamond'
      if (isDiamond) {
        const pts = `${p.cx},${p.y - 4} ${p.x + p.w + 6},${p.cy} ${p.cx},${p.y + p.h + 4} ${p.x - 6},${p.cy}`
        svgEl('polygon', {
          points: pts,
          fill: 'var(--accent-soft, #eff6ff)',
          stroke: 'var(--accent, #2563eb)',
          'stroke-width': '1.5',
        }, g)
      } else {
        svgEl('rect', {
          x: p.x, y: p.y, width: p.w, height: p.h,
          rx: p.node.shape === 'pill' ? 22 : 8,
          fill: 'var(--surface, #fff)',
          stroke: 'var(--accent-border, var(--border-strong, #d1d5db))',
          'stroke-width': '1.5',
        }, g)
      }
      const label = p.node.label.length > 15 ? p.node.label.slice(0, 14) + '…' : p.node.label
      const txt = svgEl('text', {
        x: p.cx, y: p.cy + 4, 'text-anchor': 'middle',
        'font-size': '12.5', 'font-weight': '600',
        fill: 'var(--text, #111827)',
      }, g)
      txt.textContent = label
    }

    return svg
  }

  window.renderFlowchartSvg = renderFlowchartSvg
})()
