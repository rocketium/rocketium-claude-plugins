export type Box4 = [number, number, number, number]
/** What a placed block is, for the panel's wireframe (icon, colour) and for the layout checks. */
export type Kind = 'bg' | 'photo' | 'model' | 'logo' | 'headline' | 'sub' | 'body' | 'claim' | 'price' | 'badge' | 'cta' | 'icons' | 'foot' | 'shape'
/** One layout option for a size. options[0] is Claude's recommendation. */
export type Option = { note?: string; warn?: string; items: Item[] }
export type Item = {
  key: string
  label: string
  kind: Kind
  ids: number[]
  box: Box4
  fit?: 'contain' | 'cover' | 'stretch' | 'none' | 'extend' | 'keep'
  align?: string
  role?: 'background'
  keepEdges?: string[]
  text?: Record<string, { size?: number; width?: number }>
  attach?: { to: string; at: [number, number]; tip?: [number, number] }
  hidden?: boolean
}
export type Row = {
  name: string
  w: number
  h: number
  note?: string
  warn?: string
  items: Item[]
  fill?: boolean
  status: 'planned' | 'approved' | 'building' | 'built' | 'failed' | 'stopped'
  edited?: boolean
  changing?: boolean
  png?: string
  error?: string
  reviewed?: boolean
  checks?: string[]
  options?: Option[]
  choice?: number
}
export type Brief = { name: string; path: string; status: 'reading' | 'done' | 'error'; found?: number }
export type Master = { name: string; w?: number; h?: number; layers?: number; mb?: number; missingFonts?: string[]; reading?: boolean; error?: string }
export type Job = {
  stage: 'inputs' | 'reading' | 'planning' | 'review' | 'building' | 'buildError' | 'reviewing' | 'done'
  psd: string
  sizes: string
  sizeSrc?: Record<string, string>
  briefs?: Brief[]
  refFiles: string[]
  refLink: string
  dir: string
  inventory?: string
  preview?: string
  master?: Master
  rows: Row[]
  editing?: string
  msg?: string
  error?: string
  psConnected?: boolean
  metrics?: Metrics
  work?: string
  defDir?: string
  out?: string
  files?: Record<string, string>
  brand?: string
  brands?: string[]
  brandPath?: string
  brandSaved?: string[]
  /** the master's units for the edit screen: name, kind, text, and a small picture */
  layerInfo?: Record<string, { name: string; kind: string; text?: string; thumb?: string }>
}
export type SizeMetric = { planMs: number; planUsd: number; buildMs: number; reviewMs: number; reviewUsd: number; gen: number }
export type Metrics = { mark?: { t: number; usd: number | null }; rows: Record<string, SizeMetric>; otherMs: number; otherUsd: number; costKnown: boolean }
declare module 'claude-code' {
  interface PluginState {
    'psd-adapt': { job: Shaped<Job>; draft: Shaped<Item[]> }
  }
}
