import React, {useEffect, useRef, useState} from 'react'
import {gearChanges} from '@/lib/vault/cross-flavor-equipper'
import {ExternalGearData, CardType, CardData, CardLayout, ImageSlot, LibraryItem, originals} from '../types'
import {automaticLayout, blankCard, defaultLayout, dimensions, switchMode} from '../layout'
import {ImageFormat, copyImageToClipboard, saveCardAsImage} from '../utils'
import {createPortal} from 'react-dom'
import BatchStudio from './BatchStudio'
import CardEditor from './CardEditor'
import CardPreview from './CardPreview'
import {LayoutControls} from './LayoutControls'
import {ArtworkContext} from './ArtworkInput'

const btn='rounded-md bg-slate-400/10 px-2.5 py-1.5 hover:bg-sky-500/10 disabled:opacity-40'
const pages=['内容','预览','外观'] as const

// References to immutable drafts share their images. Limit both steps and distinct image bytes.
function trim(stack:CardData[]){
  const images=new Set<string>()
  let bytes=0
  for(let i=stack.length-1;i>=0;i--){
    const c=stack[i]
    for(const src of [c.workshopArt,c.workshopBack,c.icon,...Object.values(c[originals]??{})]){
      if(src&&!images.has(src)){images.add(src);bytes+=src.length}
    }
    if(stack.length-i>40 || (i<stack.length-1 && bytes>48*1024*1024)){stack.splice(0,i+1);break}
  }
}

function useEdits(data:CardData,change:(card:CardData)=>void){
  const state=useRef({past:[] as CardData[],future:[] as CardData[],field:null as Element|null,time:0}).current
  function edit(next:CardData){
    if(next===data)return
    const field=document.activeElement
    const continuous=field?.matches('textarea,input[type=text],input[type=range],input[type=color]') && field===state.field && Date.now()-state.time<700
    if(!continuous){state.past.push(data);trim(state.past)}
    state.field=field;state.time=Date.now();state.future=[]
    change(next)
  }
  function step(from:CardData[],to:CardData[]){
    const next=from.pop()
    if(next){to.push(data);state.field=null;change(next)}
  }
  return {edit,before:state.past.at(-1),undo:state.past.length?()=>step(state.past,state.future):undefined,
    redo:state.future.length?()=>step(state.future,state.past):undefined}
}

