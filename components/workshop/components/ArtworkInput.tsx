import React, { useEffect, useRef, useState } from 'react'

import { originals, type CardData, type LibraryItem, type ImageSlot } from '../types'

export const ArtworkContext = React.createContext<{
  card:CardData; library:LibraryItem[]
  apply:(key:ImageSlot,src?:string,original?:string)=>void
} | null>(null)

const kb = (n:number)=>Math.ceil(n/1024)+' KB'
type Source = { image:HTMLImageElement; bytes:number }

export function ArtworkInput({label,ratio,slot,back=false,limit=back?3000:2048,onChange}:{
  slot?:ImageSlot;label:string;ratio:number;back?:boolean;limit?:number;onChange:(value:string)=>void
}) {
  const media=React.useContext(ArtworkContext)
  const current=slot && media?.card[slot]
  const saved=slot && media?.card[originals]?.[slot]
  const [angle,rotate]=useState(0)
  const [mirror,flip]=useState(false)
  const [browse,setBrowse]=useState(false)
  const pending=useRef(0)
  const [source,setSource]=useState<Source>()
  const [result,setResult]=useState('')
  const [quality,setQuality]=useState(back?95:86)
  const [crop,setCrop]=useState(true)
  const [pos,setPos]=useState({x:.5,y:.5,zoom:1})
  const [error,setError]=useState('')
  const drag=useRef<{x:number;y:number}|undefined>(undefined)
  const canvas=useRef<HTMLCanvasElement>(null)
  const clamp=(v:number)=>Math.min(1,Math.max(0,v))
  const image=source?.image
  const width=image ? angle%180 ? image.height:image.width : 1
  const height=image ? angle%180 ? image.width:image.height : 1
  const aspect=image && !crop ? width/height : ratio
  const stretch=back && !crop
  const w=image ? Math.min(width,height*aspect)/(stretch?1:pos.zoom) : 1
  const h=w/aspect
  React.useLayoutEffect(()=>{
    const el=canvas.current
    if(!el || !image) return
    const target=stretch?ratio:aspect
    const long=Math.min(limit,stretch?Math.max(w,h*target,h,w/target):Math.max(w,h))
    el.width=Math.max(1,Math.round(long*Math.min(1,target)))
    el.height=Math.max(1,Math.round(long/Math.max(1,target)))
    const ctx=el.getContext('2d')!
    ctx.imageSmoothingQuality='high'
    ctx.save()
    ctx.scale(el.width/w,el.height/h)
    ctx.translate(width/2-(width-w)*pos.x,height/2-(height-h)*pos.y)
    ctx.scale(mirror?-1:1,1)
    ctx.rotate(angle*Math.PI/180)
    ctx.drawImage(image,-image.width/2,-image.height/2)
    ctx.restore()
    setResult('')
    const timer=setTimeout(()=>{
      const value=quality===100?el.toDataURL('image/png'):el.toDataURL('image/webp',quality/100)
      if(value==='data:,') setError('无法压缩该图片，请降低原图尺寸')
      else setResult(value)
    },120)
    return ()=>clearTimeout(timer)
  },[image,limit,w,h,pos,quality,ratio,aspect,stretch,angle,mirror,width,height])
  async function open(raw:string|File){
    const request=++pending.current
    setError(''); setResult(''); setSource(undefined);setBrowse(false)
    try{
      const src=typeof raw==='string'?raw:await new Promise<string>((resolve,reject)=>{
        const reader=new FileReader()
        reader.onload=()=>resolve(String(reader.result))
        reader.onerror=()=>reject(new Error('图片无法读取'))
        reader.readAsDataURL(raw)
      })
      if(!/^data:image\/(png|jpeg|webp);base64,/i.test(src))throw new Error('请选择本地 PNG、JPEG 或 WebP 图片')
      const image=new Image()
      image.src=src
      await image.decode()
      if(request!==pending.current)return
      if(image.width*image.height>40000000)throw new Error('图片超过 4000 万像素，请先缩小')
      rotate(0);flip(false);setPos({x:.5,y:.5,zoom:1})
      setSource({image,bytes:typeof raw==='string'?src.length*.75:raw.size})
    }catch(e){if(request===pending.current)setError(e instanceof Error?e.message:'无法读取图片')}
  }
  const size=media?.card.workshopLayout?.printSize??{width:63,height:88}
  const dpi=Math.floor(25.4*Math.min(w,canvas.current?.width??0)/size.width)
  return <div className="text-sm space-y-2 max-w-full" data-image-slot={slot}>
    <label className="cursor-pointer underline">{label}
      <input type="file" hidden accept="image/png,image/jpeg,image/webp" onChange={async e=>{
        const file=e.target.files?.[0]
        e.target.value=''
        if(!file)return
        setError('')
        setResult('')
        setSource(undefined)
        if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>10*1024*1024){
          setError('请选择不超过 10 MB 的 PNG、JPEG 或 WebP 图片');return
        }
        await open(file)
      }}/>
    </label>
    {slot && media && <>
      {current && <button className="ml-3 underline" onClick={()=>open(saved||current)}>{saved?'从原图重裁':'从现图重裁'}</button>}
      <button className="ml-3 underline" onClick={()=>setBrowse(!browse)}>卡库选图</button>
      {browse && <div className="max-h-44 overflow-auto grid grid-cols-3 gap-2">
        {!media.library.some(({data})=>[data.workshopArt,data.workshopBack,data.icon].some(v=>v?.startsWith('data:image/'))) && <span className="col-span-3">卡库暂无可用图片</span>}
        {media.library.map(({id,data})=>(['workshopArt','workshopBack','icon'] as const).map(key=>{
          const src=data[originals]?.[key]||data[key]
          return src?.startsWith('data:image/') && <button key={id+key} onClick={()=>open(src)}>
            <img loading="lazy" src={data[key]} alt="" className="h-14 w-full object-contain"/>{data.name} · {key==='icon'?'图标':key==='workshopArt'?'插画':'卡背'}
          </button>
        }))}
      </div>}
    </>}
    {error && <p role="alert">{error}</p>}
    {image && source && <div className="space-y-2 p-2 border rounded">
      <canvas ref={canvas} className="max-w-full max-h-64 cursor-move touch-none mx-auto bg-slate-300"
        onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);drag.current={x:e.clientX,y:e.clientY}}}
        onLostPointerCapture={()=>{drag.current=undefined}}
        onPointerMove={e=>{
          if(!drag.current)return
          const dx=e.clientX-drag.current.x,dy=e.clientY-drag.current.y
          drag.current={x:e.clientX,y:e.clientY}
          const rect=e.currentTarget.getBoundingClientRect()
          setPos(p=>({...p,x:width-w>0.01?clamp(p.x-dx*w/rect.width/(width-w)):p.x,
            y:height-h>0.01?clamp(p.y-dy*h/rect.height/(height-h)):p.y}))
        }}/>
      <div className="flex gap-3"><button onClick={()=>{rotate((angle+90)%360);setPos({x:.5,y:.5,zoom:1})}}>旋转 90°</button><button aria-pressed={mirror} onClick={()=>flip(!mirror)}>水平翻转</button></div>
      {slot && <p>应用后替换当前图片。保存到本地时保留工作原图，导出仅含成品。</p>}
      {result && slot && slot!=='icon' && <p>按 {size.width} mm 宽估算约 {dpi} DPI{dpi<300?' · 建议使用更高分辨率的原图':''}</p>}
      {back ? <label>卡背适配 <select value={crop?'crop':'stretch'} onChange={e=>setCrop(e.target.value==='crop')}>
        <option value="crop">等比裁剪 · 拖动取景</option><option value="stretch">整图拉伸 · 可能变形</option>
      </select></label> : <label><input type="checkbox" checked={crop} onChange={e=>setCrop(e.target.checked)}/> 按卡面比例裁剪 · 拖动取景</label>}
      {!stretch && <label className="block">缩放 <input type="range" min={1} max={5} step={.05} value={pos.zoom} onChange={e=>setPos({...pos,zoom:+e.target.value})}/></label>}
      <label className="block">质量 {quality}% <input type="range" min={40} max={100} value={quality} onChange={e=>setQuality(+e.target.value)}/></label>
      {result && <p>{canvas.current?.width} × {canvas.current?.height} px · {quality===100?'PNG 无损编码':'WebP'}{back && (w<745 || h<1040)?' · 原图选区较小，标准卡印刷可能不够清晰':''}</p>}
      <p>{kb(source.bytes)} → {result?kb(result.split(',')[1].length*.75):'处理中'} · 保留透明通道</p>
      <button className="rounded bg-sky-700 text-white p-2" disabled={!result} onClick={()=>{if(slot && media)media.apply(slot,result,image.src);else onChange(result);setSource(undefined);setResult('')}}>应用图片</button>
      <button className="ml-3" onClick={()=>{setSource(undefined);setResult('')}}>取消</button>
    </div>}
  </div>
}
