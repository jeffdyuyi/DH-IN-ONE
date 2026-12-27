import React, { useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { CardData, CardType, LibraryItem } from '../types'
import { applyStyle, classify, commit, differences, forGroup, Group, groups, importFile, message, newGroup, Row, saveGroup, stage } from '../batch'
import { cardPngs, pngName, downloadFile, presets } from '../utils'
import { cardWarnings, switchMode } from '../layout'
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
  print: 'A4 拼版 · 打印或另存为 PDF',
  json: 'JSON 数组 · 保留工坊字段及有效排版',
  png: 'PNG 压缩包 · 正背面分别出图，内嵌可编辑数据',
  cc: '车卡器卡包 · 转换为规则字段或变体，不保留工坊排版',
  fvtt: 'FVTT 压缩包 · 仅映射目标系统支持的物品和 NPC 字段，不保留排版',
}
type Format = keyof typeof formats
type Props = { library: LibraryItem[]; initial: Set<string>; update: (items: LibraryItem[]) => void; close: () => void }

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

export default function BatchStudio({ library, initial, update, close }: Props) {
  const [rows, setRows] = useState<Row[]>(() => library.filter(i => initial.has(i.id)).map(fromLibrary))
  const [index, setIndex] = useState(0)
  const [filter, setFilter] = useState('')
  const [creator, setCreator] = useState('')
  const [owner, setOwner] = useState('')
  const [notice, setNotice] = useState('')
  const [progress, setProgress] = useState('')
  const cancel = useRef(false)
  const [group, setGroup] = useState(newGroup)
  const [saved, setSaved] = useState<Group[]>(() => { try { return groups() } catch { return [] } })
  const [format, setFormat] = useState<Format>('json')
  const [paper,setPaper] = useState(paperDefaults)
  const [sheets,setSheets] = useState<PrintPair[]>([])
  const [omitted,setOmitted] = useState<string[]>([])
  const [print, setPrint] = useState<{card: CardData; back: boolean; key: string}>()
  const [preset, setPreset] = useState('')
  const [override, setOverride] = useState(false)
  const [presetType, setPresetType] = useState(CardType.LOOT)
  const styles = useMemo(() => {
    try { return presets(presetType) } catch { return null }
  }, [presetType])
  const labels = useMemo(() => classify(rows, library), [rows, library])
  const visible = rows.map((r,i) => ({ r,i })).filter(({r,i}) =>
    [r.card?.name, r.card?.type, r.card && TOOL_CONFIG[r.card.type].label, labels[i], r.source, r.error, r.output, r.local, r.sync].join(' ').toLowerCase().includes(filter.toLowerCase()))
  const current = rows[index]
  const selected = rows.filter((r): r is Row & {card:CardData} => !!r.card && r.selected && r.decision !== 'skip')
  const existing = new Map(library.map(i => [i.id, i]))
  const effective = (card: CardData) => forGroup(card, group)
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
    setRows(rows.map(r => r.card && r.selected && r.decision !== 'skip'
      ? { ...r, card: change(r.card), output: undefined, render: undefined, local: undefined } : r))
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
  async function output(retry: boolean) {
    const tasks = selected.filter(r => !retry || r.output?.startsWith(format + ' 失败'))
    if (!tasks.length) { setNotice('没有匹配的任务'); return }
    if (!confirm(formats[format] + '。\n共 ' + tasks.length + ' 张，导出当前暂存内容。' +
      (format === 'fvtt' ? '不支持的卡牌将跳过。' : ''))) return
    await run(async () => {
      const zip = format === 'png' || format === 'fvtt' ? new (await import('jszip')).default() : null
      const name = group.name.trim() || '工坊卡组'
      const meta = {name, author:group.author, version:group.version, description:group.source}
      const done: typeof tasks = []
      const pairs:PrintPair[]=[]
      const ids = new Set<string>()
      for (const [i,r] of tasks.entries()) {
        if (cancel.current) break
        setProgress('导出 ' + (i+1) + '/' + tasks.length)
        let card = effective(r.card)
        if(format==='print' && card.workshopLayout){
          card=switchMode(card,true)
          const layout=card.workshopLayout!
          card={...card,workshopLayout:{...layout,printSize:layout.printSize??{width:paper.width,height:paper.height}}}
        }
        const file = (i+1) + '-' + (card.name || '未命名').replace(/[\\/:*?"<>|]/g,'_')
        try {
          if (format === 'png' || format === 'print') {
            const mount = (back: boolean) => {
              flushSync(() => setPrint({card,back,key:r.key}))
              const el=document.getElementById('batch-print')
              if (!el) throw new Error('当前卡牌模板无法渲染')
              return el
            }
            if(format==='print') pairs.push(await printPair(card,paper,mount))
            else {
              const front=await cardPngs(mount(false).id,card)
              const back=document.getElementById('batch-print')?.closest('[data-duplex]') ? await cardPngs(mount(true).id,card) : []
              front.forEach((blob,j)=>zip!.file(pngName(file,j,front.length),blob))
              back.forEach((blob,j)=>zip!.file(pngName(file+'-背面',j,back.length),blob))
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
          patch(r.key,{output:format+' 失败 · '+message(e), ...(format==='png'||format==='print' ? {render:'渲染失败'} : {})})
        }
        if (format === 'png' || format==='print' || i % 8 === 0) await new Promise(resolve => setTimeout(resolve,0))
      }
      if (!done.length) return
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

  return <main className="min-h-screen bg-slate-100 dark:bg-zinc-950 text-slate-900 dark:text-zinc-100 p-3 md:p-6 text-sm space-y-4">
    <header className={bar}>
      <button className={btn} disabled={!!progress} onClick={() => {
        if (!rows.length || confirm('退出暂存区？未保存的修改和结果记录将清除。')) close()
      }}>← 返回卡库</button>
      <h1 className="text-xl font-bold">批量制卡</h1>
      <span>{rows.length} 项 · 选中 {selected.length} · 异常 {rows.filter(r=>r.error || [r.sync,r.output,r.local].some(t=>t?.includes('失败'))).length}</span>
      {progress && <><strong>{progress}</strong><button className={btn} onClick={stop}>停止后续任务</button></>}
      <span role="status" className="text-amber-700 dark:text-amber-300">{notice}</span>
    </header>
    <fieldset disabled={!!progress} className="min-w-0 space-y-4">
      <section className={box}>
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
          <button className={btn} onClick={()=>load(newGroup())}>清空暂存</button>
          <span>支持 JSON 单卡或数组、工坊 PNG、CSV、TSV 和 Markdown 表格</span>
        </div>
        <details><summary className="cursor-pointer">表头映射与导入说明</summary>
          <p>第一行填写工坊英文字段或中文表头，例如 类型、名称、特性、描述、作者、归属。类型可填 loot、consumable、domain 或工坊类别名称。数组列填 JSON。未识别列可在问题行中修改键名后重新检查。导入不写库。</p>
        </details>
        <div className={bar}>
          {(['name','author','source','version'] as const).map((k,i)=><input key={k} className={input+' w-32'} placeholder={['卡组名称','作者','来源','版本'][i]} aria-label={['卡组名称','作者','来源','版本'][i]} value={group[k]} onChange={e=>setGroup({...group,[k]:e.target.value})}/>)}
          <button className={btn} onClick={()=>{
            const ids = rows.flatMap(r=>r.card && r.expected && existing.has(r.card.id) ? [r.card.id]:[])
            if (!ids.length) { setNotice('请先带入或保存本地卡牌'); return }
            const removed = group.ids.filter(id=>!ids.includes(id))
            if (confirm('按暂存顺序保存全部 '+new Set(ids).size+' 张已入库卡的引用（含未勾选项）。仅保存组内样式，不写入暂存内容。移出 '+removed.length+' 张，不删除原卡。'))
              persist({...group,ids:Array.from(new Set(ids))})
          }}>保存卡组与顺序</button>
          {saved.some(g=>g.id===group.id) && <button className={btn} onClick={()=>{if(confirm('仅删除卡组，保留原卡？'))persist(group,true)}}>删除卡组</button>}
        </div>
      </section>
      <section className={box}>
        <div className={bar}>
          <strong>批量修改</strong>
          <input className={input+' w-32'} placeholder="作者" value={creator} onChange={e=>setCreator(e.target.value)}/>
          <input className={input+' w-32'} placeholder="归属" value={owner} onChange={e=>setOwner(e.target.value)}/>
          <button className={btn} disabled={!creator&&!owner} onClick={()=>bulk(c=>({...c,...(creator?{creator}:{}),...(owner?{owner}:{})}))}>暂存修改</button>
          <button className={btn} onClick={()=>{if(confirm('只升级选中的旧卡排版？确认入库后生效。'))bulk(c=>c.workshopLayout?c:{...c,workshopLayout:{version:4}})}}>升级 V3</button>
          <button className={primary} onClick={()=>save()}>确认选中项入库</button>
          <button className={btn} onClick={()=>save(true)}>只重试同步失败项</button>
        </div>
        <div className={bar}>
          <strong>组内排版</strong>
          <select className={input} value={presetType} onChange={e=>{setPresetType(e.target.value as CardType);setPreset('')}}>
            {Object.values(CardType).map(t=><option key={t} value={t}>{TOOL_CONFIG[t].label}</option>)}
          </select>
          <select className={input} value={preset} onChange={e=>setPreset(e.target.value)}>
            <option value="">{styles ? '选择已存预设' : '预设读取失败'}</option>
            {Array.from(styles?.keys() ?? []).map(n=><option key={n}>{n}</option>)}
          </select>
          <label><input type="checkbox" checked={override} onChange={e=>setOverride(e.target.checked)}/> 覆盖单卡微调</label>
          <button className={btn} disabled={!preset} onClick={()=>{
            const layout = styles?.get(preset)
            if (!layout) return
            const targets = selected.filter(r=>group.ids.includes(r.card.id)&&r.card.type===presetType&&r.card.workshopLayout)
            if (!targets.length) { setNotice('先保存卡组并选择组内对应类型的 V4 卡'); return }
            if (!confirm('应用到 '+targets.length+' 张，跳过 '+(selected.length-targets.length)+' 张。'+(override?'覆盖微调':'保留微调')+'。保存卡组后持久化。')) return
            setGroup(applyStyle(group,targets.map(r=>r.card.id),{type:presetType,layout,override}))
          }}>预览组内效果</button>
          <button className={btn} onClick={()=>setGroup(applyStyle(group,selected.map(r=>r.card.id)))}>移除选中项预设</button>
        </div>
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
      </div>
      <section className={box}>
        <div className={bar}>
          <select className={input} value={format} onChange={e=>setFormat(e.target.value as Format)}>
            {Object.entries(formats).map(([k,v])=><option key={k} value={k}>{v}</option>)}
          </select>
          <button className={primary} onClick={()=>output(false)}>导出选中项</button>
          <button className={btn} onClick={()=>output(true)}>仅重试此格式失败项</button>
          <button className={btn} onClick={()=>download(rows.map(({source,card,error,local,sync,render,output},i)=>({
            source,id:card?.id,status:labels[i],warnings:card&&cardWarnings(card),error,local,sync,render,output
          })),'工坊处理报告')}>下载报告</button>
        </div>
        {format==='print' && <PrintOptions options={paper} change={setPaper}/>}
        {format==='fvtt' && <p>不支持 {unsupported.length} 张 · {unsupported.map(r=>r.card.name).join('、')}</p>}
        {format==='cc' && <p>使用卡组名称、作者和版本生成卡包。同名条目可能产生相同 ID，需改名后重试。</p>}
      </section>
    </fieldset>
    {!!sheets.length && <PrintSheets pairs={sheets} omitted={omitted} options={paper} close={()=>setSheets([])}/>}
    {print && <div className="fixed top-0 pointer-events-none" style={{left:-12000}} aria-hidden>
      <CardBoundary key={print.key}>
        <CardPreview elementId="batch-print" data={print.card} exportBack={print.back}/>
      </CardBoundary>
    </div>}
  </main>
}
