import React, { useCallback, useEffect, useRef, useState } from 'react'
import { CardData, CardLayout, CardType } from '../types'
import { automaticLayout, themeKey, finishes, surfaces, backs, defaultLayout, themes, cardWarnings, dimensions, defaults, fields, fitCard, layoutFields } from '../layout'
import { TOOL_CONFIG } from '../constants'
import { Badge, Ornament, OrnamentControls, frameOf, decorated, nativeIcon } from './Ornaments'

import { presets } from '../utils'
import { ArtworkInput } from './ArtworkInput'
import { Markdown } from './Markdown'
import { flushSync } from 'react-dom'

type Edit = (next: CardLayout | undefined) => void
const button = 'rounded border border-slate-400/50 px-2 py-1 hover:bg-sky-500/10 disabled:opacity-40'
const input = 'w-16 rounded border border-slate-400/60 bg-transparent px-1'

// Keep draft text separate so typing a multi-digit dimension does not clamp each keystroke.
function Numeric({ value, min, max, label, change }: {
  value?: number; min: number; max: number; label: string; change: (n?: number) => void
}) {
  return <input key={value ?? 'auto'} type="number" className={input} aria-label={label}
    min={min} max={max} defaultValue={value} placeholder="自动"
    onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur() }}
    onBlur={e => {
      const field = e.currentTarget
      if (!field.validity.valid) { field.value = String(value ?? ''); return }
      const next = field.value === '' ? undefined : field.valueAsNumber
      if (next !== value) change(next)
    }} />
}

