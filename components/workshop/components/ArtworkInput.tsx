import React, { useEffect, useRef, useState } from 'react'

const kb = (n:number)=>Math.ceil(n/1024)+' KB'
type Source = { image:HTMLImageElement; bytes:number }

export function ArtworkInput({label,ratio,back=false,limit=back?3000:2048,onChange}:{
  label:string;ratio:number;back?:boolean;limit?:number;onChange:(value:string)=>void
}) {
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
  const aspect=image && !crop ? image.width/image.height : ratio
  const stretch=back && !crop
  const w=image ? Math.min(image.width,image.height*aspect)/(stretch?1:pos.zoom) : 1
  const h=w/aspect
  useEffect(()=>{
    const el=canvas.current
    if(!el || !image) return
    const target=stretch?ratio:aspect
    const long=Math.min(limit,stretch?Math.max(w,h*target,h,w/target):Math.max(w,h))
    el.width=Math.max(1,Math.round(long*Math.min(1,target)))
    el.height=Math.max(1,Math.round(long/Math.max(1,target)))
    const ctx=el.getContext('2d')!
    ctx.imageSmoothingQuality='high'
    ctx.drawImage(image,(image.width-w)*pos.x,(image.height-h)*pos.y,w,h,0,0,el.width,el.height)
    setResult('')
    const timer=setTimeout(()=>{
      const value=quality===100?el.toDataURL('image/png'):el.toDataURL('image/webp',quality/100)
      if(value==='data:,') setError('无法压缩该图片，请降低原图尺寸')
      else setResult(value)
    },120)
    return ()=>clearTimeout(timer)
  },[image,limit,w,h,pos,quality,ratio,aspect,stretch])
  return <div className="text-sm space-y-2">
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
        const url=URL.createObjectURL(file)
        try {
          const image=new Image()
          image.src=url
          await image.decode()
          if(image.width*image.height>40000000) throw new Error('图片超过 4000 万像素，请先缩小')
          setPos({x:.5,y:.5,zoom:1})
          setSource({image,bytes:file.size})
        } catch(e){ setError(e instanceof Error?e.message:'图片无法读取') }
        finally {URL.revokeObjectURL(url)}
      }}/>
    </label>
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
          setPos(p=>({...p,x:image.width-w>0.01?clamp(p.x-dx*w/rect.width/(image.width-w)):p.x,
            y:image.height-h>0.01?clamp(p.y-dy*h/rect.height/(image.height-h)):p.y}))
        }}/>
      {back ? <label>卡背适配 <select value={crop?'crop':'stretch'} onChange={e=>setCrop(e.target.value==='crop')}>
        <option value="crop">等比裁剪 · 拖动取景</option><option value="stretch">整图拉伸 · 可能变形</option>
      </select></label> : <label><input type="checkbox" checked={crop} onChange={e=>setCrop(e.target.checked)}/> 按卡面比例裁剪 · 拖动取景</label>}
      {!stretch && <label className="block">缩放 <input type="range" min={1} max={5} step={.05} value={pos.zoom} onChange={e=>setPos({...pos,zoom:+e.target.value})}/></label>}
      <label className="block">质量 {quality}% <input type="range" min={40} max={100} value={quality} onChange={e=>setQuality(+e.target.value)}/></label>
      {result && <p>{canvas.current?.width} × {canvas.current?.height} px · {quality===100?'PNG 无损编码':'WebP'}{back && (w<745 || h<1040)?' · 原图选区较小，标准卡印刷可能不够清晰':''}</p>}
      <p>{kb(source.bytes)} → {result?kb(result.split(',')[1].length*.75):'处理中'} · 保留透明通道</p>
      <button className="rounded bg-sky-700 text-white p-2" disabled={!result} onClick={()=>{onChange(result);setSource(undefined);setResult('')}}>应用图片</button>
      <button className="ml-3" onClick={()=>{setSource(undefined);setResult('')}}>取消</button>
    </div>}
  </div>
}
