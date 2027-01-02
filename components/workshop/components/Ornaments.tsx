import React from 'react'
import { Axe, ArrowUpRight, Crosshair, Target, ShieldCheck, ShieldAlert, Cross, Pickaxe, Beaker, Pill, Wine, Apple, Cherry, Fish, Wheat, CookingPot, WandSparkles, Orbit, Sun, Eclipse, Snowflake, Zap, Waves, Wind, BookOpen, Feather, Pencil, NotepadText, FileSearch, KeyRound, Lock, Fingerprint, Trees, Leaf, Flower, TreePine, FlameKindling, TentTree, Map, Signpost, Rabbit, Bird, Cat, PawPrint, Bug, Snail, Shell, Bone, Medal, Trophy, Award, Flag, Package, Backpack, Wallet, Scale, Cog, CircuitBoard, BatteryCharging, ScanLine, Radar, Wrench, Satellite, Binary } from 'lucide-react'
import { CardLayout, CardType } from '../types'
import { themeKey, themes, frames, ornamentFields } from '../layout'
import { TOOL_CONFIG } from '../constants'
import { renderToolIcon } from '../icons'
import { ArtworkInput } from './ArtworkInput'

const symbols = { Axe:['战斧',Axe],
  ArrowUpRight:['箭矢',ArrowUpRight],
  Crosshair:['准星',Crosshair],
  Target:['靶心',Target],
  ShieldCheck:['守护',ShieldCheck],
  ShieldAlert:['警戒',ShieldAlert],
  Cross:['十字',Cross],
  Pickaxe:['矿镐',Pickaxe],
  Beaker:['烧杯',Beaker],
  Pill:['药丸',Pill],
  Wine:['酒杯',Wine],
  Apple:['苹果',Apple],
  Cherry:['樱桃',Cherry],
  Fish:['鱼',Fish],
  Wheat:['麦穗',Wheat],
  CookingPot:['炖锅',CookingPot],
  WandSparkles:['法杖',WandSparkles],
  Orbit:['星轨',Orbit],
  Sun:['太阳',Sun],
  Eclipse:['日蚀',Eclipse],
  Snowflake:['冰霜',Snowflake],
  Zap:['雷电',Zap],
  Waves:['波涛',Waves],
  Wind:['风',Wind],
  BookOpen:['书本',BookOpen],
  Feather:['羽毛',Feather],
  Pencil:['铅笔',Pencil],
  NotepadText:['笔记',NotepadText],
  FileSearch:['调查',FileSearch],
  KeyRound:['钥匙',KeyRound],
  Lock:['上锁',Lock],
  Fingerprint:['指纹',Fingerprint],
  Trees:['林地',Trees],
  Leaf:['叶片',Leaf],
  Flower:['花朵',Flower],
  TreePine:['松树',TreePine],
  FlameKindling:['营火',FlameKindling],
  TentTree:['营地',TentTree],
  Map:['地图',Map],
  Signpost:['路标',Signpost],
  Rabbit:['野兔',Rabbit],
  Bird:['飞鸟',Bird],
  Cat:['猫',Cat],
  PawPrint:['足迹',PawPrint],
  Bug:['虫',Bug],
  Snail:['蜗牛',Snail],
  Shell:['贝壳',Shell],
  Bone:['骨头',Bone],
  Medal:['勋章',Medal],
  Trophy:['奖杯',Trophy],
  Award:['荣誉',Award],
  Flag:['旗帜',Flag],
  Package:['包裹',Package],
  Backpack:['背包',Backpack],
  Wallet:['钱袋',Wallet],
  Scale:['天平',Scale],
  Cog:['齿轮',Cog],
  CircuitBoard:['电路',CircuitBoard],
  BatteryCharging:['能源',BatteryCharging],
  ScanLine:['扫描',ScanLine],
  Radar:['雷达',Radar],
  Wrench:['工具',Wrench],
  Satellite:['卫星',Satellite],
  Binary:['编码',Binary] } as const
const groups = ['武器与装备','物品与食材','魔法与元素','调查与记录','自然与探索','生物','组织与交易','机械与赛博']
const positions = ['左上','右上','右下','左下']
type Frame = NonNullable<CardLayout['frameStyle']>

