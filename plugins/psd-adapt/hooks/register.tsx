import { atom, read, update } from 'claude-code'
import type { Register } from 'claude-code'
import type { Box4, Kind, Option, Item, Job, Metrics, Row, SizeMetric } from '../types'

// PSD Adapt: the panel is a local web page (ui/index.html) served by scripts/server.pl on 127.0.0.1.
// This module holds the job, answers the page's actions, runs Photoshop, and wakes Claude when planning or review is needed.

const EMPTY: Job = { stage: 'inputs', psd: '', sizes: '', sizeSrc: {}, briefs: [], refFiles: [], refLink: '', dir: '', rows: [] }
const job = atom({ plugin: 'psd-adapt', key: 'job' } as const, EMPTY, { shape: 'job-2' })

export function parseSizes(s: string): { name: string; w: number; h: number }[] {
  const out: { name: string; w: number; h: number }[] = []
  for (const m of s.matchAll(/(\d{2,5})\s*[x×X*]\s*(\d{2,5})/g)) {
    const w = +m[1]!, h = +m[2]!, name = `${w}x${h}`
    if (!out.some(o => o.name === name)) out.push({ name, w, h })
  }
  return out
}

let HOME = ''
const app = () => `${HOME}/Library/Application Support/PSD Adapt`
const brandFile = (b: string) => `${app()}/Brand memory/${b.replace(/[^A-Za-z0-9 _&.-]+/g, '').trim().slice(0, 60) || 'Brand'}.md`
async function home($: any) { if (!HOME) HOME = (await run($, ['bash', '-c', 'echo "$HOME"'], undefined, 5000)).stdout.trim(); return HOME }
async function listBrands($: any): Promise<string[]> {
  const r = await run($, ['bash', '-c', 'cd "$1" 2>/dev/null && ls *.md 2>/dev/null', '_', `${app()}/Brand memory`], undefined, 10000)
  return r.stdout.split('\n').map((s: string) => s.trim().replace(/\.md$/, '')).filter(Boolean)
}
let web: { port: number; token: string } | null = null
let webStarting: Promise<{ port: number; token: string }> | null = null
let stopFlag = false
const run = ($: any, argv: string[], stdin?: string, timeoutMs = 600000) => $.process.run(argv, { stdin, timeoutMs })

// the only files the page server will hand to the panel: pictures this job made or the designer picked
function served(j: Job, m?: Record<string, unknown>): string[] {
  const out = [j.preview, ...j.rows.map(r => r.png), ...Object.values(j.layerInfo ?? {}).map(l => l.thumb)]
  if (m) for (const k of ['file', 'preview', 'video', 'sheet']) out.push(m[k] as string | undefined)
  return [...new Set(out.filter((p): p is string => typeof p === 'string' && p.startsWith('/')))]
}
async function pushState($: any) {
  if (!web) return
  const j = await read($, job)
  try { await $.http.fetch(`http://127.0.0.1:${web.port}/state?t=${web.token}`, { method: 'POST', body: JSON.stringify({ ...j, filesBase: `/file?t=${web.token}&p=`, _serve: served(j) }) }) } catch { /* page server gone */ }
}
async function set($: any, f: (x: Job) => Job) { await update($, job, f); await pushState($) }

// ---------- time and cost: Claude's cost comes from the session's own ledger ($.session.usage().cost.usd) ----------
const M0 = (): SizeMetric => ({ planMs: 0, planUsd: 0, buildMs: 0, reviewMs: 0, reviewUsd: 0, gen: 0 })
async function usdNow($: any): Promise<number | null> { try { const u = await $.session.usage(); return u.cost ? u.cost.usd : null } catch { return null } }
async function mark($: any) { const usd = await usdNow($); await update($, job, x => ({ ...x, metrics: { ...(x.metrics ?? { rows: {}, otherMs: 0, otherUsd: 0, costKnown: usd != null }), mark: { t: Date.now(), usd }, costKnown: usd != null } })) }
async function take($: any): Promise<{ ms: number; usd: number }> {
  const j = await read($, job), m = j.metrics?.mark, usd = await usdNow($), t = Date.now()
  const d = { ms: m ? t - m.t : 0, usd: m && m.usd != null && usd != null ? Math.max(0, usd - m.usd) : 0 }
  await update($, job, x => ({ ...x, metrics: { ...(x.metrics as Metrics), mark: { t, usd } } }))
  return d
}
async function addMetric($: any, names: string[], f: (m: SizeMetric, share: number) => SizeMetric) {
  if (!names.length) return
  await update($, job, x => { const mt: Metrics = x.metrics ?? { rows: {}, otherMs: 0, otherUsd: 0, costKnown: false }; const rows = { ...mt.rows }
    for (const n of names) rows[n] = f(rows[n] ?? M0(), 1 / names.length)
    return { ...x, metrics: { ...mt, rows } } })
}
async function wake($: any, text: string) { await $.prompt.submit({ text } as never) }
async function psRunning($: any) { const r = await run($, ['osascript', '-e', 'application id "com.adobe.Photoshop" is running'], undefined, 15000); return r.stdout.trim() === 'true' }

