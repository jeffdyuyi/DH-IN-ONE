import React, { useRef } from 'react'
import { CardData } from '../types'
import { generateCanvas } from '../utils'
import { ArtworkInput } from './ArtworkInput'

export const paperDefaults = {width:63,height:88,margin:6,bleed:2,safe:1,dpi:300,flip:'long',marks:true,cover:''}
type Options = typeof paperDefaults
export type PrintPair = { id:string; width:number; height:number; front:string; back?:string }

export function PrintOptions({options,change}:{options:Options;change:(o:Options)=>void}) {
  return <div className="space-y-2">
    <div className="flex gap-3 flex-wrap">
      <button onClick={()=>change({...options,width:63,height:88})}>标准 63 × 88</button>
      <button onClick={()=>change({...options,width:63.5,height:88.9})}>扑克 63.5 × 88.9</button>
      {(['width','height','margin','bleed','safe','dpi'] as const).map((key,i)=>
        <label key={key}>{['宽','高','纸边距','出血','安全边距','DPI'][i]} <input type="number" className="bg-transparent border rounded w-16"
          value={options[key]} min={i<2?20:key==='dpi'?150:0} max={i<2?279:key==='dpi'?600:30}
          onChange={e=>change({...options,[key]:Number(e.target.value)})}/></label>)}
      <select className="dark:bg-zinc-900" value={options.flip} onChange={e=>change({...options,flip:e.target.value})}>
        <option value="long">双面 · 长边翻转</option><option value="short">双面 · 短边翻转</option><option value="single">仅正面</option>
      </select>
      <label><input type="checkbox" checked={options.marks} onChange={()=>change({...options,marks:!options.marks})}/> 裁切标记</label>
      <ArtworkInput back label="选择统一卡背" ratio={options.width>0&&options.height>0?options.width/options.height:63/88} onChange={cover=>change({...options,cover})}/>
      {options.cover && <button onClick={()=>change({...options,cover:''})}>清除统一卡背</button>}
    </div>
    <p>单位为毫米，单卡指定尺寸优先。卡面等比置于安全区，边缘颜色延展至出血线。规则续面和单卡自定义优先，统一卡背仅补充默认背面。金属与箔光仅模拟视觉效果。无背面时保留空位。</p>
  </div>
}

function grid(w:number,h:number,o:Options) {
  const pad=o.bleed+(o.marks?2:0)
  const dx=w+pad*2, dy=h+pad*2
  const cols=Math.floor((210-2*o.margin)/dx), rows=Math.floor((297-2*o.margin)/dy)
  if(cols<1||rows<1||Math.min(w,h)<=2*o.safe) throw new Error('尺寸超出 A4 可打印区域，请调整边距或尺寸')
  return {cols,rows,dx,dy}
}

export async function printPair(card:CardData,o:Options,mount:(back:boolean)=>HTMLElement):Promise<PrintPair> {
  const {width,height}=card.workshopLayout?.printSize??o
  if (![width,height,o.safe,o.margin,o.bleed,o.dpi].every(Number.isFinite) || Math.min(width,height)<20 ||
    Math.min(o.safe,o.margin,o.bleed)<0 || Math.max(o.safe,o.margin,o.bleed)>30 ||
    o.dpi<150 || o.dpi>600) throw new Error('请检查尺寸、边距（0–30 mm）与分辨率（150–600 DPI）')
  grid(width,height,o)
  const root=mount(false)
  const holder=root.closest<HTMLElement>('.dh-face')
  const ratio=o.dpi/25.4
  async function raster(el:HTMLElement) {
    await document.fonts.ready
    await Promise.all(Array.from(el.querySelectorAll('img'),img=>img.decode()))
    el.dispatchEvent(new Event('workshop:measure'))
    const w=width-2*o.safe,h=height-2*o.safe
    const scale=Math.min(w/el.offsetWidth,h/el.offsetHeight)
    if(!scale || Math.max(w/el.offsetWidth,h/el.offsetHeight)/scale>1.35)
      throw new Error('卡面比例与印刷尺寸差异过大，请调整卡高、指定尺寸或改用双面')
    const source=await generateCanvas(el.id,ratio*scale)
    if(!source) throw new Error('印刷图生成失败')
    const out=document.createElement('canvas')
    out.width=Math.round((width+2*o.bleed)*ratio)
    out.height=Math.round((height+2*o.bleed)*ratio)
    const ctx=out.getContext('2d')!
    ctx.fillStyle='#fff'
    ctx.fillRect(0,0,out.width,out.height)
    ctx.fillStyle=getComputedStyle(el).backgroundColor
    ctx.fillRect(0,0,out.width,out.height)
    const factor=Math.min(w*ratio/source.width,h*ratio/source.height)
    const x=source.width*factor,y=source.height*factor
    ctx.drawImage(source,(out.width-x)/2,(out.height-y)/2,x,y)
    const result=out.toDataURL('image/png')
    if(result==='data:,') throw new Error('图像超出浏览器容量，请降低 DPI')
    return result
  }
  const front=await raster(root)
  let back:string|undefined
  if(o.flip!=='single') {
    if(holder?.dataset.rules) back=await raster(mount(true))
    else if(o.cover && card.workshopLayout?.showBack!==false && !card.workshopBack && !card.workshopLayout?.backMode) back=o.cover
    else if(holder?.dataset.duplex) back=await raster(mount(true))
  }
  return {id:card.id,width,height,front,back}
}

