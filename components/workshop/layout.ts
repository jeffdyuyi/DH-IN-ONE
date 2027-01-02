import { CardData, CardLayout, CardType, DomainData } from './types'
import { DEFAULT_VALUES } from './constants'

export const layoutFields = {
  artHeight: ['插画高度', 40, 500],
  width: ['宽度', 260, 800], height: ['基准高度', 300, 2000],
  title: ['标题字号', 12, 48], body: ['正文字号', 12, 32],
  leading: ['行高 %', 110, 220], gap: ['区块间距', 0, 48],
  padding: ['内边距', 0, 48], focusX: ['图像横向 %', 0, 100],
  focusY: ['图像纵向 %', 0, 100], zoom: ['图像缩放 %', 100, 300],
} as const

export type Field = keyof typeof layoutFields
export const fields = Object.keys(layoutFields) as Field[]
export function automaticLayout(layout:CardLayout){
  const next={...layout}
  for(const key of fields)delete next[key]
  delete next.fixed
  delete next.order
  delete next.regions
  return next
}

export function defaults(type: CardType) {
  const tech = type === CardType.CYBERWARE || type === CardType.EXTERNAL_GEAR
  return { artHeight: 140, width: tech ? 340 : 400, height: tech ? 440 : 560, title: tech ? 17 : 22,
    body: 15, leading: 150, gap: tech ? 0 : 8, padding: tech ? 0 : 24, focusX: 50, focusY: 50, zoom: 100 }
}

const record = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
const optionalInt = (n: unknown, min: number, max: number) =>
  n === undefined || (typeof n === 'number' && Number.isInteger(n) && n >= min && n <= max)

// Missing settings are resolved at display time, never written on opening a card.
export const defaultLayout: CardLayout = {version:4}
export const frames = {classic:'经典',scroll:'羊皮卷',crest:'纹章',rune:'奥术',archive:'档案',gear:'魔导机械',tech:'工业切角',line:'极简',none:'无框'}
export const themes = {
  classic:['经典','#ffffff','#174870','classic'],
  clear:['简洁','#ffffff','#174870','line'],
  ink:['低墨','#ffffff','#111111','line'],
  neon:['霓虹','#081326','#40f2f5','line'],
  parchment:['羊皮纸','#fbf1d9','#79401f','scroll'],
  royal:['纹章','#f9f6ed','#183765','crest'],
  arcane:['奥术','#201836','#f6d69c','rune'],
  forest:['森林','#f2f6e9','#215c43','scroll'],
  calamity:['赤红','#271a20','#ffa59a','crest'],
  archive:['档案','#f6f4ee','#8b3028','archive'],
  industrial:['赛博工业','#0d0d0d','#fcee0a','tech'],
  tactical:['终端','#0b2031','#78e2fd','gear'],
  custom:['自定义','#fffaf0','#864320','line']
} as const satisfies Record<NonNullable<CardLayout['theme']>, readonly [string,string,string,NonNullable<CardLayout['frameStyle']>]>

export const ornamentFields = {
  frameWidth:['线宽',1,6,1],frameInset:['边框内缩',0,16,5],
  cornerSize:['角饰大小',8,40,16],cornerOpacity:['角饰不透明度',0,100,90],
  badgeSize:['徽章大小',14,48,24],badgeOpacity:['徽章不透明度',10,100,100],
  markX:['水印横向位置',0,100,50],markY:['水印纵向位置',0,100,50],
  markSize:['水印宽度占比',10,90,50],markAngle:['水印旋转',-180,180,0],markOpacity:['水印不透明度',1,15,5]
} as const

export const finishes = {plain:'普通纸张',vellum:'羊皮纸',frost:'磨砂',metal:'金属',gold:'烫金',silver:'银箔',pearl:'珠光',laser:'镭射',holo:'全息',scan:'扫描线'}
export const surfaces = {paper:'背景',edge:'边框',title:'标题',badge:'图标',art:'插画'}
export const backs = {label:'分类文字',theme:'主题卡背',badge:'分类徽章',deck:'卡组统一',image:'自定义图片',mix:'自定义组合',blank:'空白'}

export function themeKey(l:CardLayout){
  return l.theme && Object.hasOwn(themes,l.theme)?l.theme:'classic'
}

