import Dexie from 'dexie'
import type { CardData, LibraryItem } from './types'

const fields = ['workshopArt','workshopBack','icon'] as const
type Asset = typeof fields[number]
type Stored = LibraryItem & { images?: Partial<Record<Asset,string>> }
const db = new Dexie('DaggerHeartWorkshop')
db.version(1).stores({ library: '', images: '' })
const library = db.table<Stored[],string>('library')
const images = db.table<string,string>('images')

function legacy(): LibraryItem[] {
  const rows = JSON.parse(localStorage.getItem('trpg_card_library') ?? '[]')
  if (!Array.isArray(rows) || !rows.every(r=>r?.data && typeof r.id==='string') ||
    new Set(rows.map(r=>r.id)).size !== rows.length) throw new Error('旧卡库结构异常，请先备份原数据')
  return rows
}

function keys(rows: Stored[]) {
  return new Set(rows.flatMap(r=>Object.values(r.images??{})))
}

async function restore(rows: Stored[]): Promise<LibraryItem[]> {
  const ids = [...keys(rows)]
  const values = await images.bulkGet(ids)
  const byId = new Map(ids.map((id,i)=>[id,values[i]]))
  return rows.map(({images:refs,...row})=>{
    const data = {...row.data}
    for (const key of fields) {
      const id = refs?.[key]
      if (!id) continue
      const src = byId.get(id)
      if (!src) throw new Error('图片缺失，已停止写入：'+row.id)
      Object.assign(data,{[key]:src})
    }
    return {...row,data}
  })
}

export async function readLibrary(): Promise<LibraryItem[]> {
  if (typeof indexedDB==='undefined') return legacy()
  return db.transaction('r', library, images, async()=>{
    const rows = await library.get('cards')
    return rows ? restore(rows) : legacy()
  })
}

// Perform image hashing outside the transaction. Only a successful write adopts the old library.
async function pack(item: LibraryItem, assets: Map<string,string>): Promise<Stored> {
  const data = {...item.data}
  const refs: Stored['images'] = {}
  for (const key of fields) {
    const src = key in data ? (data as CardData & {icon?:string})[key] : undefined
    if (!src?.startsWith('data:image/')) continue
    const digest = await crypto.subtle.digest('SHA-256',new TextEncoder().encode(src))
    const id = Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('')
    refs[key]=id
    assets.set(id,src)
    Reflect.deleteProperty(data,key)
  }
  return {...item,data,images:refs}
}

export async function writeLibrary(id:string, card?:CardData, expected?:number|null) {
  if (!id) throw new Error('卡牌缺少 ID')
  const assets = new Map<string,string>()
  const old = await library.get('cards') === undefined ? legacy() : []
  const initial = await Promise.all(old.map(item=>pack(item,assets)))
  const incoming = card && await pack({id,data:card,updatedAt:Date.now()},assets)
  return db.transaction('rw',library,images,async()=>{
    const rows = await library.get('cards') ?? initial
    const before = keys(rows)
    const index = rows.findIndex(r=>r.id===id)
    if (expected !== undefined && (rows[index]?.updatedAt??null)!==expected) throw new Error('卡库已变化，请重新加载')
    if (incoming) {
      if (index<0) rows.push(incoming)
      else rows[index]=incoming
    } else {
      if (index<0) throw new Error('找不到待删除卡牌')
      rows.splice(index,1)
    }
    const used = keys(rows)
    for (const [key,src] of assets) if (used.has(key) && !(await images.get(key))) await images.put(src,key)
    await images.bulkDelete([...before].filter(key=>!used.has(key)))
    await library.put(rows,'cards')
    return restore(rows)
  })
}