async function setPsd($: any, path: string) {
  const name = path.split('/').pop() || 'master.psd'
  const slug = name.replace(/\.ps[db]$/i, '').replace(/[^a-zA-Z0-9_-]+/g, '-').slice(0, 40)
  const stamp = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '')
  await home($)
  const work = `${app()}/work/${slug}-${stamp}`, defDir = `${HOME}/Downloads/PSD Adapt/${slug}-${stamp}`
  const mk = await run($, ['bash', '-c', 'mkdir -p "$1" && stat -f %z "$2"', '_', work, path], undefined, 30000)
  if (mk.exitCode !== 0) { await set($, x => ({ ...x, error: 'Could not create a working folder.' })); return }
  const mb = Math.round(Number(mk.stdout.trim() || 0) / 1048576)
  await set($, x => ({ ...x, psd: path, work, defDir, dir: x.out || defDir, files: {}, rows: [], brand: undefined, brandPath: undefined, brandSaved: undefined, error: undefined, master: { name, mb, reading: true } }))
  const root = $.plugin.root, params = `${work}/inventory.params.json`, inv = `${work}/inventory.json`, prev = `${work}/master-preview.png`
  await run($, ['bash', '-c', 'cat > "$1"', '_', params], JSON.stringify({ psd: path, out: inv, preview: prev }), 30000)
  const r = await run($, ['bash', `${root}/scripts/ps.sh`, `${root}/scripts/inventory.jsx`, params])
  let res: { ok?: boolean; error?: string; width?: number; height?: number; layerCount?: number; missingFonts?: string[] } = {}
  try { res = JSON.parse(r.stdout.trim()) } catch { res = { ok: false, error: (r.stderr || r.stdout).trim().slice(0, 200) } }
  if (!res.ok) { await set($, x => ({ ...x, master: { name, mb, error: 'Photoshop could not open this file. Is Photoshop installed?' } })); return }
  await set($, x => ({ ...x, inventory: inv, preview: prev, master: { name, mb, w: res.width, h: res.height, layers: res.layerCount, missingFonts: res.missingFonts ?? [] } }))
  void layerPictures($, path, work, inv).catch(() => {})
}
// The edit screen shows what each unit holds: its words, or a small picture cut as the master shows it.
async function layerPictures($: any, psd: string, work: string, inv: string) {
  invCache = null
  let units: (Lay & { name?: string })[] = []
  try { units = (JSON.parse((await run($, ['cat', inv], undefined, 30000)).stdout) as { units?: (Lay & { name?: string })[] }).units ?? [] } catch { return }
  const info: NonNullable<Job['layerInfo']> = {}
  for (const l of units) info[l.id] = { name: String(l.name ?? '').slice(0, 80), kind: l.kind, text: l.text ? String(l.text).slice(0, 200) : undefined }
  await set($, x => (x.psd === psd ? { ...x, layerInfo: info } : x))
  const ids = units.filter(l => l.kind !== 'text').map(l => l.id)
  if (!ids.length) return
  const params = `${work}/thumbs.params.json`
  await run($, ['bash', '-c', 'cat > "$1"', '_', params], JSON.stringify({ psd, ids, outDir: work, max: 160 }), 30000)
  const r = await run($, ['bash', `${$.plugin.root}/scripts/ps.sh`, `${$.plugin.root}/scripts/thumbs.jsx`, params], undefined, 300000)
  let res: { ok?: boolean; thumbs?: Record<string, string> } = {}
  try { res = JSON.parse(r.stdout.trim()) } catch { return }
  if (!res.ok || !res.thumbs) return
  await set($, x => (x.psd === psd ? { ...x, layerInfo: Object.fromEntries(Object.entries(x.layerInfo ?? info).map(([id, l]) => [id, { ...l, thumb: res.thumbs![id] }])) } : x))
}

type Built = { name: string; ok: boolean; png?: string; error?: string; texts?: unknown; filled?: string; checks?: string[] }
async function buildRows($: any, names: string[] | null): Promise<Built[]> {
  const cur: Job = await read($, job), root = $.plugin.root, out: Built[] = []
  stopFlag = false
  for (const row of cur.rows) {
    if (names ? !names.includes(row.name) : row.status === 'built') continue
    if (stopFlag) break
    await set($, x => ({ ...x, rows: x.rows.map(r => (r.name === row.name ? { ...r, status: 'building' as const, error: undefined } : r)) }))
    let base = (await read($, job)).files?.[row.name]
    if (!base) {
      const want = `${(cur.master?.name || 'master').replace(/\.ps[db]$/i, '').replace(/[\/:]+/g, '-')}_${row.name}`
      base = (await run($, ['bash', '-c', 'mkdir -p "$1/PSD" "$1/PNG" || exit 1; b="$2"; n=1; while [ -e "$1/PSD/$b.psd" ] || [ -e "$1/PNG/$b.png" ]; do n=$((n+1)); b="$2_$n"; done; echo "$b"', '_', cur.dir, want], undefined, 30000)).stdout.trim()
      if (!base) { out.push({ name: row.name, ok: false, error: 'Could not create the output folder.' }); continue }
      const b = base
      await update($, job, x => ({ ...x, files: { ...(x.files ?? {}), [row.name]: b } }))
    }
    const params = `${cur.work || cur.dir}/.build-${row.name}.json`
    const items = row.items.filter(i => !i.hidden)
    const layout = { name: row.name, w: row.w, h: row.h, fill: row.fill !== false, items: items.map(i => ({ key: i.key, ids: i.ids, box: i.box, fit: i.fit, align: i.align, role: i.role, keepEdges: i.keepEdges, text: i.text, attach: i.attach })) }
    await run($, ['bash', '-c', 'cat > "$1"', '_', params], JSON.stringify({ psd: cur.psd, outPng: `${cur.dir}/PNG/${base}.png`, outPsd: `${cur.dir}/PSD/${base}.psd`, layout }), 30000)
    const t0 = Date.now()
    const r = await run($, ['bash', `${root}/scripts/ps.sh`, `${root}/scripts/build.jsx`, params])
    const bms = Date.now() - t0
    let res: { ok?: boolean; png?: string; error?: string; texts?: Txt[]; filled?: string; items?: { key?: string; at: Box4 }[]; notes?: string[] } = {}
    try { res = JSON.parse(r.stdout.trim()) } catch { res = { ok: false, error: (r.stderr || r.stdout).trim().slice(0, 200) } }
    const inv = await inventory($, cur.inventory)
    const placed = (res.items ?? []).map(g => ({ it: items.find(i => i.key === g.key), box: g.at })).filter((p): p is { it: Item; box: Box4 } => !!p.it)
    const checks = res.ok ? [...layoutFacts(row, placed, inv, res.texts), ...(res.notes ?? []).filter(n => /extend|not found|outside|shrunk/.test(n))] : undefined
    out.push({ name: row.name, ok: !!res.ok, png: res.png, error: res.error, texts: res.texts, filled: res.filled, checks })
    await addMetric($, [row.name], m => ({ ...m, buildMs: m.buildMs + bms, gen: m.gen + (res.filled === 'generative' ? 1 : 0) }))
    await run($, ['rm', '-f', params], undefined, 30000)
    if (!res.ok && !(await psRunning($))) {
      await set($, x => ({ ...x, stage: 'buildError', psConnected: false, rows: x.rows.map(rr => (rr.name === row.name ? { ...rr, status: 'stopped' as const, error: 'Stopped before it finished' } : rr)) }))
      return out
    }
    await set($, x => ({ ...x, rows: x.rows.map(rr => (rr.name === row.name ? { ...rr, status: (res.ok ? 'built' : 'failed') as Row['status'], png: res.png, checks, error: res.ok ? undefined : plainError(res.error) } : rr)) }))
  }
  return out
}
function plainError(e?: string) {
  if (!e) return 'Photoshop could not build this size.'
  if (/font/i.test(e)) return 'A font in this size is not installed, so Photoshop could not set the text.'
  return 'Photoshop could not build this size.'
}