export function validLayout(v: unknown): v is CardLayout {
  if (record(v) && ['continueBack','showArt','showIcon','showBack'].some(k=>v[k] !== undefined && typeof v[k] !== 'boolean')) return false
  if (record(v) && v.printMode !== undefined && typeof v.printMode !== 'boolean') return false
  if (!record(v) || v.version !== 4 || (v.fixed !== undefined && typeof v.fixed !== 'boolean')) return false
  for(const [key,choices] of Object.entries({surface:surfaces,backMode:backs})){
    const val=v[key]
    if(val!==undefined && (typeof val!=='string'||!Object.hasOwn(choices,val)))return false
  }
  if(!optionalInt(v.strength,0,100)||!optionalInt(v.angle,0,360)||!optionalInt(v.density,1,10)||
    [v.finishOff,v.dynamic].some(x=>x!==undefined&&typeof x!=='boolean')||
    v.sheen!==undefined&&(typeof v.sheen!=='string'||!/^#[a-f0-9]{6}$/i.test(v.sheen))||
    v.backText!==undefined&&(typeof v.backText!=='string'||v.backText.length>60))return false
  if ([v.theme,v.finish].some(id=>id!==undefined&&(typeof id!=='string'||!id.trim()||id.length>80))) return false
  if ([v.frameStyle,v.cornerStyle].some(f=>f!==undefined && (typeof f!=='string'||!Object.hasOwn(frames,f)))) return false
  if (v.badge !== undefined && (typeof v.badge!=='string' || v.badge.length>80)) return false
  if (v.badgePlace !== undefined && (typeof v.badgePlace!=='string'||!['top','title','seal','footer'].includes(v.badgePlace))) return false
  if (![v.watermark,v.backBadge].every(b=>b===undefined||typeof b==='boolean') || !optionalInt(v.corners,0,15)) return false
  if (!Object.entries(ornamentFields).every(([key,[,min,max]])=>optionalInt(v[key],min,max))) return false
  if (v.faceFont !== undefined && (typeof v.faceFont !== 'string' || !['serif','sans-serif'].includes(v.faceFont))) return false
  if (v.border !== undefined && (typeof v.border !== 'string' || !['solid','double','none'].includes(v.border))) return false
  if ([v.paper,v.accent,v.frameColor,v.badgeColor,v.markColor].some(c=>c!==undefined && (typeof c!=='string'||!/^#[0-9a-f]{6}$/i.test(c)))) return false
  const size = v.printSize
  if (size !== undefined && (!record(size) || ![size.width,size.height].every(n=>typeof n==='number' && n>=20 && n<=297))) return false
  if (!fields.every(k => optionalInt(v[k], layoutFields[k][1], layoutFields[k][2]))) return false
  if (v.order !== undefined && (!Array.isArray(v.order) || new Set(v.order).size !== v.order.length ||
      !v.order.every(i => optionalInt(i, 0, 999)))) return false
  return v.regions === undefined || (record(v.regions) && Object.entries(v.regions).every(([id, r]) =>
    /^\d{1,3}$/.test(id) && record(r) && optionalInt(r.size, 12, 32) && optionalInt(r.height, 16, 2000)
      && (r.back === undefined || typeof r.back === 'boolean')))
}

// Only the editor needs empty control values. Never merge sample rule text into an import.
export function readCard(raw: unknown, newId: () => string): CardData {
  if (!record(raw) || !Object.values(CardType).includes(raw.type as CardType))
    throw new Error('请选择一张受支持的工坊卡牌。')
  if (raw.workshopLayout !== undefined && !validLayout(raw.workshopLayout))
    throw new Error('排版版本或参数无法识别，请保留原文件。')
  const card = { ...raw }
  if (card.workshopAlternate !== undefined && !validLayout(card.workshopAlternate)) throw new Error('备用排版数据无效')
  for (const k of ['workshopArt','workshopBack']) {
    if (card[k] != null && (typeof card[k] !== 'string' || !/^data:image\/(png|jpeg|webp);base64,/i.test(card[k])))
      throw new Error('无法识别的内嵌图片：'+k)
  }
  if (card.id == null || card.id === '') card.id = newId()
  if (typeof card.id !== 'string' || !card.id.trim()) throw new Error('卡牌 ID 无效。')
  const template = DEFAULT_VALUES[raw.type as CardType]
  for (const [key, sample] of Object.entries(template)) {
    const value = card[key]
    if (Array.isArray(sample)) {
      if (value === undefined) card[key] = []
      else if (!Array.isArray(value) || !value.every(item => key === 'options' ?
        typeof item === 'string' : record(item) && Object.keys(sample[0] ?? {}).every(k =>
          item[k] == null || typeof item[k] !== 'object')))
        throw new Error('请检查列表字段 ' + key)
    } else if (value != null && typeof value === 'object') throw new Error('请检查字段 ' + key)
  }
  for (const key of ['name','creator','owner','description','icon']) {
    if (card[key] != null && typeof card[key] !== 'string') throw new Error('请检查文本字段 ' + key)
  }
  return card as unknown as CardData
}

export function blankCard(type: CardType, id: string): CardData {
  const empty = Object.fromEntries(Object.entries(DEFAULT_VALUES[type]).map(([key, value]) =>
    [key, Array.isArray(value) ? [] : typeof value === 'boolean' ? false : '']))
  return { ...empty, type, id, workshopLayout: { version: 4, showBack:true } } as CardData
}

export function cardWarnings(data: CardData) {
  const issues: string[] = []
  const l=data.workshopLayout
  if(l?.theme && themeKey(l)!==l.theme)issues.push('缺少主题 '+l.theme+'，暂用经典主题')
  if(l?.finish && !Object.hasOwn(finishes,l.finish))issues.push('缺少材质 '+l.finish+'，暂用普通纸张')
  if (!data.name?.trim()) issues.push('未填写名称')
  if (data.type === CardType.DOMAIN) {
    const domain = data as DomainData
    if (!/^(?:[1-9]|10)$/.test(String(domain.level))) issues.push('领域等级应为 1–10')
    if (!/^\d+$/.test(String(domain.recallCost))) issues.push('回想费用应为非负整数')
    if (!domain.domainName || !domain.ability) issues.push('请补全领域名称和能力')
  }
  if (data.type === CardType.LOOT && (!('feature' in data) || !data.feature)) issues.push('未填写特性')
  if (data.type === CardType.CONSUMABLE && (!('effect' in data) || !data.effect)) issues.push('未填写效果')
  if (data.type === CardType.CYBERWARE && (!('effect' in data) || !data.effect)) issues.push('未填写义体效果')
  if ([CardType.WEAPON, CardType.SUB_WEAPON].includes(data.type) && (!('damage' in data) || !data.damage))
    issues.push('未填写武器伤害')
  if ([CardType.NPC, CardType.ENVIRONMENT].includes(data.type) && (!('difficulty' in data) || !data.difficulty))
    issues.push('未填写难度')
  return issues
}

export function switchMode(card:CardData, printing:boolean):CardData {
  const current=card.workshopLayout ?? defaultLayout
  if (!!current.printMode===printing) return card
  const next=card.workshopAlternate ?? {...current, fixed:false, height:undefined, body:undefined}
  return {...card,workshopLayout:{...next,printMode:printing},workshopAlternate:current}
}

export function dimensions(layout:CardLayout,type:CardType) {
  const base=defaults(type)
  const width=layout.width??base.width
  const size=layout.printSize??{width:63,height:88}
  return {width,height:layout.printMode?Math.round(width*size.height/size.width):layout.height??base.height,
    pixelsPerPoint:width*25.4/(72*size.width)}
}

// Measure only the visible card. Every pass starts from the author's settings.
export function fitCard(root: HTMLElement, layout: CardLayout, type: CardType) {
  const base = defaults(type)
  const {pixelsPerPoint} = dimensions(layout,type)
  // Zoomed artwork is deliberately clipped to the crop box.
  const blocks = Array.from(root.querySelectorAll<HTMLElement>('[data-region]:not([data-region="插画"])'))
  const conflicts = () => blocks.filter(el => el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1)
  const exceeds = () => root.scrollHeight > root.clientHeight + 1
  const apply = (gap: number, body: number) => {
    root.style.setProperty('--dh-gap', (layout.gap ?? gap) + 'px')
    root.style.setProperty('--dh-body', (layout.body ?? body) + 'px')
  }
  let size = layout.printMode ? Math.max(12,Math.round(10*pixelsPerPoint)) : base.body
  delete root.dataset.compact
  apply(base.gap,size)
  root.style.removeProperty('--dh-fit-leading')
  root.style.removeProperty('--dh-fit-art')
  if (layout.printMode && (exceeds() || conflicts().length)) {
    root.dataset.compact='true'
    const compact = Math.min(base.gap,2)
    apply(compact,size)
    if (!layout.leading && exceeds()) root.style.setProperty('--dh-fit-leading','1.2')
    if (!layout.artHeight && exceeds()) root.style.setProperty('--dh-fit-art','72px')
    while (layout.body == null && size>Math.max(12,Math.ceil(7*pixelsPerPoint)) && (exceeds() || conflicts().length))
      apply(compact,--size)
  }
  const points=(layout.body??size)/pixelsPerPoint
  root.dataset.printHint=layout.printMode ? '正文基准约 '+points.toFixed(1)+' pt'+(points<8?' · 字号偏小，建议拆分到背面':'') : ''
  const bad = conflicts().map(el => el.dataset.region)
  const issues = []
  if (bad.length) issues.push('区域 ' + bad.join('、') + ' 超出边界，请调整锁定高度或字号')
  if ((layout.printMode || layout.fixed) && exceeds()) issues.push('超出固定高度，请调整插画或将部分区域移到背面')
  if (root.scrollWidth > root.clientWidth + 1) issues.push('横向溢出，请增加卡宽')
  root.dataset.layoutError = issues.join('。')
  return root.dataset.layoutError
}