// Original corner paths use fixed view boxes. Only the four connecting edges stretch.
const paths:Record<Frame,string> = {
  classic:'M22 2H2V22',
  scroll:'M24 1H8Q1 1 1 8V24M19 5C5 5 5 19 12 15S9 8 7 11M3 3L6 6',
  crest:'M24 2H14L10 6H6V10L2 14V24M1 1L6 2L2 6ZM9 9L15 11L11 15Z',
  rune:'M24 1H12L1 12V24M1 1L10 3L3 10ZM8 15L15 8L15 15Z',
  archive:'M24 3H3V24M9 0V10M0 9H10M15 6H22',
  gear:'M24 2H13L10 6H6V10L2 13V24M14 10a4 4 0 1 0 .1 0M4 4L1 1',
  tech:'M24 1H14L1 14V24M19 3L3 19M20 7L7 20',
  line:'M22 1H1V22',none:''
}

type Props = {layout:CardLayout;type:CardType;icon?:string}
export const nativeIcon = (type:CardType)=>type===CardType.CYBERWARE || type===CardType.EXTERNAL_GEAR
export function Badge({layout:l,type,icon,size=l.badgeSize??24}:Props & {size?:number|string}){
  const key=l.badge??''
  if((key==='upload'||(!key && nativeIcon(type))) && icon) return <img src={icon} alt="" style={{width:size,height:'auto',maxHeight:'100%',aspectRatio:'1',objectFit:'contain'}}/>
  if(Object.hasOwn(symbols,key)){
    const Icon=symbols[key as keyof typeof symbols][1]
    return <Icon size={size} strokeWidth={1.6}/>
  }
  return renderToolIcon(Object.hasOwn(TOOL_CONFIG,key)?key as CardType:type,{size})
}

export function frameOf(l:CardLayout){
  return l.frameStyle ?? (l.theme==='custom' && l.border==='none'?'none':themes[themeKey(l)][3])
}

export function decorated(l:CardLayout){
  return !!l.frameStyle || !!l.cornerStyle || !['line','classic'].includes(frameOf(l)) ||
    [l.frameWidth,l.frameColor,l.frameInset,l.corners,l.cornerSize,l.cornerOpacity].some(v=>v!=null)
}

export function Ornament({layout:l,type,icon,back}:Props & {back:boolean}){
  const frame=frameOf(l)
  const size=l.cornerSize??16
  const inset=l.frameInset??5
  const mask=l.corners??(frame==='line'&&!l.cornerStyle?0:15)
  const custom=frame!=='none' && decorated(l)
  return <>
    {l.watermark && !back && <span aria-hidden="true" className="absolute pointer-events-none overflow-hidden inset-0" style={{zIndex:11}}>
      <span style={{position:'absolute',left:(l.markX??50)+'%',top:(l.markY??50)+'%',width:(l.markSize??50)+'%',
        color:l.markColor??'var(--accent)',opacity:(l.markOpacity??5)/100,transform:'translate(-50%,-50%) rotate('+(l.markAngle??0)+'deg)'}}>
        <Badge layout={l} type={type} icon={icon} size="100%"/>
      </span>
    </span>}
    {custom && <span aria-hidden="true" className="absolute pointer-events-none" style={{inset,color:l.frameColor??'var(--accent)',zIndex:12,
      border:(l.frameWidth??1)+'px '+(frame==='crest'||frame==='scroll'?'double':'solid')+' currentColor'}}>
      {positions.map((p,i)=> (mask & (1<<i))!==0 && <svg key={p} width={size} height={size} viewBox="0 0 24 24" style={{
        position:'absolute',...((i===0||i===3)?{left:2}:{right:2}),...(i<2?{top:2}:{bottom:2}),
        transform:'rotate('+i*90+'deg)',opacity:(l.cornerOpacity??90)/100}}>
        <path d={paths[l.cornerStyle??frame]} stroke="currentColor" fill="none" strokeWidth="1.6" strokeLinejoin="round"/>
      </svg>)}
    </span>}
  </>
}