// ---------- layer kinds and layout options ----------
const KINDS: Kind[] = ['bg', 'photo', 'model', 'logo', 'headline', 'sub', 'body', 'claim', 'price', 'badge', 'cta', 'icons', 'foot', 'shape']
const OLD_KIND: Record<string, Kind> = { text: 'headline', button: 'cta', other: 'shape' }
function kindOf(k: unknown): Kind { const v = String(k ?? ''); return (KINDS as string[]).includes(v) ? (v as Kind) : OLD_KIND[v] ?? 'shape' }
const CONTENT: Kind[] = ['photo', 'model', 'logo', 'headline', 'sub', 'body', 'claim', 'price', 'badge', 'cta', 'icons', 'foot']
// the row's items are always its chosen layout: an edit writes into that layout too
// only well-formed blocks reach the panel and Photoshop (from Claude or from the panel's editor)
function cleanItems(items: Item[]): Item[] {
  return (Array.isArray(items) ? items : []).filter(it => it && Array.isArray(it.box) && it.box.length === 4).map((it, i) => ({ ...it, key: String(it.key || `i${i}`).slice(0, 40), kind: kindOf(it.kind), box: it.box.map(n => Math.max(-100000, Math.min(100000, Number(n) || 0))) as Item['box'], ids: (Array.isArray(it.ids) ? it.ids : []).map(Number).filter(Number.isFinite) }))
}
function withItems(r: Row, items: Item[]): Row {
  items = cleanItems(items)
  const k = r.choice ?? 0
  return { ...r, items, options: r.options?.map((o, i) => (i === k ? { ...o, items } : o)) }
}

