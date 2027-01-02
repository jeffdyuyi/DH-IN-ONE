import { CardData, CardLayout, CardType, LibraryItem } from './types'
import { TOOL_CONFIG, DEFAULT_VALUES } from './constants'
import { readLibrary } from './library'
import { defaultLayout, readCard, validLayout } from './layout'
import { loadDataFromImage, saveToLibrary, syncWorkshopCard } from './utils'

export type Group = {
  id: string; name: string; author: string; source: string; version: string
  ids: string[]
  suites?: {ids:string[]; layout:CardLayout; backId?:string; override:boolean}[]
  styles: { ids: string[]; type: CardType; layout: CardLayout; override: boolean }[]
}
export const uid = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), n => n.toString(16).padStart(2,'0')).join('')
export function newGroup(): Group {
  return { id: uid(), name: '', author: '', source: '', version: '1.0.0', ids: [], styles: [] }
}

const groupKey = 'trpg_card_groups_v4'
export function groups(): Group[] {
  const list: Group[] = JSON.parse(localStorage.getItem(groupKey) ?? '[]')
  if (!Array.isArray(list) || !list.every(g => g && [g.name,g.id,g.source,g.author,g.version].every(k=>typeof k==='string')
    && Array.isArray(g.ids) && g.ids.every((id: unknown) => typeof id === 'string')
    && (g.suites===undefined || (Array.isArray(g.suites) && g.suites.every(s=>s && validLayout(s.layout) &&
      Array.isArray(s.ids) && s.ids.every((id:unknown)=>typeof id==='string') && typeof s.override==='boolean' &&
      (s.backId===undefined||typeof s.backId==='string'))))
    && Array.isArray(g.styles) && g.styles.every(s => s && validLayout(s.layout) && Array.isArray(s.ids))))
    throw new Error('卡组索引异常，已保留原数据')
  return list
}

export function saveGroup(group: Group, previous: Group[], remove = false) {
  const current = groups()
  if (JSON.stringify(previous) !== JSON.stringify(current)) throw new Error('卡组已在其他窗口修改，请重新打开')
  if (!remove && !group.name.trim()) throw new Error('请填写卡组名称')
  const next = current.filter(g => g.id !== group.id)
  const kept = <T extends {ids:string[]}>(items:T[])=>items.map(s=>({...s,ids:s.ids.filter(id=>group.ids.includes(id))})).filter(s=>s.ids.length)
  if (!remove) next.push({ ...group, styles:kept(group.styles),suites:kept(group.suites??[]) })
  localStorage.setItem(groupKey, JSON.stringify(next))
  return next
}

export function applyStyle(group: Group, ids: string[], preset?: Omit<Group['styles'][number], 'ids'>): Group {
  const chosen = new Set(ids)
  const styles = group.styles.map(s => ({ ...s, ids:s.ids.filter(id=>!chosen.has(id)) })).filter(s=>s.ids.length)
  if (preset) styles.push({ ...preset, ids:Array.from(chosen) })
  return { ...group, styles }
}

export function styleOnly(source:CardLayout):CardLayout {
  const result:CardLayout={version:4}
  for(const key of ['theme','paper','accent','faceFont','border','frameStyle','frameColor','frameWidth','frameInset',
    'corners','cornerStyle','cornerSize','cornerOpacity','badge','badgeColor','badgeSize','badgeOpacity','badgePlace',
    'watermark','markX','markY','markSize','markAngle','markOpacity','markColor','backBadge','showIcon','finish','finishOff','surface','strength','density','angle','dynamic','sheen','backMode','backText'] as const){
    if(source[key]!==undefined && !(key==='badge'&&source.badge==='upload'))Object.assign(result,{[key]:source[key]})
  }
  return result
}

export function applySuite(group:Group,ids:string[],suite?:Omit<NonNullable<Group['suites']>[number],'ids'>):Group{
  const chosen=new Set(ids)
  const suites=(group.suites??[]).map(s=>({...s,ids:s.ids.filter(id=>!chosen.has(id))})).filter(s=>s.ids.length)
  if(suite)suites.push({...suite,ids:[...chosen]})
  return {...group,suites}
}

