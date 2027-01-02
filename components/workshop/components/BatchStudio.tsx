import React, { useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { CardLayout, CardData, CardType, LibraryItem } from '../types'
import { applySuite, styleOnly, applyStyle, classify, commit, differences, forGroup, Group, groups, importFile, message, newGroup, Row, saveGroup, stage } from '../batch'
import { albumEntry, albumHtml } from '../album'
import { editablePngWarning, cardPngs, pngName, downloadFile, presets } from '../utils'
import { dimensions, defaultLayout, themes, cardWarnings, switchMode } from '../layout'
import { TOOL_CONFIG } from '../constants'
import { convertToCCPack } from '../ccExporter'
import { convertToFvttJson, isFvttCompatible } from '../fvttExporter'
import CardEditor from './CardEditor'
import CardPreview from './CardPreview'
import { paperDefaults, printPair, PrintOptions, PrintPair, PrintSheets } from './PrintSheets'

const box = 'rounded-xl bg-white dark:bg-zinc-900 border border-slate-300 dark:border-zinc-700 p-4 space-y-3 min-w-0'
const bar = 'flex flex-wrap items-center gap-2'
const btn = 'rounded-md border border-slate-400/60 px-3 py-1.5 hover:bg-sky-500/10 disabled:opacity-40'
const primary = 'rounded-md bg-sky-700 px-3 py-1.5 text-white disabled:opacity-40'
const input = 'rounded border border-slate-400/60 bg-white dark:bg-zinc-900 p-1.5 min-w-0 max-w-full'
const json = (value: unknown) => JSON.stringify(value, null, 2)
function download(data: unknown, name: string) {
  downloadFile(new Blob([json(data)], { type: 'application/json' }), name + '.json')
}
const formats = {
  album:'制作卡册 · 离线 HTML',
  pure:'发给玩家 · 纯图片 PNG',
  webp:'轻量分享 · WebP',
  print: '实体打印 · A4 / PDF',
  json: '备份数据 · JSON',
  png: '继续编辑 · 可编辑 PNG',
  cc: '接入车卡器 · 卡包',
  fvtt: '接入 Foundry VTT · FVTT',
}
type Format = keyof typeof formats
type Props = {library:LibraryItem[];close:()=>void} & (
  {single:CardData;initial?:never;update?:never} |
  {single?:undefined;initial:Set<string>;update:(items:LibraryItem[])=>void}
)

function fromLibrary(item: LibraryItem) {
  return stage(item.data, '本地库', item.data)
}

// A broken legacy template must not unmount the queue or discard other edits.
class CardBoundary extends React.Component<{ children: React.ReactNode }, { error: string }> {
  state = { error: '' }
  static getDerivedStateFromError(error: unknown) {
    return { error: message(error) || '数据格式异常' }
  }
  render() {
    return this.state.error
      ? <p role="alert">无法显示此卡，请核对原始字段。{this.state.error}</p>
      : this.props.children
  }
}

function Gallery({items,open}:{items:{card:CardData;index:number;issues:string[]}[];open:(index:number)=>void}){
  const [theme,setTheme]=useState('')
  const [kind,setKind]=useState('')
  const [issuesOnly,setIssues]=useState(false)
  const [side,setSide]=useState('front')
  const [scale,setScale]=useState(48)
  const [equal,setEqual]=useState(true)
  const [page,setPage]=useState(0)
  const [measured,setMeasured]=useState<Record<number,string>>({})
  const gallery=useRef<HTMLDivElement>(null)
  const filtered=items.filter(({card,index,issues})=>(!theme||(card.workshopLayout?.theme??'classic')===theme)&&(!kind||card.type===kind)&&(!issuesOnly||issues.length||measured[index]))
  const last=Math.max(0,Math.ceil(filtered.length/12)-1)
  const start=Math.min(page,last)*12
  React.useEffect(()=>{
    const el=gallery.current!
    function read(){
      const changes:Record<number,string>={}
      el.querySelectorAll<HTMLElement>('[data-tile]').forEach(tile=>{
        const errors=Array.from(tile.querySelectorAll<HTMLElement>('[data-face]'),f=>f.dataset.layoutError).filter(Boolean)
        if(errors.length)changes[Number(tile.dataset.tile)]=errors.join('，')
      })
      if(Object.keys(changes).length)setMeasured(prev=>Object.entries(changes).every(([k,v])=>prev[+k]===v)?prev:{...prev,...changes})
    }
    const observer=new MutationObserver(read)
    observer.observe(el,{subtree:true,attributes:true,attributeFilter:['data-layout-error'],childList:true})
    read();return ()=>observer.disconnect()
  },[])
  return <div ref={gallery} className="space-y-3 mt-3">
    <div className={bar}>
      <select className={input} aria-label="筛选卡种" value={kind} onChange={e=>{setKind(e.target.value);setPage(0)}}>
        <option value="">全部卡种</option>{Object.values(CardType).map(t=><option key={t} value={t}>{TOOL_CONFIG[t].label}</option>)}
      </select>
      <select className={input} aria-label="筛选主题" value={theme} onChange={e=>{setTheme(e.target.value);setPage(0)}}>
        <option value="">全部主题</option>{Object.entries(themes).map(([k,[v]])=><option value={k} key={k}>{v}</option>)}
      </select>
      <select className={input} aria-label="统一翻面" value={side} onChange={e=>setSide(e.target.value)}>
        <option value="front">正面</option><option value="back">背面</option><option value="both">正反面对照</option>
      </select>
      <label>缩放 {scale}% <input type="range" min={25} max={100} value={scale} onChange={e=>setScale(+e.target.value)}/></label>
      <label><input type="checkbox" checked={equal} onChange={e=>setEqual(e.target.checked)}/> 等宽</label>
      <label><input type="checkbox" checked={issuesOnly} onChange={e=>{setIssues(e.target.checked);setPage(0)}}/> 仅问题卡</label>
      <span>{filtered.length} 张 · {start/12+1}/{last+1}</span>
      <button className={btn} disabled={!start} onClick={()=>setPage(start/12-1)}>上一页</button>
      <button className={btn} disabled={start/12===last} onClick={()=>setPage(start/12+1)}>下一页</button>
    </div>
    <p className="text-xs">每页最多 12 张，布局检查覆盖已展示的卡面。点击卡片进入暂存编辑。</p>
    <style>{`.workshop-gallery button{display:none}
      .workshop-gallery [data-reverse]:has(.dh-face:not([data-duplex])){aspect-ratio:5/7;display:grid;place-content:center;border:1px dashed #94a3b8}
      .workshop-gallery [data-reverse]:has(.dh-face:not([data-duplex])) .dh-face{display:none}
      .workshop-gallery [data-reverse]:has(.dh-face:not([data-duplex]))::after{content:"无背面";display:block;text-align:center;font-size:24px}`}</style>
    <div className="workshop-gallery flex items-start gap-4 flex-wrap">
      {filtered.slice(start,start+12).map(({card,index,issues})=>{
        const width=dimensions(card.workshopLayout??defaultLayout,card.type).width
        const ratio=scale/100*(equal?400/width:1)
        return <div key={index} data-tile={index} className="cursor-pointer max-w-full overflow-auto rounded-lg border border-slate-400/30 p-2 hover:border-sky-500" role="button" tabIndex={0}
          onClick={()=>open(index)} onKeyDown={e=>{if(e.key==='Enter')open(index)}}>
          <div className="font-bold mb-1">{index+1} · {card.name||'未命名'}</div>
          <div className="flex gap-2 items-start">{(side==='both'?['front','back']:[side]).map(s=>
            <div key={s} data-reverse={s==='back'||undefined} style={{zoom:ratio,width,flexShrink:0}}>
              <CardBoundary><CardPreview data={card} exportBack={s==='back'} elementId={'tile-'+index+'-'+s}/></CardBoundary>
            </div>)}</div>
          <p className="text-xs text-amber-700">{[...issues,measured[index]].filter(Boolean).join('，')}</p>
        </div>
      })}
    </div>
  </div>
}

export default function BatchStudio({ single, library, initial, update, close }: Props) {
  const [rows, setRows] = useState<Row[]>(() => single?[stage(single,'当前卡牌')]:library.filter(i => initial.has(i.id)).map(fromLibrary))
  const [index, setIndex] = useState(0)
  const [filter, setFilter] = useState('')
  const [creator, setCreator] = useState('')
  const [owner, setOwner] = useState('')
  const [notice, setNotice] = useState('')
  const [progress, setProgress] = useState('')
  const cancel = useRef(false)
  const [group, setGroup] = useState(newGroup)
  const [gallery,setGallery]=useState(false)
  const [suite,setSuite]=useState('')
  const [cover,setCover]=useState('')
  const [replaceLook,setReplaceLook]=useState(false)
  const [generation,bump]=React.useReducer(n=>n+1,0)
  type Snapshot={rows:Row[];group:Group}
  const history=useRef<{list:Snapshot[];index:number}>({list:[],index:0}).current
  const here=history.list[history.index]
  const active=here?.group===group && here.rows===rows
  const canUndo=active&&history.index>0
  const canRedo=active&&history.index<history.list.length-1
  function stageBatch(nextRows:Row[],nextGroup:Group){
    history.list=active?history.list.slice(0,history.index+1):[{rows,group}]
    history.list.push({rows:nextRows,group:nextGroup})
    if(history.list.length>12)history.list.shift()
    history.index=history.list.length-1
    setRows(nextRows);setGroup(nextGroup);bump()
  }
  function restoreBatch(offset:number){
    const next=history.list[history.index+offset]
    if(!active||!next)return
    history.index+=offset
    setRows(next.rows);setGroup(next.group);bump()
  }
  const [saved, setSaved] = useState<Group[]>(() => { try { return single?[]:groups() } catch { return [] } })
  const [currentFormat, setFormat] = useState<Format>(single?'print':'pure')
  const [paper,setPaper] = useState(paperDefaults)
  const [book,setBook]=useState(0)
  const [books,setBooks]=useState<{entries:string[];name:string;ids:string[]}[]>([])
  const reader=useRef<HTMLIFrameElement>(null)
  const [storageError,setStorageError]=useState(false)
  const album=books[book]
  const previewBook=useMemo(()=>{
    if(!album)return
    const keys=album.ids.map(id=>'dh.workshop.favorite:'+id)
    let favorites:boolean[]|undefined
    try{favorites=keys.map(key=>localStorage.getItem(key)==='1')}catch{/* Storage unavailable: use temporary stars. */}
    const offline=new Blob([albumHtml(album.name,album.entries)],{type:'text/html;charset=utf-8'})
    return {keys,offline,temporary:!favorites,html:albumHtml(album.name,album.entries,favorites)}
  },[album])
  React.useEffect(()=>{
    if(!previewBook||previewBook.temporary)return
    function receive(e:MessageEvent){
      if(!reader.current || e.source!==reader.current.contentWindow || e.data?.type!=='workshop:favorite')return
      const {index,active}=e.data
      if(!Number.isInteger(index)||index<0||index>=previewBook!.keys.length||typeof active!=='boolean')return
      const key=previewBook!.keys[index]
      try{
        if(active)localStorage.setItem(key,'1')
        else localStorage.removeItem(key)
      }catch{setStorageError(true)}
    }
    window.addEventListener('message',receive)
    return ()=>window.removeEventListener('message',receive)
  },[previewBook])
  const [volume,setVolume]=useState(20)
  const [sheets,setSheets] = useState<PrintPair[]>([])
  const [omitted,setOmitted] = useState<string[]>([])
  const [print, setPrint] = useState<{card: CardData; back: boolean; key: string}>()
  const [preset, setPreset] = useState('')
  const [override, setOverride] = useState(false)
  const [presetType, setPresetType] = useState(CardType.LOOT)
  const styles = useMemo(() => {
    try { return single?null:presets(presetType) } catch { return null }
  }, [presetType,single])
  const labels = useMemo(() => single?[]:classify(rows, library), [rows, library,single])
  const visible = rows.map((r,i) => ({ r,i })).filter(({r,i}) =>
    [r.card?.name, r.card?.type, r.card && TOOL_CONFIG[r.card.type].label, labels[i], r.source, r.error, r.output, r.local, r.sync].join(' ').toLowerCase().includes(filter.toLowerCase()))
  const current = rows[index]
  const selected = rows.filter((r): r is Row & {card:CardData} => !!r.card && r.selected && r.decision !== 'skip')
  const existing = new Map(library.map(i => [i.id, i]))
  const effective = (card: CardData) => forGroup(card, group, existing)
  const preview = current?.card && effective(current.card)
  const unsupported = selected.filter(r => !isFvttCompatible(r.card.type))
  const patch = (key: string, changes: Partial<Row>) =>
    setRows(prev => prev.map(r => r.key === key ? { ...r, ...changes } : r))
  const stop = () => { cancel.current = true }
  function append(items: Row[]) {
    if (!items.length) { setNotice('没有可新增的条目'); return }
    setIndex(rows.length)
    setFilter('')
    setRows(prev => [...prev, ...items])
  }
  function bulk(change: (c: CardData) => CardData) {
    stageBatch(rows.map(r => r.card && r.selected && r.decision !== 'skip'
      ? { ...r, card: change(r.card), output: undefined, render: undefined, local: undefined } : r),group)
  }
  function persist(next: Group, remove = false) {
    try {
      const list = saveGroup(next, saved, remove)
      setSaved(list)
      setGroup(remove ? newGroup() : list.find(g=>g.id===next.id)!)
      setNotice(remove ? '卡组已移除，原卡保留' : '已保存卡组及顺序')
    } catch (e) { setNotice(message(e)) }
  }
  function load(next: Group) {
    if (rows.length && !confirm('替换暂存区？未入库的改动将丢失。')) return
    setGroup(next)
    setFilter('')
    setIndex(0)
    setRows(next.ids.map(id => {
      const item = existing.get(id)
      return item ? fromLibrary(item) : { key:id, source:id, selected:false, error:'原卡不存在' }
    }))
    setNotice('')
  }
  async function run(job: () => Promise<void>) {
    cancel.current = false
    setProgress('正在准备')
    setNotice('')
    try { await job() } catch (e) { setNotice(message(e)) }
    finally {
      if (cancel.current) setNotice('已停止后续任务，已完成的结果保留。')
      setPrint(undefined)
      setProgress('')
    }
  }
  async function save(syncOnly = false) {
    if(!update)return
    const tasks = selected.filter(r => syncOnly ? r.sync?.startsWith('失败') :
      !r.expected || differences(r.expected,r.card).length)
    if (!tasks.length) { setNotice('没有需要处理的选中卡牌'); return }
    let shared: Group[]
    try {
      shared = syncOnly ? [] : groups().filter(g => tasks.some(r => r.expected && r.decision !== 'copy' && g.ids.includes(r.card.id)))
    } catch(e) { setNotice(message(e)); return }
    if (!syncOnly && !confirm('确认入库？完全重复项默认跳过。\n' +
      (shared.length ? '共享原卡的卡组也会更新：' + shared.map(g=>g.name).join('、') + '\n' : '') +
      tasks.slice(0,12).map(r => r.card.name + ' · ' + (r.decision === 'copy' ? '另存' : differences(r.expected,r.card).join('、'))).join('\n') +
      '\n共 ' + tasks.length + ' 项')) return
    await run(async () => {
      for (const [i, row] of tasks.entries()) {
        if (cancel.current) break
        setProgress('保存 ' + (i+1) + '/' + tasks.length)
        try {
          const result = await commit(row,syncOnly)
          if (!result) { patch(row.key,{local:'已跳过重复',selected:false}); continue }
          if (!syncOnly) {
            update(result.library)
            patch(row.key,{card:result.card, expected:result.card, local:'已入库', decision:undefined, sync:'同步中'})
          }
          patch(row.key,{sync:await result.synced ? '已同步' : '失败 · 公共库'})
        } catch (e) {
          patch(row.key,{[syncOnly ? 'sync':'local']:'失败 · '+ message(e)})
        }
      }
    })
  }
  async function output(retry: boolean,format:Format=currentFormat) {
    const tasks = selected.filter(r => !retry || r.output?.startsWith(format + ' 失败'))
    if (!tasks.length) { setNotice('没有匹配的任务'); return }
    if (!single && !confirm(formats[format] + '。\n共 ' + tasks.length + ' 张，导出当前暂存内容。' +
      (format==='png'?editablePngWarning:'')+
      (format === 'fvtt' ? '不支持的卡牌将跳过。' : ''))) return
    await run(async () => {
      const entries:string[]=[]
      const zip = ['png','pure','webp','fvtt'].includes(format) ? new (await import('jszip')).default() : null
      const name = group.name.trim() || single?.name || '工坊卡组'
      const meta = {name, author:group.author, version:group.version, description:group.source}
      const done: typeof tasks = []
      const pairs:PrintPair[]=[]
      const ids = new Set<string>()
      for (const [i,r] of tasks.entries()) {
        if (cancel.current) break
        setProgress('导出 ' + (i+1) + '/' + tasks.length)
        let card = effective(r.card)
        if(format==='print'){
          card=switchMode(card,true)
          const layout=card.workshopLayout!
          card={...card,workshopLayout:{...layout,printSize:layout.printSize??{width:paper.width,height:paper.height}}}
        }
        const file = (i+1) + '-' + (card.name || '未命名').replace(/[\\/:*?"<>|]/g,'_')
        try {
          if (format === 'png' || format==='webp'||format==='pure'||format==='album'||format === 'print') {
            const mount = (back: boolean) => {
              flushSync(() => setPrint({card,back,key:r.key}))
              const el=document.getElementById('batch-print')
              if (!el) throw new Error('当前卡牌模板无法渲染')
              return el
            }
            if(format==='print') pairs.push(await printPair(card,paper,mount))
            else {
              const kind=format==='album'?'webp':format
              const root=mount(false)
              const front=await cardPngs(root.id,card,kind)
              const back=root.closest('[data-duplex]') ? await cardPngs(mount(true).id,card,kind) : []
              if(format==='album'){
                entries.push(await albumEntry(card,front,back,back.length?mount(false):root))
              }else{
                for(const [parts,suffix] of [[front,''],[back,'-背面']] as const)
                  parts.forEach((blob,j)=>zip!.file(pngName(file+suffix,j,parts.length,kind),blob))
              }
            }
            patch(r.key,{render:'已渲染'})
          } else if (format === 'fvtt') {
            if (!isFvttCompatible(card.type)) { patch(r.key,{output:'FVTT 不支持'}); continue }
            zip!.file(file+'.json',json(convertToFvttJson(card)))
          } else if (format === 'cc') {
            const pack = convertToCCPack([card],meta)
            const keys = Object.values(pack).flatMap(v => Array.isArray(v) ? v.map(item => item.id) : [])
            if (!keys.length) throw new Error('没有可转换条目')
            if (keys.some(k=>ids.has(k))) throw new Error('卡包内生成 ID 重复，请修改名称')
            keys.forEach(k=>ids.add(k))
          }
          done.push(r)
          patch(r.key,{output:format+' 待打包'})
        } catch (e) {
          patch(r.key,{output:format+' 失败 · '+message(e), ...(['png','pure','webp','album','print'].includes(format) ? {render:'渲染失败'} : {})})
        }
        if (format === 'png' || format==='print' || i % 8 === 0) await new Promise(resolve => setTimeout(resolve,0))
      }
      if (!done.length) return
      if(format==='album'){
        const count=Math.ceil(entries.length/volume)
        const books=Array.from({length:count},(_,i)=>{
          const title=name+(count>1?' · '+(i+1):'')
          const start=i*volume
          return {name:title,entries:entries.slice(start,start+volume),ids:done.slice(start,start+volume).map(r=>r.card.id)}
        })
        setStorageError(false)
        setBooks(books)
        setBook(0)
        if(entries.length!==tasks.length)alert('已生成 '+entries.length+' 张，未收录 '+(tasks.length-entries.length)+' 张。请查看处理报告。')
        done.forEach(r=>patch(r.key,{output:'卡册已生成'}))
        return
      }
      if(format==='print'){
        done.forEach(r=>patch(r.key,{output:'已拼版'}))
        setOmitted(tasks.filter(r=>!done.includes(r)).map(r=>r.card.name||r.card.id))
        setSheets(pairs)
        return
      }
      try {
        const cards = done.map(r=>effective(r.card))
        if (zip) downloadFile(await zip.generateAsync({type:'blob'}),name+'-'+format+'.zip')
        else download(format === 'cc' ? convertToCCPack(cards,meta) : cards,name+'-'+format)
        done.forEach(r => patch(r.key,{output:format+' 已请求下载'}))
      } catch (e) {
        done.forEach(r=>patch(r.key,{output:format+' 失败 · '+message(e)}))
      }
    })
  }

  return <main className="min-h-full bg-slate-100 dark:bg-zinc-950 text-slate-900 dark:text-zinc-100 p-3 md:p-6 text-sm space-y-4">
    <header className={bar}>
      <button className={btn} disabled={!!progress} onClick={() => {
        if (single || !rows.length || confirm('退出暂存区？未保存的修改和结果记录将清除。')) close()
      }}>{single?'← 返回编辑':'← 返回卡库'}</button>
      <h1 className="text-xl font-bold break-all">{single?'导出 · '+single.name:'批量制卡'}</h1>
      {!single && <span>{rows.length} 项 · 选中 {selected.length} · 异常 {rows.filter(r=>r.error || [r.sync,r.output,r.local].some(t=>t?.includes('失败'))).length}</span>}
      {single && <span role="alert">{current?.error||current?.output}</span>}
      {progress && <><strong>{progress}</strong><button className={btn} onClick={stop}>停止后续任务</button></>}
      <span role="status" className="text-amber-700 dark:text-amber-300">{notice}</span>
    </header>
    <fieldset disabled={!!progress} className="min-w-0 space-y-4">
      {!single && <><section className={box}>
        <div className={bar}>
          <label className={primary}>导入文件
            <input hidden multiple type="file" accept=".json,.png,.csv,.tsv,.md" onChange={e=>{
              const files = Array.from(e.target.files ?? [])
              e.target.value = ''
              void run(async()=>{
                const list: Row[] = []
                for (const f of files) {
                  if (cancel.current) break
                  setProgress('读取 '+f.name)
                  list.push(...await importFile(f))
                }
                if (list.length) append(list)
              })
            }}/>
          </label>
          <button className={btn} onClick={()=>append(library.filter(item=>!rows.some(r=>r.expected?.id===item.id)).map(fromLibrary))}>带入本地库</button>
          <select className={input} aria-label="打开卡组" value={saved.some(g=>g.id===group.id)?group.id:''}
            onChange={e=>load(saved.find(g=>g.id===e.target.value) ?? newGroup())}>
            <option value="">新卡组</option>{saved.map(g=><option key={g.id} value={g.id}>{g.name} · {g.ids.length}</option>)}
          </select>
          {!!rows.length && <button className={btn} onClick={()=>load(newGroup())}>清空暂存</button>}
          <span>支持 JSON 单卡或数组、工坊 PNG、CSV、TSV 和 Markdown 表格</span>
        </div>
        <details><summary className="cursor-pointer">表头映射与导入说明</summary>
          <p>第一行填写工坊英文字段或中文表头，例如 类型、名称、特性、描述、作者、归属。类型可填 loot、consumable、domain 或工坊类别名称。数组列填 JSON。未识别列可在问题行中修改键名后重新检查。导入不写库。</p>
        </details>
        {!!rows.length && <div className={bar}>
          {(['name','author','source','version'] as const).map((k,i)=><input key={k} className={input+' w-32'} placeholder={['卡组名称','作者','来源','版本'][i]} aria-label={['卡组名称','作者','来源','版本'][i]} value={group[k]} onChange={e=>setGroup({...group,[k]:e.target.value})}/>)}
          <button className={btn} onClick={()=>{
            const ids = rows.flatMap(r=>r.card && r.expected && existing.has(r.card.id) ? [r.card.id]:[])
            if (!ids.length) { setNotice('请先带入或保存本地卡牌'); return }
            const removed = group.ids.filter(id=>!ids.includes(id))
            if (confirm('按暂存顺序保存全部 '+new Set(ids).size+' 张已入库卡的引用（含未勾选项）。仅保存组内样式，不写入暂存内容。移出 '+removed.length+' 张，不删除原卡。'))
              persist({...group,ids:Array.from(new Set(ids))})
          }}>保存卡组与顺序</button>
          {saved.some(g=>g.id===group.id) && <button className={btn} onClick={()=>{if(confirm('仅删除卡组，保留原卡？'))persist(group,true)}}>删除卡组</button>}
        </div>}
      </section>
      {!!rows.length && <><section className={box}>
        <div className={bar}>
          <strong>批量修改</strong>
          <input className={input+' w-32'} placeholder="作者" value={creator} onChange={e=>setCreator(e.target.value)}/>
          <input className={input+' w-32'} placeholder="归属" value={owner} onChange={e=>setOwner(e.target.value)}/>
          <button className={btn} disabled={!creator&&!owner} onClick={()=>bulk(c=>({...c,...(creator?{creator}:{}),...(owner?{owner}:{})}))}>暂存修改</button>
          <button className={primary} onClick={()=>save()}>确认选中项入库</button>
          {rows.some(r=>r.sync?.startsWith('失败')) && <button className={btn} onClick={()=>save(true)}>重试同步</button>}
        </div>
        <details><summary className="cursor-pointer py-2 font-semibold">排版模板</summary><div className={bar}>
          <select className={input} value={presetType} onChange={e=>{setPresetType(e.target.value as CardType);setPreset('')}}>
            {Object.values(CardType).map(t=><option key={t} value={t}>{TOOL_CONFIG[t].label}</option>)}
          </select>
          <select className={input} value={preset} onChange={e=>setPreset(e.target.value)}>
            <option value="">{styles ? '选择已存模板' : '模板读取失败'}</option>
            {Array.from(styles?.keys() ?? []).map(n=><option key={n}>{n}</option>)}
          </select>
          <label><input type="checkbox" checked={override} onChange={e=>setOverride(e.target.checked)}/> 覆盖单卡微调</label>
          <button className={btn} disabled={!preset} onClick={()=>{
            const layout = styles?.get(preset)
            if (!layout) return
            const targets = selected.filter(r=>group.ids.includes(r.card.id)&&r.card.type===presetType)
            if (!targets.length) { setNotice('先保存卡组并选择组内对应类型的卡牌'); return }
            if (!confirm('应用到 '+targets.length+' 张，跳过 '+(selected.length-targets.length)+' 张。'+(override?'覆盖微调':'保留微调')+'。保存卡组后持久化。')) return
            stageBatch(rows,applyStyle(group,targets.map(r=>r.card.id),{type:presetType,layout,override}))
          }}>预览组内效果</button>
          <button className={btn} onClick={()=>stageBatch(rows,applyStyle(group,selected.map(r=>r.card.id)))}>移除排版模板</button>
        </div></details>
      </section>
      <section className={box}>
        <div className={bar}>
          <strong>卡组外观</strong>
          <select aria-label="美术套装" className={input} value={suite} onChange={e=>setSuite(e.target.value)}>
            <option value="">取当前卡外观</option>
            {Object.entries(themes).map(([k,[name]])=><option value={k} key={k}>{name}</option>)}
          </select>
          <select aria-label="套装卡背" className={input} value={cover} onChange={e=>setCover(e.target.value)}>
            <option value="">沿用各卡卡背</option>
            {library.filter(i=>i.data.workshopBack).map(i=><option key={i.id} value={i.id}>{i.data.name} · 卡背</option>)}
          </select>
          <label><input type="checkbox" checked={replaceLook} onChange={e=>setReplaceLook(e.target.checked)}/> 替换同项外观和所选背图</label>
          <button className={primary} disabled={!selected.length||(!suite&&!current?.card)} onClick={()=>{
            const base:CardLayout=suite?{version:4 as const,theme:suite as CardLayout['theme']}:styleOnly(preview?.workshopLayout??defaultLayout)
            const ids=selected.map(r=>r.card.id)
            delete base.backMode
            delete base.backText
            delete base.backBadge
            const next=applySuite(group,ids,{layout:base,backId:cover||undefined,override:replaceLook})
            const conflicts=selected.filter(({card})=>cardWarnings(card).length||card.workshopLayout?.regions||card.workshopLayout?.fixed).length
            const protectedCount=selected.filter(({card})=>card.workshopBack||Object.keys(styleOnly(card.workshopLayout??defaultLayout)).length>1).length
            if(confirm('应用至 '+ids.length+' 张 · '+(suite?'仅主题':'主题、边框、徽章、水印和工艺')+(cover?'，含所选背图':'')+'。已有外观或背图 '+protectedCount+' 张，'+(replaceLook?'覆盖指定项':'保留单卡微调')+'。需复核字段或锁定区域 '+conflicts+' 张，重新压缩 0 张。仅预览与导出生效，保存卡组后记住。'))stageBatch(rows,next)
          }}>应用外观</button>
          <button className={btn} disabled={!group.suites?.length} onClick={()=>stageBatch(rows,applySuite(group,selected.map(r=>r.card.id)))}>移除外观</button>
          <button className={btn} disabled={!canUndo} onClick={()=>restoreBatch(-1)}>撤销批量</button>
          <button className={btn} disabled={!canRedo} onClick={()=>restoreBatch(1)}>重做批量</button>
        </div>
        <p className="text-xs">套装不改写原卡及区域顺序。保存卡组只记录已入库卡牌的引用。背图引用来源卡，关闭装饰卡背或已有规则续文时不显示。</p>
        <button className={btn} onClick={()=>setGallery(!gallery)}>{gallery?'收起平铺':'卡组平铺'}</button>
        {gallery && <Gallery key={group.id+'-'+generation} items={rows.flatMap((r,index)=>{
          if(!r.card)return []
          const card=effective(r.card)
          const backId=group.suites?.find(s=>s.ids.includes(card.id))?.backId
          const issues=cardWarnings(card)
          if(backId&&!existing.get(backId)?.data.workshopBack)issues.push('来源卡背缺失')
          if(r.error)issues.push(r.error)
          return [{card,index,issues}]
        })} open={i=>{setIndex(i);setGallery(false);requestAnimationFrame(()=>document.getElementById('batch-preview')?.scrollIntoView({block:'center'}))}}/>}
      </section>
      <div className="grid gap-4 lg:grid-cols-2">
        <section className={box}>
          <div className={bar}>
            <input className={input+' flex-1'} value={filter} onChange={e=>setFilter(e.target.value)} placeholder="名称、来源、卡种或处理状态"/>
            {[true,false].map(flag=><button key={String(flag)} className={btn} onClick={()=>{
              const keys = new Set(visible.map(v=>v.r.key))
              setRows(rows.map(r=>keys.has(r.key)&&r.card?{...r,selected:flag,decision:flag && r.decision==='skip' ? undefined : r.decision}:r))
            }}>{flag?'全选筛选项':'取消筛选项选择'}</button>)}
          </div>
          <div className="max-h-[62vh] overflow-auto divide-y divide-slate-400/30">
            {!visible.length && <p className="py-8 text-center">暂无匹配卡牌</p>}
            {visible.map(({r,i})=><div key={r.key} className={'p-2 '+(i===index?'bg-sky-500/10':'')}>
              <div className={bar}>
                <input type="checkbox" disabled={!r.card} checked={r.selected} onChange={e=>patch(r.key,{selected:e.target.checked,decision:r.decision==='skip'?undefined:r.decision})}/>
                <button className="font-bold flex-1 text-left break-all" onClick={()=>setIndex(i)}>{i+1}. {r.card?.name || '未命名'} · {labels[i]}</button>
                {[-1,1].map(by=><button key={by} className={btn} disabled={!rows[i+by]} onClick={()=>{
                  const next=rows.slice()
                  next.splice(i,1)
                  next.splice(i+by,0,r)
                  setRows(next);setIndex(i+by)
                }}>{by<0?'↑':'↓'}</button>)}
                <button className={btn} onClick={()=>{setRows(rows.filter(v=>v!==r));setIndex(Math.max(0,Math.min(i<index?index-1:index,rows.length-2)))}}>移出</button>
              </div>
              <p className="break-all text-xs mt-1">{[r.source,r.card?.id,r.error,r.local,r.sync,r.render,r.output].filter(Boolean).join(' · ')}</p>
              {r.card && !r.expected && <select className={input+' mt-1'} value={r.decision ?? ''} onChange={e=>{
                const decision = e.target.value as Row['decision']
                patch(r.key,{decision:decision||undefined,selected:decision!=='skip'})
              }}>
                <option value="">自动 · 重复跳过，冲突暂停</option>
                <option value="skip">跳过</option><option value="copy">另存为新 ID</option>
              </select>}
              {r.card && !r.expected && existing.has(r.card.id) && <button className={btn} onClick={()=>{
                const old=existing.get(r.card!.id)!.data
                if (confirm('覆盖 '+old.name+'？差异字段：'+differences(old,r.card!).join('、')+'。仍需确认入库。'))
                  patch(r.key,{expected:old,decision:'replace',selected:true})
              }}>允许覆盖</button>}
            </div>)}
          </div>
        </section>
        <section className={box}>
          {current ? <>
            <div className={bar}>
              <button className={btn} disabled={!visible.some(v=>v.i<index)} onClick={()=>setIndex(visible.filter(v=>v.i<index).at(-1)!.i)}>上一张</button>
              <button className={btn} disabled={!visible.some(v=>v.i>index)} onClick={()=>setIndex(visible.find(v=>v.i>index)!.i)}>下一张</button>
              <span className="break-all">{current.source}</span>
            </div>
            {current.card && preview ? <>
              <p>{cardWarnings(current.card).join(' · ') || '未发现已检查字段的问题'}</p>
              <p className="break-all">入库差异 · {differences(current.expected,current.card).join('、') || '无'}</p>
              {current.expected && <details><summary className="cursor-pointer">查看原值与暂存值</summary>
                {differences(current.expected,current.card).map(key=>{
                  const field = key as keyof CardData
                  return <div key={key} className="break-all my-2"><strong>{key}</strong>
                    <pre className="whitespace-pre-wrap text-xs">{json(current.expected?.[field]) ?? '未设置'} → {json(current.card?.[field]) ?? '未设置'}</pre>
                  </div>
                })}
              </details>}
              <CardBoundary key={current.key}>
              <details><summary className="cursor-pointer">编辑当前卡牌</summary>
                <CardEditor library={library} data={current.card} onChange={card=>patch(current.key,{card,output:undefined,render:undefined,local:undefined})}/>
              </details>
              <div className="overflow-auto"><CardPreview data={preview} elementId="batch-preview"/></div>
              </CardBoundary>
              <button className={btn} onClick={()=>{
                const raw = prompt('修正当前卡的 JSON，仅影响暂存内容。修改 ID 会重新判定冲突。',JSON.stringify(current.card))
                if (!raw) return
                try {
                  const fixed = stage(JSON.parse(raw),current.source)
                  if (!fixed.card) { setNotice(fixed.error || '无法识别此卡'); return }
                  if (fixed.card.id === current.expected?.id) fixed.expected = current.expected
                  setRows(prev=>prev.map(r=>r.key===current.key ? fixed : r))
                  setNotice('')
                } catch(e) { setNotice(message(e)) }
              }}>修正单卡 JSON</button>
            </> : <div key={current.key}>
              <p>{current.error}</p>
              <textarea className={input+' w-full h-64'} value={current.raw??''} onChange={e=>patch(current.key,{raw:e.target.value})}/>
              <button className={btn} onClick={()=>{
                try { const fixed=stage(JSON.parse(current.raw??''),current.source); setRows(prev=>prev.map(r=>r.key===current.key?fixed:r)) }
                catch(e) { patch(current.key,{error:message(e)}) }
              }}>按单卡 JSON 重新检查</button>
            </div>}
          </> : <p>选择左侧条目以查看预览和差异。</p>}
        </section>
      </div></>}</>}
      {!!rows.length && <section className={box}>
        <div className={bar}>
          <select aria-label="导出用途" className={input} value={currentFormat} onChange={e=>setFormat(e.target.value as Format)}>
            {Object.entries(formats).filter(([k])=>!single||['album','print','fvtt','cc'].includes(k)).map(([k,v])=><option key={k} value={k}>{v}</option>)}
          </select>
          <button className={primary} onClick={()=>output(false)}>{single?currentFormat==='print'?'预览拼版':currentFormat==='album'?'生成卡册':'导出':'导出选中项'}</button>
          {!single && <>{currentFormat!=='album' && <button className={btn} onClick={()=>output(false,'album')}>阅读选中卡牌</button>}
          {rows.some(r=>r.output?.startsWith(currentFormat+' 失败')) && <button className={btn} onClick={()=>output(true)}>重试失败项</button>}
          <button className={btn} onClick={()=>download(rows.map(({source,card,error,local,sync,render,output},i)=>({
            source,id:card?.id,status:labels[i],warnings:card&&cardWarnings(card),error,local,sync,render,output
          })),'工坊处理报告')}>下载报告</button></>}
        </div>
        {!single && currentFormat==='album' && <label>每册张数 <input type="number" className={input+' w-20'} min={1} max={100} value={volume} onChange={e=>setVolume(Math.min(100,Math.max(1,Math.floor(+e.target.value)||1)))}/> 仅含选中卡的成品图、卡名与分类。大卡组建议分批勾选。</label>}
        {currentFormat==='print' && <PrintOptions options={paper} change={setPaper}/>}
        {currentFormat==='fvtt' && <p>不支持 {unsupported.length} 张 · {unsupported.map(r=>r.card.name).join('、')}</p>}
        {currentFormat==='cc' && <p>使用卡组名称、作者和版本生成卡包。同名条目可能产生相同 ID，需改名后重试。</p>}
      </section>}
    </fieldset>
    {album && previewBook && <div className="fixed inset-0 z-50 flex flex-col bg-slate-950 text-white">
      <div className="flex gap-3 flex-wrap items-center p-2">
        {books.length>1 && <select className="bg-slate-800" value={book} onChange={e=>setBook(+e.target.value)}>{books.map((b,i)=><option key={i} value={i}>第 {i+1} 册</option>)}</select>}
        <button className={primary} onClick={()=>downloadFile(previewBook.offline,album.name+'.html')}>下载离线卡册</button>
        <span>{(previewBook.offline.size/1048576).toFixed(2)} MB</span>
        <button onClick={()=>{setBooks([])}}>关闭卡册</button>
      </div>
      {(storageError||previewBook.temporary) && <p role="alert" className="text-amber-300 px-3">本地存储不可用，收藏更改可能仅本次有效。</p>}
      <iframe key={book} ref={reader} title="电子卡册" className="flex-1 w-full" sandbox="allow-scripts" allowFullScreen srcDoc={previewBook.html}/>
    </div>}
    {!!sheets.length && <PrintSheets pairs={sheets} omitted={omitted} options={paper} close={()=>setSheets([])}/>}
    {print && <div className="fixed top-0 pointer-events-none" style={{left:-12000}} aria-hidden>
      <CardBoundary key={print.key}>
        <CardPreview elementId="batch-print" data={print.card} exportBack={print.back}/>
      </CardBoundary>
    </div>}
  </main>
}