// ---------- layout facts for the reviewer: measured from box maths, never a veto ----------
type Lay = { id: number; kind: string; bounds: number[]; fontSize?: number; text?: string }
let invCache: { path: string; W: number; H: number; by: Record<number, Lay> } | null = null
async function inventory($: any, path?: string) {
  if (!path) return null
  if (invCache?.path === path) return invCache
  try {
    const d = JSON.parse((await run($, ['cat', path], undefined, 30000)).stdout) as { width: number; height: number; layers?: Lay[]; units?: Lay[] }
    const by: Record<number, Lay> = {}
    for (const l of [...(d.layers ?? []), ...(d.units ?? [])]) by[l.id] = { ...by[l.id], ...l }
    invCache = { path, W: d.width, H: d.height, by }
    return invCache
  } catch { return null }
}
// where each planned item will really sit (contain/cover/align), from the master bounds of its layers
function plannedBoxes(row: Row, inv: NonNullable<typeof invCache>) {
  const out: { it: Item; box: Box4 }[] = []
  for (const it of row.items.filter(i => !i.hidden)) {
    let U: number[] | null = null
    for (const id of it.ids) { const l = inv.by[id]; if (!l?.bounds) continue
      let b = l.bounds; if (l.kind !== 'text') b = [Math.max(0, b[0]!), Math.max(0, b[1]!), Math.min(inv.W, b[2]!), Math.min(inv.H, b[3]!)]
      if (b[2]! - b[0]! < 1 || b[3]! - b[1]! < 1) continue
      U = U ? [Math.min(U[0]!, b[0]!), Math.min(U[1]!, b[1]!), Math.max(U[2]!, b[2]!), Math.max(U[3]!, b[3]!)] : [...b] }
    const [bx, by, bw, bh] = it.box
    if (!U || ['stretch', 'extend', 'keep'].includes(it.fit ?? '') || it.text) { out.push({ it, box: it.box }); continue }
    const uw = U[2]! - U[0]!, uh = U[3]! - U[1]!, f = it.fit ?? 'contain'
    const k = f === 'none' ? 1 : f === 'cover' ? Math.max(bw / uw, bh / uh) : Math.min(bw / uw, bh / uh)
    const nw = uw * k, nh = uh * k, al = it.align ?? 'center'
    let x = bx + (bw - nw) / 2, y = by + (bh - nh) / 2
    if (al.includes('left')) x = bx; if (al.includes('right')) x = bx + bw - nw; if (al.includes('top')) y = by; if (al.includes('bottom')) y = by + bh - nh
    out.push({ it, box: [Math.round(x), Math.round(y), Math.round(nw), Math.round(nh)] })
  }
  return out
}
type Txt = { id: number; text: string; sizePx: number }
function layoutFacts(row: Row, placed: { it: Item; box: Box4 }[], inv: typeof invCache, texts?: Txt[]): string[] {
  const f: string[] = [], W = row.w, H = row.h, short = Math.min(W, H), tight = Math.max(3, Math.round(short * 0.03))
  const nm = (it: Item) => `"${it.label || it.key}"`
  // a layer that covers the whole size (background, a texture or pattern over it) is backdrop, not a placed element
  const fg = placed.filter(p => p.it.role !== 'background' && p.it.kind !== 'bg' && p.it.fit !== 'cover')
  const ix = (a: Box4, b: Box4): [number, number] => [Math.max(0, Math.min(a[0] + a[2], b[0] + b[2]) - Math.max(a[0], b[0])), Math.max(0, Math.min(a[1] + a[3], b[1] + b[3]) - Math.max(a[1], b[1]))]
  const inside = (a: Box4, b: Box4) => a[0] >= b[0] && a[1] >= b[1] && a[0] + a[2] <= b[0] + b[2] && a[1] + a[3] <= b[1] + b[3]
  for (const { it, box: [x, y, w, h] } of fg) {
    const out = { left: -x, top: -y, right: x + w - W, bottom: y + h - H }, ke = it.keepEdges ?? []
    const cut = Object.entries(out).filter(([s, v]) => v > 0 && !ke.includes(s)).map(([s, v]) => `${s} ${Math.round(v)} px`)
    if (cut.length) f.push(`${nm(it)} goes past the canvas (${cut.join(', ')}): ${Math.round(100 * Math.max(0, Math.min(x + w, W) - Math.max(x, 0)) * Math.max(0, Math.min(y + h, H) - Math.max(y, 0)) / Math.max(1, w * h))}% of it shows.`)
    const gaps = { left: x, top: y, right: W - x - w, bottom: H - y - h }
    const near = Object.entries(gaps).filter(([s, v]) => v > 0 && v < tight && !ke.includes(s)).map(([s, v]) => `${s} ${Math.round(v)} px`)
    if (near.length && CONTENT.includes(it.kind)) f.push(`${nm(it)} is tight to the canvas edge (${near.join(', ')}).`)
  }
  for (let i = 0; i < fg.length; i++) for (let j = i + 1; j < fg.length; j++) {
    const a = fg[i]!, b = fg[j]!, [ow, oh] = ix(a.box, b.box)
    if (inside(a.box, b.box) || inside(b.box, a.box)) {
      const [o, n] = inside(a.box, b.box) ? [b, a] : [a, b]
      if (o.it.fit === 'extend' || o.it.kind === 'shape') {
        const pad = Math.min(n.box[0] - o.box[0], n.box[1] - o.box[1], o.box[0] + o.box[2] - n.box[0] - n.box[2], o.box[1] + o.box[3] - n.box[1] - n.box[3])
        if (pad < tight && CONTENT.includes(n.it.kind)) f.push(`${nm(n.it)} sits only ${Math.round(pad)} px inside ${nm(o.it)}.`)
      } else f.push(`${nm(n.it)} lies on top of ${nm(o.it)} (box inside box).`)
      continue
    }
    if (ow > 0 && oh > 0) f.push(`${nm(a.it)} and ${nm(b.it)} overlap by ${Math.round(ow)}x${Math.round(oh)} px (boxes; look whether the pixels touch).`)
    else {
      const gx = Math.max(b.box[0] - a.box[0] - a.box[2], a.box[0] - b.box[0] - b.box[2]), gy = Math.max(b.box[1] - a.box[1] - a.box[3], a.box[1] - b.box[1] - b.box[3]), g = Math.max(gx, gy)
      const content = (it: Item) => CONTENT.includes(it.kind)
      if (content(a.it) && content(b.it) && g < tight) f.push(`${nm(a.it)} and ${nm(b.it)} are only ${Math.round(g)} px apart.`)
    }
  }
  // stacked copy: the gap between a text and the next text below it, in px and in lines of the upper text (proximity)
  const tb = (texts ?? []).filter(t => Array.isArray((t as Txt & { box?: Box4 }).box)) as (Txt & { box: Box4 })[]
  for (const a of tb) {
    const below = tb.filter(b => b !== a && b.box[1] >= a.box[1] + a.box[3] - 2 && Math.min(a.box[0] + a.box[2], b.box[0] + b.box[2]) - Math.max(a.box[0], b.box[0]) > 0)
      .sort((x, y) => x.box[1] - y.box[1])[0]
    if (!below) continue
    const gap = below.box[1] - a.box[1] - a.box[3]
    const between = fg.some(p => CONTENT.includes(p.it.kind) && !['headline', 'sub', 'body', 'claim', 'foot'].includes(p.it.kind) && p.box[1] >= a.box[1] + a.box[3] - 2 && p.box[1] + p.box[3] <= below.box[1] + 2)
    f.push(`Gap from "${String(a.text).trim().slice(0, 20)}" down to "${String(below.text).trim().slice(0, 20)}": ${Math.round(gap)} px = ${(gap / Math.max(1, Math.min(a.sizePx, below.sizePx))).toFixed(1)}x the smaller text size${between ? ' (something sits between them)' : ''}.`)
  }
  if (inv && texts) for (const t of texts) { const m = inv.by[t.id]; if (!m?.fontSize) continue
    const r = (t.sizePx / short) / (m.fontSize / Math.min(inv.W, inv.H))
    f.push(`Text "${String(t.text).trim().slice(0, 30)}" is ${t.sizePx} px: ${r.toFixed(2)}x its share of the canvas in the master.`) }
  return f
}