export function OrnamentControls({layout:l,type,icon,edit,upload}:Props & {edit:(l:CardLayout)=>void;upload:(src?:string)=>void}){
  const set=(delta:Partial<CardLayout>)=>edit({...l,...delta})
  const color=(key:'frameColor'|'badgeColor'|'markColor',label:string)=><label>{label} <input type="color"
    value={l[key]??(l.theme==='custom'?l.accent:undefined)??themes[themeKey(l)][2]} onChange={e=>set({[key]:e.target.value})}/></label>
  const sliders=(...keys:(keyof typeof ornamentFields)[])=>keys.map(key=>{
    const [label,min,max,base]=ornamentFields[key]
    return <label key={key} className="flex items-center gap-1">{label}<input className="w-24" type="range" min={min} max={max}
      value={l[key]??base} onChange={e=>set({[key]:e.target.valueAsNumber})}/>{l[key]??base}</label>
  })
  const mask=l.corners??(frameOf(l)==='line'&&!l.cornerStyle?0:15)
  return <details className="mb-3 rounded border border-slate-400/40 p-2">
    <summary className="cursor-pointer">边框、角饰、徽章与水印</summary>
    <div className="flex items-center flex-wrap gap-3 py-3">
      <label>边框 <select value={l.frameStyle??''} onChange={e=>set({frameStyle:e.target.value as Frame||undefined})}>
        <option value="">跟随主题</option>{Object.entries(frames).map(([k,v])=><option value={k} key={k}>{v}</option>)}
      </select></label>
      {frameOf(l)!=='none' && <>
        <label>角饰 <select value={l.cornerStyle??''} onChange={e=>set({cornerStyle:e.target.value as Frame||undefined})}>
          <option value="">跟随边框</option>{Object.entries(frames).filter(([key])=>key!=='none').map(([k,v])=><option key={k} value={k}>{v}</option>)}
        </select></label>
        {color('frameColor','线色')}{sliders('frameWidth','frameInset','cornerSize','cornerOpacity')}
        <label><input type="checkbox" checked={mask===15} onChange={e=>set({corners:e.target.checked?15:0})}/> 全部角饰</label>
        {positions.map((p,i)=><label key={p}><input type="checkbox" checked={!!(mask&(1<<i))} onChange={()=>set({corners:mask^(1<<i)})}/> {p}</label>)}
      </>}
    </div>
    <div className="flex items-center flex-wrap gap-3 border-t py-3">
      <Badge layout={l} type={type} icon={icon} size={28}/>
      <label>徽章图案 <select value={l.badge??''} onChange={e=>set({badge:e.target.value||undefined})}>
        <option value="">自动匹配</option>
        {icon && <option value="upload">上传图标</option>}
        <optgroup label="卡种">{Object.values(CardType).map(t=><option value={t} key={t}>{TOOL_CONFIG[t].label}</option>)}</optgroup>
        {groups.map((g,i)=><optgroup label={g} key={g}>{Object.entries(symbols).slice(i*8,i*8+8).map(([k,[name]])=><option key={k} value={k}>{name}</option>)}</optgroup>)}
      </select></label>
      {l.badge && (l.badge==='upload'?!icon:!Object.hasOwn(symbols,l.badge)&&!Object.hasOwn(TOOL_CONFIG,l.badge)) && <span>图标不可用，暂用卡种图标</span>}
      <label>徽章位置 <select value={l.badgePlace??''} onChange={e=>set({badgePlace:e.target.value as CardLayout['badgePlace']||undefined})}>
        <option value="">模板默认</option><option value="top">顶部</option><option value="title">标题旁</option><option value="seal">独立图章</option><option value="footer">底栏旁</option>
      </select></label>
      {color('badgeColor','徽章色')}{sliders('badgeSize','badgeOpacity')}
      {nativeIcon(type) ? <span>在下方装备资料中上传或移除图标。</span> : <>
        <ArtworkInput slot="icon" label="上传徽章" ratio={1} limit={512} onChange={upload}/>
        {icon && <button onClick={()=>upload()}>移除图标</button>}
      </>}
      <p className="w-full">正面显示由「分类图标」控制。上传图标会替换本卡已有图标。</p>
      <label><input type="checkbox" checked={!!l.backBadge} onChange={e=>set({backBadge:e.target.checked})}/> 文字卡背显示徽章</label>
      <label><input type="checkbox" checked={!!l.watermark} onChange={e=>set({watermark:e.target.checked})}/> 背景水印</label>
      {l.watermark && <>{color('markColor','水印色')}{sliders('markX','markY','markSize','markAngle','markOpacity')}</>}
      <button className="underline" onClick={()=>set({frameColor:undefined,badgeColor:undefined,markColor:undefined})}>颜色跟随主题</button>
    </div>
  </details>
}
