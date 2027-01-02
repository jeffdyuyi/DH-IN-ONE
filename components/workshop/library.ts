import Dexie from 'dexie'
import { originals, type CardData, type LibraryItem } from './types'

const fields = ['workshopArt','workshopBack','icon'] as const
type Asset = typeof fields[number]
type Stored = LibraryItem & { images?: Partial<Record<Asset | `source:${Asset}`,string>> }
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
      const sourceId=refs?.[`source:${key}`]
      if (sourceId && byId.get(sourceId)) data[originals]={...data[originals],[key]:byId.get(sourceId)}
      const id = refs?.[key]
      if (!id) continue
      const src = byId.get(id)
      if (!src) throw new Error('图片缺失，已停止写入：'+row.id+' · '+key)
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
  async function store(src:string) {
    const digest = await crypto.subtle.digest('SHA-256',new TextEncoder().encode(src))
    const id = Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('')
    assets.set(id,src)
    return id
  }
  for (const key of fields) {
    const src=data[key]
    if (!src?.startsWith('data:image/')) continue
    refs[key]=await store(src)
    const original=data[originals]?.[key]
    if(original && original!==src)refs[`source:${key}`]=await store(original)
    Reflect.deleteProperty(data,key)
  }
  delete data[originals]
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
      else {
        const previous=rows[index]
        // Editable PNG and JSON intentionally omit local originals. Keep them only
        // for an unchanged rendered asset in the same slot on the same card.
        for(const key of fields){
          const source=`source:${key}` as const
          const refs=incoming.images
          if(refs?.[key] && refs[key]===previous.images?.[key] && !refs[source] && previous.images[source])
            refs[source]=previous.images[source]
        }
        incoming.updatedAt=Math.max(incoming.updatedAt,(previous.updatedAt??0)+1)
        rows[index]=incoming
      }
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