async function buildAndReview($: any, names: string[] | null) {
  if (!(await psRunning($))) { await set($, x => ({ ...x, stage: 'buildError', psConnected: false })); return }
  await set($, x => ({ ...x, stage: 'building', psConnected: true, error: undefined, rows: x.rows.map(r => ({ ...r, reviewed: false })) }))
  const res = await buildRows($, names)
  const j = await read($, job)
  if (j.stage !== 'building') return
  if (stopFlag) { await set($, x => ({ ...x, stage: 'review' })); return }
  await set($, x => ({ ...x, stage: 'reviewing' }))
  await mark($)
  await wake($, `[psd-adapt] Photoshop built ${res.filter(r => r.ok).length} of ${res.length} sizes. Review them now: follow the psd-adapt:review skill (it gives the checks, the batches of 5, the fix rounds and when to call psd_adapt_done).`)
}

type Action = { action?: string; data?: Record<string, any> }
async function onPageAction($: any, a: Action) {
  const d = a.data ?? {}
  switch (a.action) {
    case 'ready': { await home($); const brands = await listBrands($); return set($, x => ({ ...x, brands })) }
    case 'pickPsd': {
      const r = await run($, ['osascript', '-e', 'POSIX path of (choose file with prompt "Choose the master PSD" of type {"com.adobe.photoshop-image", "psd", "psb"} default location (path to downloads folder))'])
      if (r.stdout.trim()) await setPsd($, r.stdout.trim())
      return
    }
    case 'setPsd': return d.path ? setPsd($, String(d.path)) : undefined
    case 'removePsd': return set($, x => ({ ...EMPTY, sizes: x.sizes, sizeSrc: x.sizeSrc, briefs: x.briefs, refFiles: x.refFiles, refLink: x.refLink, out: x.out, brands: x.brands }))
    case 'pickOut': {
      const r = await run($, ['osascript', '-e', 'POSIX path of (choose folder with prompt "Choose where to save the sizes")'])
      const out = r.stdout.trim().replace(/\/+$/, '')
      if (out) await set($, x => ({ ...x, out, dir: out, files: {} }))
      return
    }
    case 'resetOut': return set($, x => ({ ...x, out: undefined, dir: x.defDir || x.dir, files: {} }))
    case 'sizes': return set($, x => ({ ...x, sizes: String(d.sizes ?? ''), sizeSrc: d.sizeSrc ?? x.sizeSrc }))
    case 'brief': {
      const name = String(d.name ?? ''), path = String(d.path ?? '')
      await set($, x => ({ ...x, briefs: [...(x.briefs ?? []).filter(b => b.name !== name), { name, path, status: 'reading' }] }))
      await mark($)
      return wake($, `[psd-adapt] The designer uploaded a brief: ${path}\nRead it and find every ad size it asks for (width x height in pixels). Call psd_adapt_sizes({ brief: ${JSON.stringify(name)}, sizes: ["300x250", ...] }). Add nothing else. Reply in one short line.`)
    }
    case 'removeBrief': {
      const name = String(d.name ?? '')
      return set($, x => {
        const src = { ...(x.sizeSrc ?? {}) }
        const keep = parseSizes(x.sizes).filter(s => src[s.name] !== name).map(s => s.name)
        for (const k of Object.keys(src)) if (src[k] === name) delete src[k]
        return { ...x, sizes: keep.join(', '), sizeSrc: src, briefs: (x.briefs ?? []).filter(b => b.name !== name) }
      })
    }
    case 'addRefs': {
      const r = await run($, ['osascript', '-e', 'set fs to choose file with prompt "Choose references" default location (path to downloads folder) with multiple selections allowed', '-e', 'set out to ""', '-e', 'repeat with f in fs', '-e', 'set out to out & POSIX path of f & linefeed', '-e', 'end repeat', '-e', 'return out'])
      const files = r.stdout.split('\n').map((s: string) => s.trim()).filter(Boolean)
      if (files.length) await set($, x => ({ ...x, refFiles: [...new Set([...x.refFiles, ...files])].slice(0, 20) }))
      return
    }
    case 'refsUploaded': return set($, x => ({ ...x, refFiles: [...new Set([...x.refFiles, ...((d.paths as string[]) ?? [])])].slice(0, 20) }))
    case 'removeRef': return set($, x => ({ ...x, refFiles: x.refFiles.filter(f => f !== d.path) }))
    case 'setLink': return set($, x => ({ ...x, refLink: String(d.link ?? '') }))
    case 'plan': {
      const j = await read($, job)
      if (!j.psd || !j.inventory || !parseSizes(j.sizes).length) return
      await set($, x => ({ ...x, stage: 'planning', rows: [], brandSaved: undefined, error: undefined, metrics: { rows: {}, otherMs: 0, otherUsd: 0, costKnown: false } }))
      await mark($)
      return wake($, '[psd-adapt] Plan sizes pressed. Plan every size: follow the psd-adapt:planning skill. Read the job with psd_adapt_job, then send each planned size with psd_adapt_rows({ row }) one at a time, so the panel shows progress.')
    }
    case 'cancel':
    case 'toSetup': return set($, x => ({ ...x, stage: 'inputs' }))
    case 'toReview': return set($, x => ({ ...x, stage: 'review' }))
    case 'approve': return set($, x => ({ ...x, rows: x.rows.map(r => (r.name === d.name ? { ...r, status: (r.status === 'approved' ? 'planned' : 'approved') as Row['status'] } : r)) }))
    case 'approveAll': return set($, x => ({ ...x, rows: x.rows.map(r => ({ ...r, status: 'approved' as const })) }))
    case 'saveEdit': return set($, x => ({ ...x, rows: x.rows.map(r => (r.name === d.name ? withItems({ ...r, status: 'approved' as const, edited: true }, (d.items as Item[]) ?? r.items) : r)) }))
    case 'pick': return set($, x => ({ ...x, rows: x.rows.map(r => {
      const k = Number(d.k), o = r.options?.[k]
      return r.name === d.name && o && r.status !== 'building' ? { ...r, choice: k, items: o.items, note: o.note, warn: o.warn, status: 'planned' as const, png: undefined, reviewed: false, checks: undefined } : r }) }))
    case 'ask': {
      await set($, x => ({ ...x, rows: x.rows.map(r => (r.name === d.name ? withItems({ ...r, changing: true }, (d.items as Item[]) ?? r.items) : r)) }))
      await mark($)
      return wake($, `[psd-adapt] Change ${d.name}: ${String(d.text ?? '').slice(0, 1500)}\nRead the job with psd_adapt_job (the row already holds my latest box positions; items with hidden:true are hidden), apply the change, and send the row back with psd_adapt_rows({ row }).`)
    }
    case 'build': return buildAndReview($, null)
    case 'retry': return buildAndReview($, [String(d.name)])
    case 'stop': stopFlag = true; return
    case 'openPs': await run($, ['open', '-b', 'com.adobe.Photoshop'], undefined, 30000); return
    case 'copyPath': { const j = await read($, job); await run($, ['pbcopy'], j.dir, 10000); return }
    case 'openFolder': { const j = await read($, job); await run($, ['open', j.dir], undefined, 10000); return }
    case 'openFile': {
      // open only files this job made (a built size or the brand notes), never a path the page invents
      const j = await read($, job), p = String(d.path ?? '')
      if (p && (j.rows.some(r => r.png === p) || j.brandPath === p)) await run($, ['open', p], undefined, 10000)
      return
    }
    case 'newJob': return set($, x => ({ ...EMPTY, out: x.out, brands: x.brands }))
    case 'adaptMore': return set($, x => ({ ...x, stage: 'inputs', sizes: '', sizeSrc: {}, briefs: [], rows: [], brandSaved: undefined }))
  }
}