export function PrintSheets({pairs,omitted,options:o,close}:{pairs:PrintPair[];omitted:string[];options:Options;close:()=>void}) {
  const ref=useRef<HTMLIFrameElement>(null)
  const sizes=new Map<string,PrintPair[]>()
  for(const p of pairs){
    const key=p.width+'x'+p.height
    if(!sizes.has(key)) sizes.set(key,[])
    sizes.get(key)!.push(p)
  }
  const pages:string[]=[]
  for(const items of sizes.values()){
    const {width:w,height:h}=items[0]
    const {cols,rows,dx,dy}=grid(w,h,o)
    for(let i=0;i<items.length;i+=cols*rows){
      const sheet=items.slice(i,i+cols*rows)
      for(const back of o.flip==='single'?[false]:[false,true]){
        const cells=sheet.map((p,j)=>{
          const col=j%cols,row=Math.floor(j/cols)
          const x=105+(col-(cols-1)/2)*dx, y=148.5+(row-(rows-1)/2)*dy
          const left=(back&&o.flip==='long'?210-x:x)-w/2
          const top=(back&&o.flip==='short'?297-y:y)-h/2
          const src=back?p.back:p.front
          let marks=''
          if(o.marks) for(const a of [-1,1]) for(const b of [-1,1]){
            const X=left+(a>0?w:0),Y=top+(b>0?h:0)
            marks+='<i style="left:'+X+'mm;top:'+(Y+b*(o.bleed+1))+'mm;height:1.6mm;border-left:.12mm solid"></i>'+
              '<i style="left:'+(X+a*(o.bleed+1))+'mm;top:'+Y+'mm;width:1.6mm;border-top:.12mm solid"></i>'
          }
          return marks+(src?'<img src="'+src+'" style="left:'+(left-o.bleed)+'mm;top:'+(top-o.bleed)+'mm;width:'+(w+2*o.bleed)+'mm;height:'+(h+2*o.bleed)+'mm">':'')
        }).join('')
        pages.push('<section>'+cells+'</section>')
      }
    }
  }
  const html='<!doctype html><meta charset="utf-8"><style>@page{size:A4 portrait;margin:0}body{margin:0}section{width:210mm;height:297mm;position:relative;overflow:hidden;break-after:page;background:white}section:last-child{break-after:auto}img,i{position:absolute;object-fit:cover}i{transform:translate(-50%,-50%)}@media screen{body{background:#777}section{margin:8px auto}}</style>'+pages.join('')
  return <div className="fixed inset-0 z-50 bg-white text-slate-900 flex flex-col p-3 gap-2">
    {omitted.length>0 && <p className="max-h-20 overflow-auto text-red-700" role="alert">未拼入 {omitted.length} 张 · {omitted.join('、')}。关闭预览后可查看原因或重试。</p>}
    <p>{pairs.length} 张 · A4 共 {pages.length} 页 · {o.flip==='single'?'单面':o.flip==='long'?'长边翻转':'短边翻转'}。选择实际大小 100%、无边距，关闭页眉页脚。请先试印一页核对偏移。</p>
    <div className="flex gap-4"><button className="bg-sky-700 text-white rounded px-3 py-2" onClick={async()=>{
      const win=ref.current?.contentWindow
      if(!win || win.document.images.length<pairs.length) return alert('请等待页面加载')
      try { await Promise.all(Array.from(win.document.images,img=>img.decode())); win.print() }
      catch { alert('图片加载失败，请检查预览') }
    }}>打印 / 另存为 PDF</button><button onClick={close}>关闭预览</button></div>
    <iframe title="A4 拼版预览" ref={ref} className="flex-1 w-full" srcDoc={html}/>
  </div>
}