export default function Workbench({data,library,change,newId,saved}:{
  data:CardData;saved:boolean;library:LibraryItem[];change:(next:CardData)=>void;newId:()=>string
}){
  const {edit,undo,redo,before}=useEdits(data,change)
  const layout=data.workshopLayout??defaultLayout
  const root=useRef<HTMLDivElement>(null)
  const stage=useRef<HTMLDivElement>(null)
  const [tab,setTab]=useState<typeof pages[number]>('内容')
  const [zoom,setZoom]=useState(0)
  const [width,setWidth]=useState(400)
  const [guides,setGuides]=useState(false)
  const [compare,setCompare]=useState('')
  const report=useRef<HTMLSpanElement>(null)
  const [format,setFormat]=useState<ImageFormat>('png')
  const [present,setPresent]=useState(false)
  const [more,setMore]=useState(false)
  const [locked,setLocked]=useState(false)
  const dims=dimensions(layout,data.type)
  const scale=zoom?zoom/100:Math.min(1,Math.max(.2,(width-(guides?42:12))/dims.width))
  const setLayout=(next:CardLayout|undefined)=>edit({...data,workshopLayout:next})
  const apply=(key:ImageSlot,src?:string,original?:string)=>{
    let next=data.workshopLayout
    if(key==='icon')next={...layout,showIcon:src?true:layout.showIcon,badge:src?'upload':layout.badge==='upload'?undefined:layout.badge}
    if(key==='workshopBack' && layout.showBack===undefined)next={...layout,showBack:true}
    edit({...data,[key]:src,[originals]:{...data[originals],[key]:original},workshopLayout:next})
  }
  useEffect(()=>{
    const host=stage.current!
    const card=host.querySelector<HTMLElement>('#preview-editor')!
    const observer=new ResizeObserver(()=>{
      if(!host.clientWidth)return
      setWidth(host.clientWidth)
      card.dispatchEvent(new Event('workshop:measure'))
    })
    observer.observe(host)
    const update=()=>{
      if(report.current)report.current.textContent=card.dataset.layoutError||card.dataset.printHint||''
    }
    const monitor=new MutationObserver(update)
    monitor.observe(card,{attributes:true,attributeFilter:['data-layout-error','data-print-hint','data-face']})
    update()
    return ()=>{observer.disconnect();monitor.disconnect()}
  },[])
  useEffect(()=>{
    const key=(e:KeyboardEvent)=>{
      if(e.key==='Escape' && !more){setPresent(false);setCompare('')}
      if(more||compare||present)return
      if(!(e.ctrlKey||e.metaKey)||e.altKey||locked||e.isComposing)return
      if(e.target instanceof Element && e.target.closest('input,textarea,select,[contenteditable=true]'))return
      const k=e.key.toLowerCase()
      if(k==='z'||k==='y'){e.preventDefault();(k==='y'||e.shiftKey?redo:undo)?.()}
    }
    window.addEventListener('keydown',key)
    return ()=>window.removeEventListener('keydown',key)
  },[undo,redo,locked,more,compare,present])

  function locate(target:HTMLElement){
    const el=target.closest<HTMLElement>('[data-region]')
    if(!el)return
    if(el.dataset.region==='插画'){
      setTab('外观')
      requestAnimationFrame(()=>root.current?.querySelector('[data-image-slot=workshopArt]')?.scrollIntoView({block:'center'}))
      return
    }
    const fields=Array.from(root.current!.querySelectorAll<HTMLInputElement|HTMLTextAreaElement|HTMLSelectElement>('.wc-content input:not([type=file]),.wc-content textarea,.wc-content select'))
    const clean=(s:string)=>s.replace(/[\s*_~]/g,'')
    const text=clean((target.closest('[data-rule-text],h2,[data-card-title]')??target).textContent??'')
    const isName=target.closest('h2,[data-card-title]')
    const footer=target.closest('.justify-between')?.textContent?.match(/制作者|创作者/)
    const roleField=footer?fields.at(target.closest('span')?.closest('div')?.lastElementChild?.contains(target)?-1:-2):undefined
    const field=isName?fields[0]:roleField??fields.find(f=>text && clean(f.value)===text) ??
      fields.filter(f=>f.value && text.includes(clean(f.value))).sort((a,b)=>b.value.length-a.value.length)[0]
    if(field){
      setTab('内容')
      requestAnimationFrame(()=>{
        field.focus({preventScroll:true})
        field.scrollIntoView({block:'center',behavior:'smooth'})
        field.animate([{outline:'3px solid #0284c7'},{outline:'3px solid transparent'}],1400)
      })
    }else{
      const row=stage.current?.querySelector<HTMLElement>('[data-adjust="'+el.dataset.region+'"]')
      if(row){row.closest('details')!.open=true;row.scrollIntoView({block:'nearest'});row.querySelector('input')?.focus()}
    }
  }
  const drag=useRef<{id:number;y:number;height:number;move:boolean}|null>(null)
  const [dragLabel,setDragLabel]=useState('')
  function regionAt(e:React.PointerEvent){
    return (e.target as HTMLElement).closest<HTMLElement>('#preview-editor [data-region]')
  }
  function resize(id:number,height?:number){
    const region={...layout.regions?.[id],height}
    setLayout({...layout,regions:{...layout.regions,[id]:region}})
  }
  function measure(e:React.PointerEvent){
    const d=drag.current!
    const h=Math.max(16,Math.min(2000,Math.round(d.height+(e.clientY-d.y)/scale)))
    return e.shiftKey?h:Math.round(h/4)*4
  }
  async function output(copy:boolean){
    const frame=stage.current!.querySelector<HTMLElement>('.dh-face')!
    const old=frame.style.zoom
    setLocked(true)
    frame.style.zoom='1'
    try{await (copy?copyImageToClipboard('preview-editor'):saveCardAsImage('preview-editor',data,data.name,format))}
    finally{frame.style.zoom=old;setLocked(false)}
  }
  const gear=data.type===CardType.EXTERNAL_GEAR?data as ExternalGearData:null
  const changes=gear && gearChanges(gear)
  const activePreview=compare==='activation' && gear && changes?.enabled ? {
    ...gear, hasTransposition:false,
    ...(changes.weapon?{damage:gear.transDamage||gear.damage,trait:gear.transTrait||gear.trait,range:gear.transRange||gear.range}:{}),
    ...(changes.armor?{armorScore:changes.armorScore||gear.armorScore,thresholdBonus:gear.transThresholdBonus||gear.thresholdBonus}:{})
  }:null
  const other=compare==='activation'&&gear?{...gear,hasTransposition:false,activeFeature:''}:compare==='before'?before:compare==='mode'?switchMode(data,!layout.printMode)
    :compare==='theme'?{...data,workshopLayout:{...layout,theme:'classic' as const,frameStyle:undefined}}
    :{...data,workshopLayout:automaticLayout(layout)}
  return <ArtworkContext.Provider value={{card:data,library,apply}}>
    <div className="wc flex-1 min-h-0 flex flex-col" ref={root} data-tab={tab}>
      <style>{`
        .wc{container-type:inline-size}
        .wc select{color:inherit;background-color:inherit}
        .wc option{color:#172033;background:white}
        .wc-grid{color:#334155}
        .dark .wc-grid{color:#e2e8f0}
        .wc .dh-face{color:#101820}
        .dark .wc .dh-face{color:#e2e8f0}
        .wc .wc-look summary{cursor:pointer;font-weight:600;padding-block:7px}
        .wc-look details{border:0;border-top:1px solid #94a3b838;padding:4px 0;margin:0}
        .wc-look p{font-size:12px;line-height:1.6;color:#64748b}
        .dark .wc-look p{color:#a1a1aa}
        .wc .wc-look button:not([aria-pressed]){border-color:transparent;background:#94a3b81a;border-radius:6px}
        .wc-preview .dh-face{filter:drop-shadow(0 5px 8px #0f172a18)}
        .wc-preview .dh-face>[id]{box-shadow:none}
        .wc-look label,.wc-look button{cursor:pointer}
        .wc-grid{display:grid;grid-template-columns:minmax(0,1fr);overflow:hidden;min-height:0;flex:1}
        .wc-grid>section{overflow:auto;min-width:0;min-height:0;padding:12px;scrollbar-width:thin}
        .wc-content input,.wc-content textarea,.wc-content select,.wc-look select{max-width:100%;min-width:0}
        .wc-content .grid>*{min-width:0}
        .wc-content .grid{column-gap:10px}
        .wc-tab[aria-pressed=true]{background:#075985;color:white}
        .wc-preview{display:flex;flex-direction:column;gap:10px;background:radial-gradient(#94a3b84d 0.8px,transparent 1px) 0 0/14px 14px}
        .wc-preview .dh-face{position:relative;zoom:var(--view)}
        .wc-preview .dh-face>[id]{cursor:pointer}
        .wc-guided .dh-face [data-region]{outline:1px dashed #0891b290;touch-action:none;user-select:none;cursor:grab}
        .wc-guided .dh-face [data-region]:hover{outline:2px solid #0284c7;box-shadow:inset 0 -5px #0284c788}
        .wc-guided .dh-face:after,.wc-guided .dh-face:before{content:"";position:absolute;pointer-events:none;z-index:18}
        .wc-guided .dh-face{margin-block:16px;outline:1px dashed #8b5cf6;outline-offset:var(--bleed)}
        .wc-guided .dh-face:after{inset:0;background:linear-gradient(90deg,transparent calc(50% - .5px),#0ea5e990 50%,transparent calc(50% + .5px)),linear-gradient(transparent calc(45% - .5px),#d9770690 45%,transparent calc(45% + .5px)),linear-gradient(transparent calc(50% - .5px),#0ea5e990 50%,transparent calc(50% + .5px));border:1px dashed #ef4444}
        .wc-guided .dh-face:before{inset:var(--safe);border:1px dashed #059669}
        .wc[data-tab=内容] .wc-look,.wc[data-tab=外观] .wc-content{display:none}
        @container(max-width:759px){
          .wc:not([data-tab=预览]) .wc-preview,.wc[data-tab=预览] :is(.wc-content,.wc-look){display:none}
          .wc-grid>section{padding:8px}
        }
        @container(min-width:760px){
          .wc-grid{grid-template-columns:minmax(0,1fr) minmax(375px,46%)}
          .wc-preview{grid-area:1/2}
          .wc-tab[data-name=预览]{display:none}
          .wc[data-tab=预览] .wc-look{display:none}
        }
        @container(min-width:1190px){
          .wc-grid{grid-template-columns:minmax(350px,1fr) minmax(440px,1.32fr) minmax(345px, .94fr)}
          .wc .wc-grid>section.wc-content,.wc .wc-grid>section.wc-look{display:block}
          .wc .wc-grid>section.wc-look{grid-area:1/3}
          .wc-tab{display:none}
        }
      `}</style>
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-400/30 px-3 py-2 text-sm">
        {pages.map(name=><button key={name} data-name={name} className={btn+' wc-tab'} aria-pressed={name===tab} onClick={()=>setTab(name)}>{name}</button>)}
        <button className={btn} disabled={!undo} onClick={undo}>撤销</button>
        <button className={btn} disabled={!redo} onClick={redo}>重做</button>
        <select aria-label="排版对比" className={btn+' bg-transparent'} value={compare} onChange={e=>setCompare(e.target.value)}>
          <option value="">对比</option><option value="before" disabled={!before}>调整前后</option><option value="auto">自动排版</option>
          {(gear?.activeFeature||changes?.enabled&&(changes.weapon||changes.armor)) && <option value="activation">激活前后</option>}
          <option value="mode">电子与印刷</option><option value="theme">经典与当前主题</option>
        </select>
        <span className="ml-auto text-xs">{saved?'已保存':'未保存'} · {layout.printMode?'实体印刷':'电子卡牌'} <span className="text-amber-700 dark:text-amber-300" ref={report} role="status"/></span>
      </div>
      <div className="wc-grid">
        <section className="wc-content"><div className="bg-white dark:bg-zinc-900 rounded-xl p-4 border border-slate-400/30">
          <CardEditor library={library} data={data} onChange={edit}/>
        </div></section>
        <section className={'wc-preview '+(guides&&!locked?'wc-guided':'')} style={{'--view':scale,'--safe':dims.width*3/(layout.printSize?.width??63)+'px','--bleed':dims.width*2/(layout.printSize?.width??63)+'px'} as React.CSSProperties}>
          <div className="flex items-center justify-center gap-2 flex-wrap text-sm">
            <button className={btn} onClick={()=>setPresent(true)}>展示卡面</button>
            <select className={btn+' bg-transparent'} aria-label="预览缩放" value={zoom} onChange={e=>setZoom(+e.target.value)}>
              <option value={0}>适合宽度</option>{[50,75,100,125,150,200].map(x=><option key={x} value={x}>{x}%</option>)}
            </select>
            <label><input type="checkbox" checked={guides} onChange={e=>setGuides(e.target.checked)}/> 辅助线</label>
          </div>
          {guides&&<p className="text-xs">蓝色中心 · 橙色视觉中心 · 绿色内缩 3 mm · 红色裁切 · 紫色出血 2 mm（参考）。拖底边调高，拖内部排序，双击解除高度锁定。</p>}
          <div ref={stage} className="min-h-0 flex-1 overflow-auto text-center">
            <div className="text-left" onClick={e=>{if(!guides&&(e.target as Element).closest('#preview-editor'))locate(e.target as HTMLElement)}}
              onDoubleClick={e=>{
                const id=Number((e.target as Element).closest<HTMLElement>('[data-region]')?.dataset.region)-1
                if(guides&&Number.isInteger(id)&&layout.regions?.[id]?.height)resize(id)
              }}
              onPointerDown={e=>{
                const block=regionAt(e)
                const id=Number(block?.dataset.region)-1
                if(!guides||!block||!Number.isInteger(id)||e.button!==0)return
                const rect=block.getBoundingClientRect()
                drag.current={id,y:e.clientY,height:block.offsetHeight,move:rect.bottom-e.clientY>10}
                e.currentTarget.setPointerCapture(e.pointerId)
              }}
              onPointerMove={e=>{
                const d=drag.current
                if(!d)return
                const target=document.elementFromPoint(e.clientX,e.clientY)?.closest<HTMLElement>('[data-region]')
                setDragLabel(d.move?'移至区域 '+(target?.dataset.region??'—'):'高度 '+measure(e)+' px')
              }}
              onLostPointerCapture={()=>{drag.current=null;setDragLabel('')}}
              onPointerUp={e=>{
                const d=drag.current
                if(!d||Math.abs(e.clientY-d.y)<3)return
                if(!d.move){resize(d.id,measure(e));return}
                const target=document.elementFromPoint(e.clientX,e.clientY)?.closest<HTMLElement>('#preview-editor [data-region]')
                const to=Number(target?.dataset.region)-1
                if(!Number.isInteger(to)||to===d.id)return
                const ids=Array.from(stage.current!.querySelectorAll<HTMLElement>('[data-adjust]'),n=>Number(n.dataset.adjust)-1)
                const order=Array.from(new Set([...(layout.order??[]),...ids]))
                const a=order.indexOf(d.id),b=order.indexOf(to)
                if(a>=0&&b>=0){order.splice(a,1);order.splice(b,0,d.id);setLayout({...layout,order})}
              }}>
              <CardPreview data={data} onLayout={setLayout} elementId="preview-editor"/>
            </div>
          </div>
          {dragLabel&&<div className="text-center text-xs">{dragLabel}</div>}
          <div className="flex flex-wrap justify-center gap-2 text-sm">
            <select aria-label="下载格式" disabled={locked} className={btn} value={format} onChange={e=>setFormat(e.target.value as ImageFormat)}>
              <option value="png">继续编辑 · PNG</option><option value="pure">发给玩家 · 纯图片 PNG</option><option value="webp">轻量分享 · WebP</option>
            </select>
            <button disabled={locked} className={btn} onClick={()=>output(true)}>复制图片</button>
            <button disabled={locked} className="rounded-md bg-sky-800 px-6 py-2 text-white" onClick={()=>output(false)}>下载卡牌</button>
            <button disabled={locked} className={btn} onClick={()=>setMore(true)}>打印与更多导出</button>
          </div>
        </section>
        <section className="wc-look">
          <LayoutControls data={data} mode={printing=>edit(switchMode(data,printing))} edit={setLayout} artwork={apply}
            blank={()=>{if(confirm('新建空白卡？未保存的内容会丢失。'))change(blankCard(data.type,newId()))}}/>
        </section>
      </div>
      {present && createPortal(<div role="dialog" aria-modal="true" aria-label="玩家展示" className="fixed inset-0 z-[100] overflow-auto bg-slate-950 p-3 text-slate-100">
        <div className="flex justify-end"><button className={btn} onClick={()=>setPresent(false)}>退出展示</button></div>
        <div className="mx-auto w-fit max-w-full text-center py-4 [&_.dh-face]:text-slate-900 dark:[&_.dh-face]:text-slate-100" style={{zoom:Math.min(1.5,(window.innerWidth-34)/dims.width)}}>
          <CardPreview data={data} elementId="player-card"/>
        </div>
      </div>,document.body)}
      {more && createPortal(<div role="dialog" aria-modal="true" aria-label="导出当前卡牌" className="fixed inset-0 z-[100] overflow-auto bg-slate-100 dark:bg-zinc-950">
        <BatchStudio single={data} library={library} close={()=>setMore(false)}/>
      </div>,document.body)}
      {compare && other && <div className="fixed inset-0 z-50 bg-black/65 overflow-auto p-4" role="dialog" aria-label="卡面比较">
        <div className="mx-auto max-w-5xl p-4 rounded-xl bg-white dark:bg-zinc-900">
          <button className={btn} onClick={()=>setCompare('')}>关闭对比</button>
          <div className="flex gap-4 flex-wrap justify-center mt-3">
            <div className="max-w-full">{compare==='activation'?'激活前':compare==='before'?'调整前':compare==='mode'?layout.printMode?'电子':'印刷':compare==='auto'?'自动排版':'经典主题'}<CardPreview data={other} elementId="compare-original"/></div>
            <div className="max-w-full">{compare==='activation'?'激活后':'当前效果'}<CardPreview data={activePreview||data} elementId="compare-current"/></div>
          </div>
        </div>
      </div>}
    </div>
  </ArtworkContext.Provider>
}