export function forGroup(card:CardData,group:Group,library?:Map<string,LibraryItem>):CardData{
  const styled=withPreset(card,group)
  const suite=group.suites?.find(s=>s.ids.includes(card.id))
  const named=(layout:CardLayout)=>layout.backMode==='deck'&&!layout.backText?{...layout,backText:group.name.slice(0,60)}:layout
  const base=suite && styleOnly(suite.layout)
  const back=suite?.backId && library?.get(suite.backId)?.data.workshopBack
  const replaceBack=!!back && (suite?.override||!styled.workshopBack)
  function apply(own:CardLayout=defaultLayout):CardLayout{
    if(!suite||!base)return named(own)
    const merged:CardLayout=suite.override ? {...own,...base} :
      {...base,...Object.fromEntries(Object.entries(own).filter(([,v])=>v!==undefined))}
    if(replaceBack && (suite.override||!own.backMode))merged.backMode='image'
    return named(merged)
  }
  if(!suite && styled.workshopLayout?.backMode!=='deck' && styled.workshopAlternate?.backMode!=='deck')return styled
  return {...styled,
    ...(suite||styled.workshopLayout?{workshopLayout:apply(styled.workshopLayout)}:{}),
    ...(styled.workshopAlternate?{workshopAlternate:apply(styled.workshopAlternate)}:{}),
    ...(back && replaceBack?{workshopBack:back}:{})}
}

function withPreset(card: CardData, group: Group): CardData {
  const entry = group.styles.find(s=>s.ids.includes(card.id))
  const own = card.workshopLayout ?? defaultLayout
  if (!entry || entry.type !== card.type || !group.ids.includes(card.id)) return card
  const base = entry.layout
  if (entry.override) return { ...card, workshopLayout: {...base,printMode:own.printMode} }
  // Cleared controls can still have an undefined property until JSON roundtrip.
  const overrides: CardLayout = JSON.parse(JSON.stringify(own))
  const merged = { ...base.regions }
  for (const [key, region] of Object.entries(overrides.regions ?? {}))
    merged[+key] = { ...merged[+key], ...region }
  return { ...card, workshopLayout: { ...base, ...overrides, printMode:own.printMode, regions: merged } }
}

export type Row = {
  key: string; source: string; raw?: string; card?: CardData; error?: string
  expected?: CardData; selected: boolean; decision?: 'skip' | 'copy' | 'replace'
  local?: string; sync?: string; output?: string; render?: string
}
export const message = (e: unknown) => e instanceof Error ? e.message : String(e)

export function stage(raw: unknown, source: string, existing?: CardData): Row {
  const key = uid()
  try {
    const card = readCard(raw, uid)
    return { key, source, card, selected: true, expected: existing }
  } catch (e) {
    return { key, source, selected: false, raw: JSON.stringify(raw, null, 2), error: message(e) }
  }
}

// Compare JSON values independent of object key order. Array order is significant.
function canonical(data: unknown): string {
  return JSON.stringify(data, (_, v) => v && typeof v === 'object' && !Array.isArray(v)
    ? Object.fromEntries(Object.keys(v).sort().map(k => [k, v[k]])) : v)
}
const signatures = new WeakMap<CardData,string>()
function fingerprint(card: CardData) {
  const cached = signatures.get(card)
  if (cached) return cached
  const { id, ...content } = card
  const value = canonical(content)
  signatures.set(card,value)
  return value
}
export function differences(a: CardData | undefined, b: CardData) {
  if (!a) return ['新增']
  return Array.from(new Set([...Object.keys(a), ...Object.keys(b)])).filter(k =>
    canonical(a[k as keyof CardData]) !== canonical(b[k as keyof CardData]))
}

export function classify(rows: Row[], library: LibraryItem[]) {
  const ids = new Map(library.map(i => [i.id, i.data]))
  const names = new Set(library.map(i => i.data.name))
  const content = new Set(library.map(i => fingerprint(i.data)))
  return rows.map(row => {
    const c = row.card
    if (!c) return '无法读取'
    const prior = ids.get(c.id)
    const same = content.has(fingerprint(c))
    const label = row.expected ? differences(row.expected, c).length ? '已修改' : '库中原卡'
      : prior && fingerprint(prior)!==fingerprint(c) ? 'ID 冲突' : same ? '完全重复' : names.has(c.name) ? '同名不同 ID' : '新增'
    if (row.selected && row.decision !== 'skip') {
      ids.set(c.id, c)
      names.add(c.name)
      content.add(fingerprint(c))
    }
    return label
  })
}

export async function commit(row: Row, syncOnly = false) {
  if (!row.card) throw new Error('无有效卡片')
  const card = row.card
  const library = await readLibrary()
  const stored = library.find(i => i.id === card.id)?.data
  if (syncOnly) {
    if (canonical(stored) !== canonical(card)) throw new Error('原卡已改变，请重新加载')
    return { library, card, synced: syncWorkshopCard(card) }
  }
  if (row.expected && canonical(stored) !== canonical(row.expected))
    throw new Error('库中原卡已变化，请重新加载')
  if (stored && !row.expected && row.decision !== 'copy' && fingerprint(stored)!==fingerprint(card))
    throw new Error('请先确认 ID 冲突')
  if (row.decision !== 'copy' && !row.expected && library.some(i => fingerprint(i.data) === fingerprint(card)))
    return null
  const target = row.decision === 'copy' ? { ...card, id: uid() } : card
  const result = await saveToLibrary(target,library.find(i=>i.id===target.id)?.updatedAt??null)
  if (!result) throw new Error('本地写入失败')
  return result
}