export function LayoutControls({ data, edit, blank, artwork, mode }: {
  mode: (print:boolean)=>void
  artwork: (key:'workshopArt'|'workshopBack'|'icon',src?:string)=>void
  data: CardData; edit: Edit; blank: () => void
}) {
  const layout = data.workshopLayout ?? defaultLayout
  const base = defaults(data.type)
  const [saved, setSaved] = useState(new Map<string, CardLayout>())
  const [error, setError] = useState('')
  const refresh = useCallback((change?: Parameters<typeof presets>[1]) => {
    try { setSaved(presets(data.type, change)); setError('') }
    catch {
      if (!change) setSaved(new Map())
      setError('无法读取或写入模板，请检查浏览器存储。当前卡牌仍可编辑。')
    }
  }, [data.type])
  useEffect(() => { refresh() }, [refresh])
  const warnings = cardWarnings(data)
  const themeChoices=(common:boolean)=><div className="grid gap-2 py-1 [grid-template-columns:repeat(auto-fit,minmax(82px,1fr))]">
    {Object.entries(themes).filter(([key])=>['classic','clear','ink','parchment','industrial','custom'].includes(key)===common)
      .map(([key,[label,paper,accent]])=>{
        const tech=nativeIcon(data.type)&&key==='classic'
        return <button key={key} type="button" aria-pressed={themeKey(layout)===key}
          className="flex items-center justify-center gap-1 text-xs rounded-lg px-1 py-2 bg-slate-400/10 hover:bg-sky-500/15 aria-pressed:ring-2 aria-pressed:ring-sky-600"
          onClick={()=>edit({...layout,theme:key as CardLayout['theme']})}>
          <span className="shrink-0 w-3.5 h-5 rounded-sm border-l-4 shadow-sm" style={{background:tech?themes.industrial[1]:paper,borderColor:tech?themes.industrial[2]:accent}}/>{label}
        </button>
      })}
  </div>
  return <div className="rounded-xl border border-slate-400/40 p-4 text-sm space-y-3 bg-white dark:bg-zinc-900">
    <div className="flex justify-between flex-wrap gap-2 items-center">
      <strong>外观与排版</strong>
      <button className={button} onClick={blank}>新建空白卡</button>
    </div>
    {warnings.length > 0 && <p className="text-amber-700 dark:text-amber-300">检查建议 · {warnings.join('，')}</p>}
    <div className="flex gap-3 flex-wrap">
      <strong>用途</strong>
      <label><input type="radio" name="purpose" checked={!layout.printMode} onChange={()=>mode(false)}/> 电子卡牌</label>
      <label><input type="radio" name="purpose" checked={!!layout.printMode} onChange={()=>mode(true)}/> 实体印刷</label>
      <div className="w-full flex flex-wrap gap-3">
        {([['showArt','插画',true],['showIcon','分类图标',nativeIcon(data.type)],['showBack','装饰卡背',!!(data.workshopBack||layout.backMode)]] as const).map(([key,title,fallback])=>
          <label key={key}><input type="checkbox" checked={layout[key]??fallback} onChange={e=>edit({...layout,[key]:e.target.checked})}/> {title}</label>)}
      </div>
      <p>关闭后保留素材，规则续文优先。</p>
      <label>长文处理 <select className={button} value={layout.continueBack==null?'auto':layout.continueBack?'both':'one'}
        onChange={e=>edit({...layout,continueBack:e.target.value==='auto'?undefined:e.target.value==='both'})}>
        <option value="auto">自动续到背面</option><option value="both">优先双面</option><option value="one">保持单面</option>
      </select></label>
      {layout.printMode && <p>成品 {layout.printSize?.width??63} × {layout.printSize?.height??88} mm · 固定尺寸</p>}
    </div>
    <div className="space-y-3">
      <div className="flex items-center justify-between"><strong>主题</strong><span className="text-xs">{themes[themeKey(layout)][0]}</span></div>
      {themeChoices(true)}
      <details><summary>更多主题</summary>{themeChoices(false)}</details>
      {layout.theme==='custom' && <div className="flex flex-wrap gap-2">
        <label>纸色 <input type="color" value={layout.paper??'#fffaf0'} onChange={e=>edit({...layout,paper:e.target.value})}/></label>
        <label>强调色 <input type="color" value={layout.accent??'#864320'} onChange={e=>edit({...layout,accent:e.target.value})}/></label>
        <select className={button} value={layout.faceFont??'serif'} onChange={e=>edit({...layout,faceFont:e.target.value as CardLayout['faceFont']})}>
          <option value="serif">衬线</option><option value="sans-serif">无衬线</option>
        </select>
        <select className={button} value={layout.border??'double'} onChange={e=>edit({...layout,border:e.target.value as CardLayout['border']})}>
          <option value="double">双线</option><option value="solid">单线</option><option value="none">无框</option>
        </select>
      </div>}
      <details className="mb-3">
        <summary className="cursor-pointer font-bold">材质与卡背</summary>
        <div className="flex flex-wrap items-center gap-3 py-2">
          {([['finish','工艺',finishes,'plain'],['surface','区域',surfaces,'paper'],['backMode','卡背',backs,data.workshopBack?'image':'label']] as const).map(([key,title,items,fallback])=>key==='surface'&&(!layout.finish||layout.finish==='plain'||layout.finishOff)?null:
            <label key={key}>{title} <select className={button} value={layout[key]??fallback} onChange={e=>edit({...layout,[key]:e.target.value,...(key==='backMode'?{showBack:true}:{})})}>
              {key==='finish' && layout.finish && !Object.hasOwn(finishes,layout.finish) && <option value={layout.finish}>材质缺失</option>}
              {Object.entries(items).map(([id,text])=><option key={id} value={id}>{text}</option>)}</select></label>)}
          {['deck','mix'].includes(layout.backMode??'') && <input className={button} maxLength={60} placeholder="背面文字 · 留空沿用卡组或分类" value={layout.backText??''} onChange={e=>edit({...layout,backText:e.target.value})}/>}
          {layout.backMode==='image'&&!data.workshopBack && <span>请在下方上传装饰卡背，未上传时显示分类。</span>}
          {layout.finish && Object.hasOwn(finishes,layout.finish) && layout.finish!=='plain' && <>
            <label><input type="checkbox" checked={!layout.finishOff} onChange={()=>edit({...layout,finishOff:!layout.finishOff})}/> 启用工艺</label>
            {!layout.finishOff && <><label><input type="checkbox" checked={!!layout.dynamic} onChange={()=>edit({...layout,dynamic:!layout.dynamic})}/> 卡册动态光泽</label>
            {([['strength','强度',0,100,40],['angle','角度',0,360,layout.finish==='scan'?180:125],['density','密度',1,10,5]] as const).map(([key,title,min,max,val])=>
              <label key={key}>{title} {layout[key]??val} <input type="range" min={min} max={max} value={layout[key]??val} onChange={e=>edit({...layout,[key]:+e.target.value})}/></label>)}
            <label>光色 <input type="color" value={layout.sheen??finishStyle({...layout,finishOff:false,strength:100})['--glint']} onChange={e=>edit({...layout,sheen:e.target.value})}/></label>
            <button className={button} onClick={()=>edit({...layout,sheen:undefined})}>默认光色</button>
            <small>仅模拟工艺。插画和图标区域需启用相应素材。规则续面优先。</small></>}
          </>}
        </div>
      </details>
      <OrnamentControls layout={layout} type={data.type} icon={data.icon} edit={edit} upload={src=>artwork('icon',src)}/>
      {(['workshopArt','workshopBack'] as const).map(key=>(key==='workshopArt'?layout.showArt===false:layout.showBack===false||layout.backMode==='blank')?null:<div className="flex items-center flex-wrap gap-2 my-2" key={key}>
        <ArtworkInput slot={key} back={key==='workshopBack'} label={key==='workshopArt'?'上传插画':'上传装饰卡背'} onChange={src=>artwork(key,src)}
          ratio={key==='workshopArt'?Math.max(60,(layout.width??base.width)-2*(layout.padding??base.padding)-12)/(layout.artHeight??base.artHeight)
          :dimensions(layout,data.type).width/dimensions(layout,data.type).height}/>
        {data[key] && <button className={button} onClick={()=>artwork(key)}>移除</button>}
      </div>)}

      </div>
    <details>
      <summary className="cursor-pointer font-medium py-2">进阶排版{layout.printMode?'与印刷尺寸':''}</summary>
      {layout.printMode && <div className="flex gap-2 items-center flex-wrap py-2">
        <label><input type="checkbox" checked={!!layout.printSize} onChange={e=>edit({...layout,printSize:e.target.checked?{width:63,height:88}:undefined})}/> 指定成品尺寸（毫米）</label>
        {layout.printSize && (['width','height'] as const).map(k=><Numeric key={k} label={k==='width'?'成品宽':'成品高'} min={20} max={279}
          value={layout.printSize?.[k]} change={n=>edit({...layout,printSize:{...layout.printSize!,[k]:n??(k==='width'?63:88)}})}/>)}
      </div>}
      <p className="my-2">拖动或输入数值即可锁定，清空恢复自动。尺寸单位为像素，区域顺序与双面设置在预览下方。</p>
      {!layout.printMode && layout.fixed && <button className={button} onClick={()=>edit({...layout,fixed:false})}>解除旧版固定高度</button>}
      <div className="grid gap-3 my-4">
        {fields.map(k => {
          if (layout.printMode && k==='height') return null
          if (k==='artHeight' && (!data.workshopArt||layout.showArt===false)) return null
          if (['focusX','focusY','zoom'].includes(k) && (!data.workshopArt||layout.showArt===false) && !(data.icon&&layout.showIcon!==false)) return null
          const [label,min,max] = layoutFields[k]
          const set = (n?: number) => edit({ ...layout, [k]: n })
          return <div key={k}>
            <div className="flex justify-between items-center">{label}
              <Numeric label={label} min={min} max={max} value={layout[k]} change={set}/>
            </div>
            <input className="w-full" type="range" aria-label={label + '滑块'} min={min} max={max}
              value={layout[k] ?? base[k]} onChange={e => set(e.target.valueAsNumber)}/>
          </div>
        })}
      </div>
      <div className="flex gap-2 flex-wrap">
        <button className={button} onClick={() => edit(automaticLayout(layout))}>还原自动排版</button>
      </div>
    </details>
    <details><summary>我的模板 · {saved.size}</summary>
      <div className="pt-2">
        <button className={button} onClick={() => {
          const name = prompt('本卡种的模板名称')?.trim()
          if (name && (!saved.has(name) || confirm('覆盖同名模板？'))) refresh({ name, layout })
        }}>保存当前模板</button>
      </div>
      {error && <p role="alert">{error}</p>}
      {Array.from(saved, ([name, style]) => <div key={name} className="flex flex-wrap items-center gap-2 mt-2">
        <span className="flex-1 break-all">{name}</span>
        <button className={button} onClick={() => edit({...style,printMode:layout.printMode})}>应用模板</button>
        <button className={button} onClick={() => { if (confirm('删除模板？已套用的卡牌不受影响。')) refresh({ name }) }}>删除</button>
      </div>)}
    </details>
  </div>
}