function startWeb($: any): Promise<{ port: number; token: string }> {
  if (web) return Promise.resolve(web)
  if (webStarting) return webStarting
  const token = Array.from({ length: 24 }, () => 'abcdefghijkmnpqrstuvwxyz23456789'[Math.floor(Math.random() * 32)]).join('')
  const root = $.plugin.root
  webStarting = new Promise((resolve, reject) => {
    void (async () => {
      let buf = ''
      try {
        await home($)
        await run($, ['mkdir', '-p', `${app()}/uploads`, `${app()}/Brand memory`], undefined, 5000)
        const child = $.process.spawn({ argv: ['/usr/bin/perl', `${root}/scripts/server.pl`, token, `${root}/ui`, `${app()}/uploads`] })
        for await (const piece of child as AsyncIterable<{ stream: string; text: string }>) {
          if (piece.stream !== 'stdout') continue
          buf += piece.text
          let i: number
          while ((i = buf.indexOf('\n')) >= 0) {
            const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1)
            if (line.startsWith('READY ')) { web = { port: Number(line.slice(6)), token }; resolve(web); await pushState($) }
            else if (line) { let a: Action | null = null; try { a = JSON.parse(line) } catch { /* bad line */ }
              if (a) void onPageAction($, a).catch(err => set($, x => ({ ...x, error: String(err) }))) }
          }
        }
      } catch (err) { reject(err) }
      web = null; webStarting = null
    })()
  })
  return webStarting
}
const pageUrl = (w: { port: number; token: string }) => `http://127.0.0.1:${w.port}/?t=${w.token}`

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    const r = await next(e)
    await $.command.register({ name: 'psd-adapt', description: 'Adapt a master PSD into many sizes (opens the PSD Adapt panel)' })
    await $.tool.register({
      name: 'psd_adapt_job',
      description: 'PSD Adapt: read the current job (inputs, master size, inventory file, preview image, references, briefs, rows). Call this first when a [psd-adapt] message arrives.',
      inputSchema: { type: 'object', properties: {} },
      isDeferred: false,
    })
    await $.tool.register({
      name: 'psd_adapt_rows',
      description: 'PSD Adapt: show planned sizes in the panel. Pass `row` to add or replace one size (send them one at a time while planning), or `rows` to replace all. Each row: {name:"728x90", w, h, fill, options: [up to 3 layouts, the first is your recommendation; each {note (one plain sentence: what the layout does), warn? (one plain sentence when something needs the designer\'s eye, e.g. an element left out and why), items}]}. To change only the chosen layout of a size, send {name, fill, note, warn?, items} without options. items:[{key, label, kind: bg|photo|model|logo|headline|sub|body|claim|price|badge|cta|icons|foot|shape, ids, box:[x,y,w,h], fit: contain|cover|stretch|none|extend, align?, role?, keepEdges?, text?, attach?}]}.',
      inputSchema: { type: 'object', properties: { rows: { type: 'array', items: { type: 'object' } }, row: { type: 'object' } } },
      isDeferred: false,
    })
    await $.tool.register({
      name: 'psd_adapt_sizes',
      description: 'PSD Adapt: add the sizes you found in an uploaded brief. Input {brief: file name, sizes: ["300x250", ...]}.',
      inputSchema: { type: 'object', properties: { brief: { type: 'string' }, sizes: { type: 'array', items: { type: 'string' } } }, required: ['brief', 'sizes'] },
      isDeferred: false,
    })
    await $.tool.register({
      name: 'psd_adapt_build',
      description: 'PSD Adapt: rebuild the named sizes in Photoshop from their current rows. Returns per size: ok, png path, final text sizes (texts), measured layout facts to check (checks), error.',
      inputSchema: { type: 'object', properties: { names: { type: 'array', items: { type: 'string' } } }, required: ['names'] },
      isDeferred: false,
    })
    await $.tool.register({
      name: 'psd_adapt_brand',
      description: 'PSD Adapt: brand memory kept on this Mac. {brand} sets the job\'s brand and returns its saved notes (empty if none). {brand, text, saved} replaces the brand\'s notes file with `text` (whole markdown file) and `saved` lists only the rules added in this job (shown to the designer).',
      inputSchema: { type: 'object', properties: { brand: { type: 'string' }, text: { type: 'string' }, saved: { type: 'array', items: { type: 'string' } } }, required: ['brand'] },
      isDeferred: false,
    })
    await $.tool.register({
      name: 'psd_adapt_reviewed',
      description: 'PSD Adapt: mark sizes as checked in the panel, right after you have looked at them (send each batch of up to 5). Input {names: ["300x250", ...]}.',
      inputSchema: { type: 'object', properties: { names: { type: 'array', items: { type: 'string' } } }, required: ['names'] },
      isDeferred: false,
    })
    await $.tool.register({
      name: 'psd_adapt_done',
      description: 'PSD Adapt: finish the job after the review. Optional notes per size for anything still not right after 3 fix rounds.',
      inputSchema: { type: 'object', properties: { notes: { type: 'object', additionalProperties: { type: 'string' } } } },
      isDeferred: false,
    })
    return r
  })

  on('command.run', { command: 'psd-adapt' }, async $ => {
    const w = await startWeb($)
    const url = pageUrl(w)
    void $.prompt.submit({ text: `[psd-adapt] Open the PSD Adapt panel: call the Browser pane tool preview_start with url "${url}". Then reply with one short line: "PSD Adapt is open on the right."`, consent: 'Typed /psd-adapt' } as never).catch(() => {})
    return { text: 'Opening PSD Adapt…' }
  })

  on('tool.run', { tool: 'mcp__psd-adapt__psd_adapt_job' }, async $ => {
    const j = await read($, job)
    return { result: JSON.stringify({ ...j, scripts: `${$.plugin.root}/scripts` }) }
  })

  on('tool.run', { tool: 'mcp__psd-adapt__psd_adapt_rows' }, async ($, e) => {
    const inp = e as unknown as { rows?: Row[]; row?: Row }
    const before = await read($, job)
    if (inp.row && before.metrics?.mark) {
      const dd = await take($), isPlan = before.stage === 'planning'
      await addMetric($, [inp.row.name], m => (isPlan ? { ...m, planMs: m.planMs + dd.ms, planUsd: m.planUsd + dd.usd } : { ...m, reviewMs: m.reviewMs + dd.ms, reviewUsd: m.reviewUsd + dd.usd }))
    }
    // only real sizes (300x250), number-only boxes and known kinds reach the panel and Photoshop
    const okOpts = (r: Row) => r.options == null || (Array.isArray(r.options) && r.options.length > 0 && r.options.every(o => o && Array.isArray(o.items)))
    const okRow = (r: Row) => !!r && /^\d{1,5}x\d{1,5}$/.test(String(r.name)) && okOpts(r) && (Array.isArray(r.items) || Array.isArray(r.options))
    const str = (v: unknown) => (v == null ? undefined : String(v).slice(0, 400))
    const norm = (r: Row, prev?: Row): Row => {
      const [w, h] = String(r.name).split('x').map(Number)
      let options: Option[] | undefined, choice = 0
      if (Array.isArray(r.options) && r.options.length) {
        // a new set of layouts (planning): the first one is the recommendation
        options = r.options.slice(0, 3).map(o => ({ note: str(o.note), warn: str(o.warn), items: cleanItems(o.items) }))
        choice = Math.min(Math.max(0, Number(r.choice) || 0), options.length - 1)
      } else if (prev?.options?.length) {
        // a change to one size: it replaces only the chosen layout and keeps the others
        choice = Math.min(prev.choice ?? 0, prev.options.length - 1)
        options = prev.options.map((o, k) => (k === choice ? { note: str(r.note), warn: str(r.warn), items: cleanItems(r.items) } : o))
      }
      const cur = options ? options[choice]! : { note: str(r.note), warn: str(r.warn), items: cleanItems(r.items) }
      return { ...r, w: w!, h: h!, status: 'planned', changing: false, edited: prev?.changing ? true : r.edited, options, choice: options ? choice : undefined, note: cur.note, warn: cur.warn, items: cur.items }
    }
    if ((inp.rows && !inp.rows.every(okRow)) || (inp.row && !okRow(inp.row))) return { result: 'Rejected: every row needs a name like "300x250" and an items list.' }
    await set($, j => {
      let rows = j.rows
      if (inp.rows) rows = inp.rows.map(r => norm(r))
      if (inp.row) { const prev = rows.find(r => r.name === inp.row!.name); const nr = norm(inp.row, prev); rows = prev ? rows.map(r => (r.name === nr.name ? nr : r)) : [...rows, nr] }
      const order = parseSizes(j.sizes).map(s => s.name)
      rows = [...rows].sort((a, b) => order.indexOf(a.name) - order.indexOf(b.name))
      const planned = order.every(n => rows.some(r => r.name === n))
      const stage = j.stage === 'planning' && planned ? 'review' : j.stage === 'done' ? 'review' : j.stage
      return { ...j, rows, stage: stage as Job['stage'], error: undefined }
    })
    const j = await read($, job), inv = await inventory($, j.inventory)
    const sent = inv ? j.rows.filter(r => (inp.row ? r.name === inp.row.name : true)) : []
    const facts = sent.map(r => (r.options?.length ? r.options : [{ items: r.items }]).map((o, k, all) => { const rr = { ...r, items: o.items }; const f = layoutFacts(rr, plannedBoxes(rr, inv!), inv); return f.length ? `\nPlanned ${r.name}${all.length > 1 ? ` layout ${k + 1}` : ''}, check these: ${f.join(' ')}` : '' }).join('')).join('')
    return { result: `Panel shows ${j.rows.length} sizes: ${j.rows.map(r => r.name).join(', ')}${facts}` }
  })

  on('tool.run', { tool: 'mcp__psd-adapt__psd_adapt_sizes' }, async ($, e) => {
    const inp = e as unknown as { brief: string; sizes: string[] }
    const found = parseSizes((inp.sizes ?? []).join(', '))
    const dd = await take($)
    await update($, job, x => ({ ...x, metrics: { ...(x.metrics as Metrics), otherMs: (x.metrics?.otherMs ?? 0) + dd.ms, otherUsd: (x.metrics?.otherUsd ?? 0) + dd.usd } }))
    await set($, x => {
      const have = parseSizes(x.sizes).map(s => s.name), src = { ...(x.sizeSrc ?? {}) }
      for (const s of found) if (!have.includes(s.name)) { have.push(s.name); src[s.name] = inp.brief }
      return { ...x, sizes: have.join(', '), sizeSrc: src, briefs: (x.briefs ?? []).map(b => (b.name === inp.brief ? { ...b, status: 'done' as const, found: found.length } : b)) }
    })
    return { result: `Added ${found.length} sizes from ${inp.brief}.` }
  })

  on('tool.run', { tool: 'mcp__psd-adapt__psd_adapt_build' }, async ($, e) => {
    const names = ((e as unknown as { names?: string[] }).names ?? []).map(String)
    const dd = await take($)
    await addMetric($, names, (m, k) => ({ ...m, reviewMs: m.reviewMs + dd.ms * k, reviewUsd: m.reviewUsd + dd.usd * k }))
    const res = await buildRows($, names)
    await mark($)
    return { result: JSON.stringify(res) }
  })

  on('tool.run', { tool: 'mcp__psd-adapt__psd_adapt_brand' }, async ($, e) => {
    const inp = e as unknown as { brand: string; text?: string; saved?: string[] }
    await home($)
    const brand = String(inp.brand ?? '').trim().slice(0, 60), f = brandFile(brand)
    if (!brand) return { result: 'Give a brand name.' }
    if (typeof inp.text === 'string') {
      await run($, ['bash', '-c', 'mkdir -p "$(dirname "$1")" && cat > "$1"', '_', f], inp.text.slice(0, 20000), 15000)
      const brands = await listBrands($)
      await set($, x => ({ ...x, brand, brands, brandPath: f, brandSaved: (inp.saved ?? []).map(String).slice(0, 30) }))
      return { result: `Saved notes for ${brand}.` }
    }
    const r = await run($, ['bash', '-c', 'cat "$1" 2>/dev/null', '_', f], undefined, 10000)
    await set($, x => ({ ...x, brand, brandPath: f }))
    return { result: JSON.stringify({ brand, path: f, notes: r.stdout.trim() }) }
  })

  on('tool.run', { tool: 'mcp__psd-adapt__psd_adapt_reviewed' }, async ($, e) => {
    const names = ((e as unknown as { names?: string[] }).names ?? []).map(String)
    await set($, x => ({ ...x, rows: x.rows.map(r => (names.includes(r.name) ? { ...r, reviewed: true } : r)) }))
    const j = await read($, job)
    return { result: `Checked ${j.rows.filter(r => r.reviewed).length} of ${j.rows.length}.` }
  })

  on('tool.run', { tool: 'mcp__psd-adapt__psd_adapt_done' }, async ($, e) => {
    const notes = (e as unknown as { notes?: Record<string, string> }).notes ?? {}
    const dd = await take($)
    const all = (await read($, job)).rows.map(r => r.name)
    await addMetric($, all, (m, k) => ({ ...m, reviewMs: m.reviewMs + dd.ms * k, reviewUsd: m.reviewUsd + dd.usd * k }))
    const cur = await read($, job)
    await run($, ['bash', '-c', 'rm -f "$1"/.build-*.json "$1"/inventory.params.json "$1"/thumbs.params.json', '_', cur.work || cur.dir], undefined, 30000)
    await set($, (x): Job => ({ ...x, stage: 'done', rows: x.rows.map(r => (notes[r.name] ? { ...r, warn: notes[r.name]! } : r)) }))
    return { result: `Done. Files are in ${cur.dir}` }
  })
}