const aliases: Record<string,string> = {
  类型: 'type', 卡种: 'type', 名称: 'name', 作者: 'creator', 归属: 'owner', 描述: 'description',
  特性: 'feature', 效果: 'effect', 领域: 'domainName', 等级: 'level', 类别: 'category',
  回想费用: 'recallCost', 能力: 'ability', 伤害: 'damage', 距离: 'range', 属性: 'trait', ID: 'id'
}
function table(text: string, sep: string) {
  const records: { cells: string[]; line: number }[] = []
  let cells: string[] = [], value = '', quoted = false, line = 1, start = 1
  const md = sep === '|'
  for (let i = 0; i <= text.length; i++) {
    const c = text[i] ?? '\n'
    if (md && c === '\\' && text[i+1] === '|') { value += '|'; i++; continue }
    if (!md && c === '"' && (quoted || !value)) {
      if (quoted && text[i+1] === '"') { value += '"'; i++ }
      else quoted = !quoted
    } else if (!quoted && (c === sep || c === '\n')) {
      cells.push(md ? value.trim() : value)
      value = ''
      if (c === '\n') {
        if (md && cells[0] === '') cells.shift()
        if (md && cells.at(-1) === '') cells.pop()
        if (cells.some(v => v.trim()) && (!md || cells.length > 1) &&
          !(md && cells.every(v => /^:?-{2,}:?$/.test(v)))) records.push({ cells, line: start })
        cells = []
        start = line + 1
      }
    } else value += c
    if (c === '\n') line++
  }
  if (quoted) throw new Error('第 ' + start + ' 行引号未闭合')
  return records
}

function parseRows(text: string, file: string, sep: string) {
  const [header, ...rows] = table(text, sep)
  if (!header || !rows.length) throw new Error('需要表头和数据行')
  const keys = header.cells.map(h => Object.hasOwn(aliases, h.trim()) ? aliases[h.trim()] : h.trim())
  if (keys.some(k => !k) || new Set(keys).size !== keys.length) throw new Error('表头为空或重复')
  return rows.map(({ cells, line }) => {
    const source = file + ':' + line
    const raw = Object.fromEntries(keys.map((k,i) => [k, cells[i] ?? '']))
    const type = Object.values(CardType).find(t => t === raw.type || TOOL_CONFIG[t].label === raw.type)
    try {
      if (cells.length !== keys.length) {
        cells.slice(keys.length).forEach((v,i)=>{ raw['未映射列'+(i+1)] = v })
        throw new Error('列数与表头不一致')
      }
      if (!type) throw new Error('请指定有效的 type 或类型')
      raw.type = type
      const sample = DEFAULT_VALUES[type]
      const extras = ['workshopLayout','workshopAlternate','workshopArt','workshopBack']
      const unknown = keys.filter(k => !Object.hasOwn(sample,k) && !['id','type','icon',...extras].includes(k))
      for (const key of [...unknown, ...extras]) {
        if (raw[key] === '') delete raw[key]
      }
      const unmapped = unknown.filter(k=>Object.hasOwn(raw,k))
      if (unmapped.length) throw new Error('请核对字段 ' + unmapped.join('、'))
      for (const [k,v] of Object.entries(sample)) {
        if (Array.isArray(v) && raw[k] !== undefined) raw[k] = JSON.parse(raw[k] || '[]')
        if (typeof v === 'boolean' && raw[k] !== undefined) raw[k] = JSON.parse(raw[k] || 'false')
      }
      if (raw.workshopLayout) raw.workshopLayout = JSON.parse(raw.workshopLayout)
      if (raw.workshopAlternate) raw.workshopAlternate = JSON.parse(raw.workshopAlternate)
      return stage(raw,source)
    } catch (e) {
      return { key: uid(), source, selected: false, raw: JSON.stringify(raw,null,2), error: message(e) }
    }
  })
}

export async function importFile(file: File): Promise<Row[]> {
  let text = ''
  try {
    if (/\.png$/i.test(file.name)) return [stage(await loadDataFromImage(file),file.name)]
    text = new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer()).replace(/\r\n?/g,'\n')
    if (!/\.json$/i.test(file.name))
      return parseRows(text,file.name,/\.md$/i.test(file.name) ? '|' : /\.tsv$/i.test(file.name) ? '\t' : ',')
    const parsed = JSON.parse(text)
    if (Array.isArray(parsed) && !parsed.length) throw new Error('数组为空')
    return Array.isArray(parsed) ? parsed.map((c,i) => stage(c,file.name + ' #' + (i+1))) : [stage(parsed,file.name)]
  } catch (e) {
    return [{ key: uid(), source: file.name, selected: false, raw: text, error: message(e) }]
  }
}