interface FaceProps {
  name: string
  icon?: string
  art?: string
  cover?: string
  footerCount: number
  exportBack?: boolean
  layout: CardLayout
  type: CardType
  frame: (nodes: React.ReactNode, decor?:React.ReactNode) => React.ReactElement
  children: React.ReactNode
  edit?: Edit
}

// Split at a region boundary or within one oversized Markdown field. Keep the source card intact.
function divide(nodes:Map<number,React.ReactNode>,ids:number[],root:HTMLElement) {
  const mid=root.offsetHeight/2
  const regions=ids.map(id=>root.querySelector<HTMLElement>('[data-region="'+(id+1)+'"]')!)
  const top=root.getBoundingClientRect().top
  const scale=root.getBoundingClientRect().height/root.offsetHeight || 1
  const edge=(el:HTMLElement)=>(el.getBoundingClientRect().top-top)/scale
  const nearest=regions.reduce((a,b)=>Math.abs(edge(a)-mid)<Math.abs(edge(b)-mid)?a:b)
  const target=regions.findIndex(el=>edge(el)<=mid && edge(el)+el.offsetHeight>mid)
  if (target>=0 && (Math.abs(edge(nearest)-mid)>root.offsetHeight*.12 || nearest===regions[0])) {
    const id=ids[target]
    let longest=''
    // Match one occurrence, even if two entries share the same text or React element.
    let selected=-1, index=0
    function visit(node:React.ReactNode,replace=false):React.ReactNode {
      if(Array.isArray(node)) return node.map(n=>visit(n,replace))
      if(!React.isValidElement<{text?:string;children?:React.ReactNode}>(node))return node
      if(node.type===Markdown){
        const current=index++
        if(typeof node.props.text!=='string')return node
        if(!replace && node.props.text.length>=longest.length) {
          longest=node.props.text
          selected=current
        }
        if(replace && current===selected) return React.cloneElement(node,{text:longest.slice(0,cut)})
      }
      if(node.props.children==null)return node
      const children=visit(node.props.children,replace)
      return replace ? React.cloneElement(node,{},children) : node
    }
    let cut=0
    visit(nodes.get(id))
    const field=regions[target].querySelectorAll<HTMLElement>('[data-rule-text]')[selected]
    if(field && longest.length>12){
      const aim=longest.length*Math.max(.25,Math.min(.75,(mid-edge(field))/Math.max(1,field.offsetHeight)))
      const breaks=Array.from(longest.matchAll(/[\n。！？；.!?]\s*/g),m=>m.index!+m[0].length)
      cut=breaks.filter(i=>i>longest.length*.2&&i<longest.length*.8).sort((a,b)=>Math.abs(a-aim)-Math.abs(b-aim))[0]??Math.round(aim)
      if(/[\uDC00-\uDFFF]/.test(longest[cut])) cut++
      index=0
      return {at:target+1,front:visit(nodes.get(id),true),rest:longest.slice(cut)}
    }
  }
  return {at:Math.max(1,regions.indexOf(nearest)),rest:'',front:undefined}
}

function finishStyle(l:CardLayout){
  const f=l.finish
  if(!f||!Object.hasOwn(finishes,f)||f==='plain'||l.finishOff||l.strength===0)return {}
  const c=l.sheen??(f==='gold'?'#b47a11':f==='silver'?'#899fb7':f==='vellum'?'#99613a':f==='scan'?'#17daca':'#8fa0bc')
  const d=12-(l.density??5),a=(l.angle??125)+'deg'
  const bands=f==='laser'||f==='holo'||f==='pearl'
  const pattern=f==='frost'||f==='vellum'
    ? 'radial-gradient('+c+' 0.6px,transparent 1px) 0 0/'+d+'px '+(d+1)+'px, repeating-linear-gradient('+a+',transparent 0 '+d+'px,'+c+'55 '+(d+1)+'px)'
    : f==='scan'?'repeating-linear-gradient('+(l.angle??180)+'deg,'+c+' 0 1px,transparent 1px '+d+'px)'
    : 'repeating-linear-gradient('+a+',transparent,'+(bands?'#8dddff,'+c+',#ff98d6,#ffeea5,#7bfedd':c+',white,'+c)+',transparent '+d*(f==='pearl'?46:f==='laser'?10:24)+'px)'
  return {'--coat':pattern,'--glint':c,'--shine':(l.strength??40)/100}
}

export function AdaptiveFace({ layout, type, frame, children, edit, exportBack, art, cover, name, icon, footerCount }: FaceProps) {
  const container = useRef<HTMLDivElement>(null)
  const [reverse, setReverse] = useState(false)
  const [error, setError] = useState('')
  const [hint,setHint]=useState('')
  const dims=dimensions(layout,type)
  const base = defaults(type)
  const nodes = new Map<number, React.ReactNode>()
  // Preserve conditional slots so hiding an optional field never transfers its settings to a neighbour.
  React.Children.forEach(children, (node, i) => { if (node != null) nodes.set(i, node) })
  const allIds = Array.from(new Set([...(layout.order ?? []), ...nodes.keys()]))
  const ids = allIds.filter(i => nodes.has(i))
  const onBack = (id: number) => !!layout.regions?.[id]?.back
  const manual = ids.some(onBack) && ids.some(i => !onBack(i))
  const [plan,setPlan]=useState<{source:React.ReactNode;split?:ReturnType<typeof divide>}|null>(null)
  const split=plan?.source===children ? plan?.split : undefined
  const continuationSize = split?.rest ? layout.regions?.[ids[split.at-1]]?.size : undefined
  const twoSides = manual || !!split
  const mode=layout.backMode??(cover?'image':'label')
  const decorate = mode!=='blank' && (layout.showBack ?? !!(cover||layout.backMode))
  const imageBack=mode==='image' && cover
  const coat=finishStyle(layout)
  const duplex = twoSides || decorate
  useEffect(()=>{
    if(!duplex && (layout.continueBack===false || ids.length<2 || plan?.source===children))setReverse(false)
  },[duplex,layout.continueBack,ids.length,plan,children])
  const back = duplex && (manual || !!split || plan?.source===children || layout.continueBack===false || ids.length<2) && (exportBack ?? reverse)
  const visible = ids.filter((i,j) => split ? (j>=split.at)===back : !manual || onBack(i) === back)
  // Only anchor the trailing group. A manually reordered footer must stay in its chosen slot.
  const footers = Array.from(nodes.keys()).slice(-footerCount)
  const regionClass = (id:number) => {
    const node = nodes.get(id)
    return React.isValidElement<{className?:string}>(node) ? node.props.className?.split(' ') : undefined
  }
  let bottom = visible.length
  while (bottom > 0) {
    const id = visible[bottom - 1]
    if (!footers.includes(id) && !regionClass(id)?.includes('mt-auto')) break
    bottom--
  }
  const theme = themeKey(layout)
  const cyber=nativeIcon(type) && (theme==='classic'||theme==='industrial')
  const [,sheet,tint]=themes[cyber?'industrial':theme]
  const paper = theme==='custom'?layout.paper??sheet:sheet
  const frameLayout=cyber && theme==='industrial'?{...layout,theme:'classic' as const}:layout
  const frameStyle=frameOf(frameLayout)
  const framed=decorated(frameLayout) || frameStyle==='none'
  const clearance=framed && frameStyle!=='none' ? (layout.frameInset??5)+(layout.frameWidth??1)+
    (layout.corners===0 || (frameStyle==='line' && !layout.corners && !layout.cornerStyle) ? 3 : (layout.cornerSize??16)+2) : 0
  const ornament=<Ornament layout={frameLayout} icon={icon} type={type} back={!!back}/>
  const place=layout.badgePlace??(nativeIcon(type)?'title':'top')
  const showBadge=(layout.showIcon??nativeIcon(type)) && (!nativeIcon(type)||layout.badge||layout.badgePlace)
  const badge=showBadge && <span data-badge="" aria-hidden="true" style={{display:'inline-flex',flexShrink:0,alignSelf:'center',
    color:layout.badgeColor??'var(--accent)',opacity:(layout.badgeOpacity??100)/100,
    ...(place==='seal'?{border:'2px double currentColor',borderRadius:'50%',padding:6}:{})}}>
    <Badge layout={layout} icon={icon} type={type}/>
  </span>
  const dark = [1,3,5].reduce((sum,i,j)=>sum+parseInt(paper.slice(i,i+2),16)*[.299,.587,.114][j],0)<140
  const styles:React.CSSProperties & Record<`--${string}`,string|number|undefined> = {
    ...coat,
    '--badge':layout.badgeColor??'var(--accent)',
    '--paper':paper,'--text':dark?'#ffffff':'#101820',
    '--accent':theme==='custom'?layout.accent??tint:tint,
    '--font':theme==='custom'?layout.faceFont??'serif':['parchment','royal','arcane','forest','calamity'].includes(theme)?'serif':'sans-serif',
    '--border':theme==='custom'?layout.border??'double':'solid',
    '--dh-width': (layout.width ?? base.width) + 'px', '--dh-height': dims.height + 'px',
    '--dh-padding': (layout.padding ?? Math.max(base.padding,clearance)) + 'px', '--dh-title': (layout.title ?? base.title) + 'px',
    '--dh-leading': (layout.leading ?? base.leading) / 100,
    '--dh-position': (layout.focusX ?? 50) + '% ' + (layout.focusY ?? 50) + '%',
    '--dh-zoom': (layout.zoom ?? 100) / 100,
  }

  React.useLayoutEffect(()=>{
    const root=container.current?.firstElementChild as HTMLElement|null
    if(!root || !root.offsetWidth || manual || plan?.source===children || layout.continueBack===false || ids.length<2)return
    const fullHeight=root.offsetHeight
    const overflow=layout.printMode ? !!fitCard(root,layout,type) : fullHeight>4800
    if(!layout.continueBack && !overflow){
      if (decorate || reverse) setPlan({source:children,split:undefined})
      return
    }
    const result=divide(nodes,ids,root)
    setPlan({source:children,split:result.rest || result.at<ids.length ? result : undefined})
  },[children,layout,manual,split,type,decorate])

  React.useLayoutEffect(() => {
    const root = container.current?.firstElementChild as HTMLElement | null
    if (!root) return
    let active = true
    const measure = () => {
      if (active && root.offsetWidth) {
        setError(fitCard(root, layout, type))
        setHint(root.dataset.printHint??'')
      }
    }
    root.dataset.face = back ? 'back' : 'front'
    const flip=()=>flushSync(()=>setReverse(v=>!v))
    root.addEventListener('workshop:flip',flip)
    const observer = new ResizeObserver(measure)
    observer.observe(root)
    root.addEventListener('load', measure, true)
    root.addEventListener('workshop:measure', measure)
    document.fonts?.ready.then(measure)
    measure()
    return () => {
      active = false
      root.removeEventListener('workshop:flip',flip)
      observer.disconnect()
      root.removeEventListener('load', measure, true)
      root.removeEventListener('workshop:measure', measure)
    }
  }, [layout, type, children, back])

  return <div className="max-w-full text-sm">
    <style>{`
      .dh-face.themed > [id] {background:var(--paper)!important;border:3px var(--border) var(--accent)!important;box-shadow:none!important}
      .dh-face.themed > [id] > div.absolute {display:none}
      .dh-face.themed > [id] {transition:none}
      .dh-face[data-surface="paper"] > [id]::before,
      .dh-face[data-surface="edge"] > [id]::after,
      .dh-face[data-surface="art"] [data-region="插画"]::after,
      .dh-face[data-surface="badge"] [data-badge]::after {
        content:"";position:absolute;inset:0;pointer-events:none;background:var(--coat);opacity:var(--shine);z-index:3
      }
      .dh-face[data-surface="paper"] > [id]::before {opacity:calc(var(--shine)*.24);z-index:0}
      .dh-face[data-surface="edge"] > [id]::after {clip-path:polygon(0 0,100% 0,100% 100%,0 100%,0 0,5px 5px,5px calc(100% - 5px),calc(100% - 5px) calc(100% - 5px),calc(100% - 5px) 5px,5px 5px)}
      .dh-face[data-surface="art"] [data-region="插画"],.dh-face[data-surface="badge"] [data-badge]{position:relative}
      .dh-face[data-surface="badge"] [data-badge]::after{border-radius:50%;opacity:calc(var(--shine)*.55)}
      .dh-face.themed [data-region],.dh-face.themed [data-region] * {background-color:transparent!important;color:var(--text)!important;font-family:var(--font)!important;border-color:var(--accent)!important;box-shadow:none!important}
      .dh-face.themed [data-region] :is(h2,h3,[data-card-title]) {color:var(--accent)!important}
      .dh-face.themed [data-region] [data-card-title] {padding-top:1rem}
      .dh-face.themed [data-region] [data-badge],.dh-face.themed [data-region] [data-badge] * {color:var(--badge)!important}
      .dh-face.themed [data-region] [class*="bg-gradient-"] {background-image:none!important}
      .dh-face[data-surface="title"] > [id] :is(h2,[data-card-title],[data-back-text]){
        color:color-mix(in srgb,var(--glint) calc(var(--shine)*85%),var(--text))!important;
        text-shadow:0 1px 1px var(--paper)
      }
      .dh-face > [data-compact] [data-region] :is(.p-3,.p-4) {padding:6px}
      .dh-face > [data-compact] [data-region] :is(.gap-3,.gap-4,.gap-6) {gap:5px}
      .dh-face > [data-compact] [data-region] [data-rule-text] .leading-relaxed {min-height:0}
      .dh-face > [data-compact] [data-region] > .mt-4 {margin-top:4px}
      .dh-face > [data-compact] [data-region] > .pt-3 {padding-top:5px}
      .dh-face[data-framed] > [id] > div.absolute.w-4 {display:none}
      .dh-face[data-framed] > [id] {border-color:transparent!important;clip-path:none!important}
      .dh-face[data-framed] [data-region] > :is(.rounded,.rounded-lg,.rounded-xl):not(img) {background-color:color-mix(in srgb,var(--accent) 6%,transparent)!important}
      .dh-face [data-region] {line-break:strict}
      .dh-face [data-region] [data-rule-text] {word-break:normal}
      .dh-face.lowink img {filter:grayscale(1)}
      .dh-face > [id] {width:var(--dh-width); min-height:var(--dh-height); padding:var(--dh-padding); overflow-wrap:anywhere; font-size:1rem; line-height:1.5}
      .dh-face[data-cover] > [id] {padding:0}
      .dh-face[data-fixed] > [id] {height:var(--dh-height)}
      .dh-face [data-region] {min-width:0; flex-shrink:0; display:flex; flex-direction:column; margin-bottom:var(--dh-gap)}
      .dh-face [data-region][data-beside] > :last-child {flex:1;min-width:0}
      .dh-face [data-region]:last-child {margin-bottom:0}
      .dh-face [data-region] > * {flex-shrink:0}
      .dh-face [data-region] > :not(.my-auto) {margin-bottom:0}
      /* Bias short effects slightly above centre. Spacers collapse as the text grows. */
      .dh-face [data-focus]::before,.dh-face [data-focus]::after {content:"";flex:4 0 0}
      .dh-face [data-focus]::after {flex-grow:5}
      .dh-face [data-focus] [data-rule-text] {text-wrap:balance}
      .dh-face [data-region] .truncate {overflow:visible; white-space:normal; text-overflow:clip}
      .dh-face[data-title] [data-region] :is(h2,[data-card-title]) {font-size:var(--dh-title);line-height:1.25}
      .dh-face[data-body] [data-region] :is([data-rule-text],.leading-relaxed), .dh-face [data-size] :is([data-rule-text],.leading-relaxed) {font-size:var(--dh-size,var(--dh-body))}
      .dh-face[data-print-auto] [data-region] [data-rule-text]:is(.text-sm,.text-xs) {font-size:var(--dh-size,max(12px,calc(var(--dh-body) * .875)))}
      .dh-face[data-print-auto] [data-region] :is([data-rule-text].text-lg,.text-lg [data-rule-text]) {font-size:var(--dh-size,min(1.375rem,calc(var(--dh-body) * 1.125)))}
      .dh-face [data-region] [data-rule-text] .leading-relaxed {font-size:inherit}
      .dh-face [data-region] .leading-relaxed {line-height:var(--dh-fit-leading,var(--dh-leading))}
      .dh-face [data-region] img {object-position:var(--dh-position); transform-origin:var(--dh-position); transform:scale(var(--dh-zoom))}
      .dh-face [data-region="插画"] > img {margin:0}
    `}</style>
    {twoSides && decorate && <p>背面已有规则，装饰卡背已停用。</p>}
    {duplex && <button className={button + ' mb-2'} onClick={() => setReverse(!reverse)}>
      当前{back ? '背面' : '正面'} · 翻面{edit && (split?'（下载双面）':'（仅下载当前面）')}</button>}
    <div className="overflow-auto max-w-full">
      <div className={'dh-face w-fit mx-auto '+(theme==='classic'||cyber?'':'themed ')+(theme==='ink'?'lowink':'')} ref={container} style={styles}
        data-surface={coat['--coat'] ? layout.surface??'paper':undefined}
        data-framed={framed || undefined}
        data-title={layout.title} data-body={layout.body || layout.printMode || undefined}
        data-print-auto={layout.printMode && !layout.body || undefined}
        data-cover={back && !twoSides && !!imageBack && layout.showBack===true || undefined} data-continued={split?true:undefined} data-duplex={duplex || undefined} data-rules={twoSides||undefined} data-fixed={layout.printMode || layout.fixed || undefined}>
        {back && !twoSides ? frame(imageBack
          ? <img className="absolute inset-0 w-full h-full" style={{objectFit:layout.showBack?'fill':'cover'}} src={imageBack} alt="卡背"/>
          : <section className="absolute inset-4 flex flex-col gap-4 items-center justify-center text-center border-4 border-double font-bold text-2xl overflow-hidden" style={{background:paper,color:'var(--text)',borderColor:'var(--accent)'}}>
            {mode==='mix' && cover && <img className="absolute inset-0 w-full h-full object-cover opacity-40" src={cover} alt=""/>}
            {mode==='theme' && <div className="absolute inset-5 border rotate-3" style={{borderColor:'var(--accent)'}}/>}
            {(layout.backBadge||['badge','deck','mix','theme'].includes(mode)) && <span data-badge="" className="relative" style={{color:'var(--accent)'}}><Badge type={type} layout={layout} icon={icon} size={mode==='badge'?112:64}/></span>}
            {mode!=='badge' && <span data-back-text="" className="relative break-all max-w-full px-3" style={{fontSize:(layout.backText?.length??0)>22?16:undefined,background:mode==='mix'?paper:undefined}}>{(mode==='deck'||mode==='mix')&&layout.backText || TOOL_CONFIG[type].label}</span>}
          </section>,imageBack?undefined:ornament) : frame(<>
        {badge && !back && (place==='top'||place==='seal') && <div data-region="分类图标" className="items-center">{badge}</div>}
        {layout.showArt!==false && art && !back && <div data-region="插画" style={{height:'var(--dh-fit-art,'+(layout.artHeight??140)+'px)',overflow:'hidden'}}>
          <img src={art} className="w-full h-full object-cover" alt="插画"/>
        </div>}
        {split && back && <div data-region="续文" data-size={continuationSize}
          style={{'--dh-size': continuationSize ? continuationSize+'px' : undefined} as React.CSSProperties}>
          <h2 className="text-xl font-bold">{name} · 续</h2>
          {split.rest && <Markdown text={split.rest}/>}
        </div>}
        {visible.map((i,index) => {
          const region = layout.regions?.[i]
          const beside = badge && ((place==='title' && i===nodes.keys().next().value) ||
            (place==='footer' && i===footers[footers.length-1]))
          const classes = regionClass(i)
          const focus = classes?.includes('my-auto')
          const grow = focus || classes?.includes('flex-grow') || classes?.includes('flex-1')
          return <div key={i} data-beside={beside||undefined} data-region={i + 1} data-focus={focus || undefined} data-size={region?.size} style={{height: region?.height,
            ...(beside?{flexDirection:'row',gap:8}:{}),
            marginTop: index === bottom ? 'auto' : undefined,
            flexGrow: !region?.height && grow ? 1 : undefined,
            '--dh-size': region?.size ? region.size + 'px' : undefined} as React.CSSProperties}>{beside && badge}{split?.rest && i===ids[split.at-1]?split.front:nodes.get(i)}</div>
        })}</>,ornament)}
      </div>
    </div>
    {layout.padding!=null && layout.padding<clearance && <p role="status">手动边距小于装饰范围，建议至少 {clearance} px。</p>}
    {hint && <p className="p-2" role="status">{hint}</p>}
    {error && <p className="text-red-600 dark:text-red-300 p-2" role="alert">{error}。可继续保存草稿。</p>}
    {edit && <details className="p-2">
      <summary className="cursor-pointer">区域顺序、锁定高度与双面</summary>
      <p className="my-2">按模板顺序编号。输入高度或正文字号锁定，清空恢复自动。至少保留一个正面区域。</p>
      {ids.map((i, index) => {
        const r = layout.regions?.[i] ?? {}
        const update = (delta: typeof r) => edit({ ...layout, regions: { ...layout.regions, [i]: { ...r, ...delta } } })
        const move = (by: number) => {
          const order = allIds.slice()
          const from = order.indexOf(i)
          const to = order.indexOf(ids[index + by])
          order[from] = ids[index + by]
          order[to] = i
          edit({ ...layout, order })
        }
        const node = nodes.get(i)
        const title = React.isValidElement<{title?: string}>(node) ? node.props.title : undefined
        return <div key={i} data-adjust={i+1} className="flex flex-wrap gap-1 items-center py-1 border-b border-slate-400/30">
          <button className={button} title="定位并高亮卡面区域" onClick={() => {
            if (twoSides) setReverse(split ? index>=split.at : onBack(i))
            requestAnimationFrame(() => {
              const block = container.current?.querySelector<HTMLElement>(`[data-region="${i+1}"]`)
              block?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
              block?.animate([{ outline: '2px solid #0ea5e9' }, { outline: '2px solid transparent' }], 1400)
            })
          }}>区域 {i+1} {title}</button>
          <button className={button} aria-label="上移" disabled={!index} onClick={() => move(-1)}>↑</button>
          <button className={button} aria-label="下移" disabled={index === ids.length-1} onClick={() => move(1)}>↓</button>
          高<Numeric label="区域高度" value={r.height} min={16} max={2000} change={height => update({ height })}/>
          字<Numeric label="区域正文字号" value={r.size} min={12} max={32} change={size => update({ size })}/>
          <label><input type="checkbox" checked={!!r.back} disabled={!r.back && !ids.some(j => j !== i && !onBack(j))}
            onChange={e => update({ back: e.target.checked })}/>背面</label>
        </div>
      })}
    </details>}
  </div>
}
