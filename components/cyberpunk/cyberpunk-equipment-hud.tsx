"use client"

import { vaultStorage } from '@/lib/vault/vault-storage'
import type { VaultCard } from '@/lib/vault/vault-types'
import { effectiveGearStats, installedGear, installedAugmentation } from '@/lib/vault/cross-flavor-equipper'
import React, { useState } from 'react'
import { useSheetStore } from '@/lib/sheet-store'
import type {
  CyberpunkAugmentation,
  CyberpunkBodyZoneKey,
  CyberpunkExternalGear,
  CyberpunkSheetExtension,
} from '@/types/cyberpunk'
import { getZoneSlotLimit } from '@/lib/cyberpunk/cyberpunk-data-normalizer'
import { CyberpunkPortraitFrame } from './cyberpunk-portrait-frame'
import { CyberpunkSquareIcon } from './cyberpunk-square-icon'
import { CyberpunkCardDisplay } from './cyberpunk-card-display'
import {
  Cpu,
  Sword,
  Shield,
  Package,
  Plus,
} from 'lucide-react'

interface CyberpunkEquipmentHudProps {
  cyberpunkData: CyberpunkSheetExtension
  characterImage?: string
  onChangeCyberpunk: (updated: CyberpunkSheetExtension) => void
  onPortraitChange?: (patch: {
    portrait?: string
    portraitScale?: number
    portraitPosition?: { x: number; y: number }
  }) => void
  onOpenSelectModal: (
    type: 'weapon' | 'armor' | 'augmentation' | 'external',
    zoneKey?: CyberpunkBodyZoneKey | string,
    slotIndex?: number
  ) => void
}

interface ActiveItemDetail {
  id: string
  name: string
  icon?: string | null
  image?: string | null
  tier?: string
  zoneName?: string
  slotCost?: number | string
  typeLabel?: string
  trait?: string
  range?: string
  damage?: string
  burden?: string
  damageType?: string
  armorScore?: number | string
  majorThreshold?: number | string
  severeThreshold?: number | string
  stats?: Array<{ label: string; value: string | number; color?: string }>
  rulesText?: string
  description?: string
  onReplace?: () => void
  onRemove?: () => void
}

export function CyberpunkEquipmentHud({
  cyberpunkData,
  characterImage,
  onChangeCyberpunk,
  onPortraitChange,
  onOpenSelectModal,
}: CyberpunkEquipmentHudProps) {
  const formData = useSheetStore((state) => state.sheetData)
  const setFormData = useSheetStore((state) => state.setSheetData)

  const currentTier = cyberpunkData.tier || 'T1'
  const getZoneCapacity = (zoneKey: CyberpunkBodyZoneKey) => getZoneSlotLimit(cyberpunkData,zoneKey)

  // 手动调整指定部位槽位上限
  const handleAdjustZoneCapacity = (zoneKey: CyberpunkBodyZoneKey | 'external', delta: number) => {
    const currentCap = getZoneCapacity(zoneKey)
    const newCap = Math.max(1, Math.min(10, currentCap + delta))
    const updatedLimits = {
      ...(cyberpunkData.zoneSlotLimits || {}),
      [zoneKey]: newCap,
    }
    onChangeCyberpunk({
      ...cyberpunkData,
      zoneSlotLimits: updatedLimits,
    })
  }

  // 浮窗状态：hoveredItem 为临时悬停，pinnedItem 为点击常驻
  const [hoveredItem, setHoveredItem] = useState<ActiveItemDetail | null>(null)
  const [pinnedItem, setPinnedItem] = useState<ActiveItemDetail | null>(null)
  const activeTooltip = pinnedItem || hoveredItem

  // 各身体区域已装配义体数据
  const upperLimbAugs = cyberpunkData.zones?.upper_limb?.augmentations || []
  const lowerLimbAugs = cyberpunkData.zones?.lower_limb?.augmentations || []
  const headAugs = cyberpunkData.zones?.head?.augmentations || []
  const torsoAugs = cyberpunkData.zones?.torso?.augmentations || []

  // 外置装备列表 (仅激活状态且占用槽位 > 0 的计入已用槽位)
  const externalGears = cyberpunkData.externalGear || []
  const usedExternalSlots = externalGears
    .filter((g) => g.active)
    .reduce(
      (sum, g) => sum + (Math.max(0,g.slots??g.slotCost??1)),
      0
    )

  // Only cards explicitly linked during installation are eligible for refresh.
  const links=[
    ...externalGears.map(item=>({item,zone:null})),
    ...Object.entries(cyberpunkData.zones??{}).flatMap(([key,group])=>
      (group?.augmentations??[]).map(item=>({item,zone:key as CyberpunkBodyZoneKey})))
  ].filter(({item})=>item.sourceCardId && item.sourceUpdatedAt!=null)
  const sourceKeys=JSON.stringify([...new Set(links.map(({item})=>item.sourceCardId))])
  const [sources,setSources]=useState(new Map<string,VaultCard>())
  React.useEffect(()=>{
    const ids:string[]=JSON.parse(sourceKeys)
    if(!ids.length)return
    let request=0
    async function refresh(){
      const ticket=++request
      try{
        const cards=await Promise.all(ids.map(id=>vaultStorage.getCardById(id)))
        if(ticket===request)setSources(new Map(cards.flatMap(card=>card?[[card.id,card] as const]:[])))
      }catch{if(ticket===request)setSources(new Map())}
    }
    void refresh()
    const unsubscribe=vaultStorage.subscribe(refresh)
    window.addEventListener('focus',refresh)
    return ()=>{request++;unsubscribe();window.removeEventListener('focus',refresh)}
  },[sourceKeys])

  function syncSource({item,zone}:typeof links[number],source:VaultCard){
    const confirmChange=(cost:number)=>confirm('更新「'+item.name+'」为「'+source.name+'」？槽位 '+(item.slotCost??item.slots??1)+' → '+cost+'。将替换卡牌资料，保留安装位置和激活状态。战斗栏需另行同步。')
    if(zone){
      const group=cyberpunkData.zones?.[zone]
      if(!group || !['cyberware','loot'].includes(source.category))return alert('来源类型已变，请重新安装')
      const fresh=installedAugmentation(source,zone)
      const cost=fresh.slots??1
      const other=group.augmentations.reduce((n,a)=>n+(a===item?0:a.slotCost??a.slots??1),0)
      if(other+cost>getZoneCapacity(zone))return alert('更新后将超出部位槽位上限')
      if(!confirmChange(cost))return
      const augmentations=group.augmentations.map(a=>a===item?{...a,...fresh,id:a.id,slotCost:cost}:a)
      onChangeCyberpunk({...cyberpunkData,zones:{...cyberpunkData.zones,[zone]:{...group,augmentations}}})
    }else{
      if(!['external_gear','weapon','armor','cyberware'].includes(source.category))return alert('来源类型已变，请重新安装')
      const fresh=installedGear(source)
      const cost=fresh.slots??0
      const gear=externalGears.find(g=>g===item)
      if(!gear)return
      if(gear.active && usedExternalSlots-(gear.slots??gear.slotCost??1)+cost>getZoneCapacity('external'))return alert('请先停用装备或腾出激活槽位')
      if(!confirmChange(cost))return
      const externalGear=externalGears.map(g=>g===gear?{...g,...fresh,id:g.id,active:g.active,slotCost:cost}:g)
      onChangeCyberpunk({...cyberpunkData,externalGear})
    }
    setPinnedItem(null)
    setHoveredItem(null)
  }

  // 主武器、副武器、战术护甲
  const primaryWeapon = formData.equipment?.weaponSlots?.primary
  const secondaryWeapon = formData.equipment?.weaponSlots?.secondary
  const armorSlot = formData.equipment?.armorSlot

  const primaryWeaponName = primaryWeapon?.name || ''
  const secondaryWeaponName = secondaryWeapon?.name || ''
  const armorName = armorSlot?.name || ''

  // 卸载义体
  const handleRemoveAug = (zoneKey: CyberpunkBodyZoneKey, augIndex: number) => {
    const zoneGroup = cyberpunkData.zones?.[zoneKey]
    if (!zoneGroup) return
    const newAugs = zoneGroup.augmentations.filter((_, i) => i !== augIndex)
    onChangeCyberpunk({
      ...cyberpunkData,
      zones: {
        ...cyberpunkData.zones,
        [zoneKey]: { ...zoneGroup, augmentations: newAugs },
      },
    })
    if (pinnedItem) setPinnedItem(null)
  }

  // 卸载外置装备
  const handleRemoveGear = (gearIndex: number) => {
    const newGears = externalGears.filter((_, i) => i !== gearIndex)
    onChangeCyberpunk({
      ...cyberpunkData,
      externalGear: newGears,
    })
    if (pinnedItem) setPinnedItem(null)
  }

  // 卸载主武器/副武器/护甲
  const handleClearWeapon = (slot: 'primary' | 'secondary') => {
    setFormData((prev) => {
      if (!prev.equipment) return prev
      return {
        ...prev,
        equipment: {
          ...prev.equipment,
          weaponSlots: {
            ...prev.equipment.weaponSlots,
            [slot]: { name: '', trait: '', damage: '', feature: '', modifierContributions: [] },
          },
        },
      }
    })
    if (pinnedItem) setPinnedItem(null)
  }

  const handleClearArmor = () => {
    setFormData((prev) => {
      if (!prev.equipment) return prev
      return {
        ...prev,
        equipment: {
          ...prev.equipment,
          armorSlot: {
            name: '',
            baseArmorMax: null,
            baseThresholds: { minor: null, major: null },
            feature: '',
            modifierContributions: [],
          },
        },
      }
    })
    if (pinnedItem) setPinnedItem(null)
  }

  // 渲染身体部位 Icon 槽位组
  const renderZoneSlotGroup = (
    zoneKey: CyberpunkBodyZoneKey,
    zoneTitle: string,
    augs: CyberpunkAugmentation[],
    theme: 'cyberware' | 'weapon' | 'armor' | 'external' = 'cyberware'
  ) => {
    const capacity = getZoneCapacity(zoneKey)
    const totalSlotCost = augs.reduce((sum, a) => sum + (a.slotCost ?? a.slots ?? 1), 0)

    return (
      <div className="rounded-xl border border-[#6C00FF]/30 bg-[#12072B] p-3 shadow-md space-y-2.5 transition-all">
        {/* 区域标题与槽位上限微调 */}
        <div className="flex items-center justify-between border-b border-[#6C00FF]/20 pb-1.5">
          <div className="flex items-center gap-1.5">
            <Cpu className="w-3.5 h-3.5 text-[#00FFA3]" />
            <span className="font-bold text-xs text-white">{zoneTitle}</span>
          </div>

          {/* 容量指示器与微调按钮 */}
          <div className="flex items-center gap-1 text-[11px] font-mono">
            <span
              className={`font-bold px-1.5 py-0.5 rounded border ${
                totalSlotCost > capacity
                  ? 'bg-red-950 text-red-400 border-red-500'
                  : 'bg-[#00FFA3]/10 text-[#00FFA3] border-[#00FFA3]/30'
              }`}
            >
              {totalSlotCost}/{capacity} 槽
            </span>
            <div className="flex items-center gap-0.5 ml-1">
              <button
                type="button"
                onClick={() => handleAdjustZoneCapacity(zoneKey, -1)}
                className="w-4 h-4 rounded bg-[#0B0320] border border-slate-700 text-slate-400 hover:text-white flex items-center justify-center text-[10px]"
                title="微调减少槽位上限"
              >
                -
              </button>
              <button
                type="button"
                onClick={() => handleAdjustZoneCapacity(zoneKey, 1)}
                className="w-4 h-4 rounded bg-[#0B0320] border border-slate-700 text-slate-400 hover:text-[#00FFA3] flex items-center justify-center text-[10px]"
                title="微调增加槽位上限"
              >
                +
              </button>
            </div>
          </div>
        </div>

        {/* 正方形 Icon 插槽阵列 */}
        <div className="flex flex-wrap gap-2.5 items-center">
          {augs.map((aug, idx) => {
            const slotCost = aug.slotCost ?? aug.slots ?? 1
            const isPinned = pinnedItem?.id === aug.id

            const itemDetail: ActiveItemDetail = {
              id: aug.id || `${zoneKey}-${idx}`,
              name: aug.name,
              icon: aug.icon,
              image: aug.image,
              tier: aug.tier || currentTier,
              zoneName: zoneTitle,
              slotCost,
              typeLabel: aug.cyberType || '义体元件',
              rulesText: aug.effect || aug.rulesText || aug.description,
              stats: [
                ...(aug.thresholdBonus?.major ? [{ label: '重度阈值', value: `+${aug.thresholdBonus.major}` }] : []),
                ...(aug.thresholdBonus?.severe ? [{ label: '严重阈值', value: `+${aug.thresholdBonus.severe}` }] : []),
                ...(aug.costCredits ? [{ label: '费用', value: `${aug.costCredits} 信用点` }] : []),
              ],
              onReplace: () => onOpenSelectModal('augmentation', zoneKey, idx),
              onRemove: () => handleRemoveAug(zoneKey, idx),
            }

            return (
              <div
                key={aug.id || idx}
                className="relative group cursor-pointer"
                onMouseEnter={() => setHoveredItem(itemDetail)}
                onMouseLeave={() => setHoveredItem(null)}
                onClick={() => setPinnedItem(pinnedItem?.id === aug.id ? null : itemDetail)}
              >
                <CyberpunkSquareIcon
                  name={aug.name}
                  icon={aug.icon}
                  image={aug.image}
                  size="md"
                  theme={theme}
                  className={`${isPinned ? 'ring-2 ring-[#00FFA3] shadow-[0_0_12px_rgba(0,255,163,0.6)]' : ''}`}
                />
                {/* 槽位占用角标 */}
                {slotCost > 1 && (
                  <span className="absolute -top-1.5 -right-1.5 px-1 py-0.2 rounded-full bg-[#FF007F] text-white font-mono font-bold text-[9px] border border-black shadow">
                    {slotCost}槽
                  </span>
                )}
              </div>
            )
          })}

          {/* 空插槽添加按钮 */}
          {totalSlotCost < capacity && (
            <button
              type="button"
              onClick={() => onOpenSelectModal('augmentation', zoneKey)}
              className="cyberpunk-empty-slot theme-cyberware w-12 h-12 rounded-lg border-2 border-dashed border-[#6C00FF]/40 bg-[#0B0320]/60 hover:border-[#00FFA3] hover:bg-[#00FFA3]/10 text-[#00FFA3] flex flex-col items-center justify-center transition-all shadow-inner group"
              title={`安装新义体到${zoneTitle}`}
            >
              <Plus className="w-4 h-4 transition-transform group-hover:scale-110 text-current" />
              <span className="text-[8px] font-mono mt-0.5">安装</span>
            </button>
          )}
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-4 font-sans text-slate-100 relative pb-28 sm:pb-36">
      {links.map(link=>{
        const source=sources.get(link.item.sourceCardId!)
        if(!source||source.updatedAt<=link.item.sourceUpdatedAt!)return null
        return <button key={link.item.id} className="rounded border border-amber-400/50 px-3 py-2 text-sm text-amber-300" onClick={()=>syncSource(link,source)}>
          {link.item.name} · 来源卡已更新，查看并同步
        </button>
      })}
      {/* ======================= 三列平级紧凑网格布局 ======================= */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch">
        {/* ======================= 左侧列 (4/12)：上肢、下肢、主手、副手 ======================= */}
        <div className="xl:col-span-4 space-y-3.5 flex flex-col justify-between">
          {/* 1. 上肢插槽 */}
          {renderZoneSlotGroup('upper_limb', '上肢插槽', upperLimbAugs, 'cyberware')}

          {/* 2. 下肢插槽 */}
          {renderZoneSlotGroup('lower_limb', '下肢插槽', lowerLimbAugs, 'cyberware')}

          {/* 3. 主手武器 */}
          <div className="rounded-xl border border-[#F5F500]/30 bg-[#12072B] p-3 shadow-md">
            <div className="flex items-center justify-between border-b border-[#F5F500]/20 pb-1.5 mb-2">
              <div className="flex items-center gap-1.5">
                <Sword className="w-3.5 h-3.5 text-[#F5F500]" />
                <span className="font-bold text-xs text-white">主手武器</span>
              </div>
              <span className="text-[10px] text-slate-400 font-mono">
                {primaryWeapon?.damage || '未装配'}
              </span>
            </div>

            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 flex-1 min-w-0">
                {primaryWeaponName ? (
                  <div
                    className="cursor-pointer"
                    onClick={() =>
                      setPinnedItem(
                        pinnedItem?.id === 'weapon-primary'
                          ? null
                          : {
                              id: 'weapon-primary',
                              name: primaryWeaponName,
                              typeLabel: '外置装备 - 主武器',
                              zoneName: '主武器',
                              tier: currentTier,
                              trait: primaryWeapon?.trait || '',
                              damage: primaryWeapon?.damage || '',
                              rulesText: primaryWeapon?.feature || '',
                              onReplace: () => onOpenSelectModal('weapon', undefined, 0),
                              onRemove: () => handleClearWeapon('primary'),
                            }
                      )
                    }
                  >
                    <CyberpunkSquareIcon name={primaryWeaponName} size="md" theme="weapon" />
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => onOpenSelectModal('weapon', undefined, 0)}
                    className="cyberpunk-empty-slot theme-weapon w-12 h-12 rounded-lg border-2 border-dashed border-[#F5F500]/40 bg-[#0B0320] text-[#F5F500] hover:border-[#F5F500] hover:bg-[#F5F500]/10 flex flex-col items-center justify-center transition-all"
                  >
                    <Plus className="w-4 h-4 text-current" />
                  </button>
                )}

                <div className="flex-1 min-w-0">
                  <div className="font-bold text-xs text-white truncate">
                    {primaryWeaponName || '（未装配）'}
                  </div>
                  <div className="text-[10px] text-slate-400 font-mono">
                    {primaryWeapon?.trait || '——'}
                  </div>
                </div>
              </div>

              {primaryWeaponName && (
                <button
                  type="button"
                  onClick={() => onOpenSelectModal('weapon', undefined, 0)}
                  className="text-[10px] font-bold text-[#F5F500] bg-[#F5F500]/10 hover:bg-[#F5F500]/20 px-2 py-1 rounded border border-[#F5F500]/30 transition-colors shrink-0"
                >
                  更换 ⇄
                </button>
              )}
            </div>
          </div>

          {/* 4. 副手武器 */}
          <div className="rounded-xl border border-[#F5F500]/30 bg-[#12072B] p-3 shadow-md">
            <div className="flex items-center justify-between border-b border-[#F5F500]/20 pb-1.5 mb-2">
              <div className="flex items-center gap-1.5">
                <Sword className="w-3.5 h-3.5 text-[#F5F500]" />
                <span className="font-bold text-xs text-white">副手武器</span>
              </div>
              <span className="text-[10px] text-slate-400 font-mono">
                {secondaryWeapon?.damage || '未装配'}
              </span>
            </div>

            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 flex-1 min-w-0">
                {secondaryWeaponName ? (
                  <div
                    className="cursor-pointer"
                    onClick={() =>
                      setPinnedItem(
                        pinnedItem?.id === 'weapon-secondary'
                          ? null
                          : {
                              id: 'weapon-secondary',
                              name: secondaryWeaponName,
                              typeLabel: '外置装备 - 副武器',
                              zoneName: '副武器',
                              tier: currentTier,
                              trait: secondaryWeapon?.trait || '',
                              damage: secondaryWeapon?.damage || '',
                              burden: '副手',
                              rulesText: secondaryWeapon?.feature || '',
                              onReplace: () => onOpenSelectModal('weapon', undefined, 1),
                              onRemove: () => handleClearWeapon('secondary'),
                            }
                      )
                    }
                  >
                    <CyberpunkSquareIcon name={secondaryWeaponName} size="md" theme="weapon" />
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => onOpenSelectModal('weapon', undefined, 1)}
                    className="cyberpunk-empty-slot theme-weapon w-12 h-12 rounded-lg border-2 border-dashed border-[#F5F500]/40 bg-[#0B0320] text-[#F5F500] hover:border-[#F5F500] hover:bg-[#F5F500]/10 flex flex-col items-center justify-center transition-all"
                  >
                    <Plus className="w-4 h-4 text-current" />
                  </button>
                )}

                <div className="flex-1 min-w-0">
                  <div className="font-bold text-xs text-white truncate">
                    {secondaryWeaponName || '（未装配）'}
                  </div>
                  <div className="text-[10px] text-slate-400 font-mono">
                    {secondaryWeapon?.trait || '——'}
                  </div>
                </div>
              </div>

              {secondaryWeaponName && (
                <button
                  type="button"
                  onClick={() => onOpenSelectModal('weapon', undefined, 1)}
                  className="text-[10px] font-bold text-[#F5F500] bg-[#F5F500]/10 hover:bg-[#F5F500]/20 px-2 py-1 rounded border border-[#F5F500]/30 transition-colors shrink-0"
                >
                  更换 ⇄
                </button>
              )}
            </div>
          </div>
        </div>

        {/* ======================= 中间列 (4/12)：窄版修长人体框 + 4 条科技虚线指针 ======================= */}
        <div className="xl:col-span-4 flex flex-col items-center justify-center relative min-h-[500px]">
          {/* SVG 科技感虚线连接层 (在宽屏桌面端呈现 4 侧部位连接) */}
          <div className="absolute inset-0 pointer-events-none hidden xl:block z-10 overflow-visible">
            <svg className="w-full h-full" xmlns="http://www.w3.org/2000/svg">
              {/* 1. 上肢连接线 (人物左手臂 -> 左上方上肢插槽) */}
              <line
                x1="38%"
                y1="34%"
                x2="0%"
                y2="14%"
                stroke="#00FFA3"
                strokeWidth="1.5"
                strokeDasharray="4 4"
                strokeOpacity="0.75"
              />
              <circle cx="38%" cy="34%" r="3" fill="#00FFA3" />
              <circle cx="0%" cy="14%" r="3" fill="#00FFA3" />

              {/* 2. 下肢连接线 (人物腿部 -> 左下方下肢插槽) */}
              <line
                x1="42%"
                y1="68%"
                x2="0%"
                y2="42%"
                stroke="#00FFA3"
                strokeWidth="1.5"
                strokeDasharray="4 4"
                strokeOpacity="0.75"
              />
              <circle cx="42%" cy="68%" r="3" fill="#00FFA3" />
              <circle cx="0%" cy="42%" r="3" fill="#00FFA3" />

              {/* 3. 头部连接线 (人物头部 -> 右上方头部插槽) */}
              <line
                x1="52%"
                y1="18%"
                x2="100%"
                y2="14%"
                stroke="#00FFA3"
                strokeWidth="1.5"
                strokeDasharray="4 4"
                strokeOpacity="0.75"
              />
              <circle cx="52%" cy="18%" r="3" fill="#00FFA3" />
              <circle cx="100%" cy="14%" r="3" fill="#00FFA3" />

              {/* 4. 躯干连接线 (人物胸部核心 -> 右中侧躯干插槽) */}
              <line
                x1="52%"
                y1="36%"
                x2="100%"
                y2="42%"
                stroke="#00FFA3"
                strokeWidth="1.5"
                strokeDasharray="4 4"
                strokeOpacity="0.75"
              />
              <circle cx="52%" cy="36%" r="3" fill="#00FFA3" />
              <circle cx="100%" cy="42%" r="3" fill="#00FFA3" />
            </svg>
          </div>

          {/* 窄版竖向紧凑立绘容器 */}
          <div className="w-full max-w-[270px] h-full flex flex-col items-center justify-center relative z-20">
            <CyberpunkPortraitFrame
              portraitUrl={cyberpunkData.portrait || characterImage || formData?.characterImage}
              scale={cyberpunkData.portraitScale ?? 1}
              position={cyberpunkData.portraitPosition ?? { x: 0, y: 0 }}
              onChange={(patch) => {
                if (onPortraitChange) {
                  onPortraitChange(patch)
                } else {
                  onChangeCyberpunk({ ...cyberpunkData, ...patch })
                }
              }}
            />
          </div>
        </div>

        {/* ======================= 右侧列 (4/12)：头部、躯干、护甲、外置装备 ======================= */}
        <div className="xl:col-span-4 space-y-3.5 flex flex-col justify-between">
          {/* 1. 头部插槽 */}
          {renderZoneSlotGroup('head', '头部插槽', headAugs, 'cyberware')}

          {/* 2. 躯干插槽 */}
          {renderZoneSlotGroup('torso', '躯干插槽', torsoAugs, 'cyberware')}

          {/* 3. 战术护甲 */}
          <div className="rounded-xl border border-[#00FFA3]/30 bg-[#12072B] p-3 shadow-md">
            <div className="flex items-center justify-between border-b border-[#00FFA3]/20 pb-1.5 mb-2">
              <div className="flex items-center gap-1.5">
                <Shield className="w-3.5 h-3.5 text-[#00FFA3]" />
                <span className="font-bold text-xs text-white">战术护甲</span>
              </div>
              <span className="text-[10px] text-slate-400 font-mono">
                护甲值: {armorSlot?.baseArmorMax ?? 0}
              </span>
            </div>

            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 flex-1 min-w-0">
                {armorName ? (
                  <div
                    className="cursor-pointer"
                    onClick={() =>
                      setPinnedItem(
                        pinnedItem?.id === 'armor-0'
                          ? null
                          : {
                              id: 'armor-0',
                              name: armorName,
                              typeLabel: '外置装备 - 护甲',
                              zoneName: '护甲',
                              tier: currentTier,
                              armorScore: armorSlot?.baseArmorMax ?? 0,
                              majorThreshold: armorSlot?.baseThresholds?.minor ?? 0,
                              severeThreshold: armorSlot?.baseThresholds?.major ?? 0,
                              rulesText: armorSlot?.feature || '',
                              onReplace: () => onOpenSelectModal('armor'),
                              onRemove: () => handleClearArmor(),
                            }
                      )
                    }
                  >
                    <CyberpunkSquareIcon name={armorName} size="md" theme="armor" />
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => onOpenSelectModal('armor')}
                    className="cyberpunk-empty-slot theme-armor w-12 h-12 rounded-lg border-2 border-dashed border-[#00FFA3]/40 bg-[#0B0320] text-[#00FFA3] hover:border-[#00FFA3] hover:bg-[#00FFA3]/10 flex flex-col items-center justify-center transition-all"
                  >
                    <Plus className="w-4 h-4 text-current" />
                  </button>
                )}

                <div className="flex-1 min-w-0">
                  <div className="font-bold text-xs text-white truncate">
                    {armorName || '（未装配）'}
                  </div>
                  <div className="text-[10px] text-slate-400 font-mono">
                    轻{armorSlot?.baseThresholds?.minor ?? 0} / 重{armorSlot?.baseThresholds?.major ?? 0}
                  </div>
                </div>
              </div>

              {armorName && (
                <button
                  type="button"
                  onClick={() => onOpenSelectModal('armor')}
                  className="text-[10px] font-bold text-[#00FFA3] bg-[#00FFA3]/10 hover:bg-[#00FFA3]/20 px-2 py-1 rounded border border-[#00FFA3]/30 transition-colors shrink-0"
                >
                  更换 ⇄
                </button>
              )}
            </div>
          </div>

          {/* 4. 外置挂载模块 */}
          <div className="rounded-xl border border-[#FF007F]/30 bg-[#12072B] p-3 shadow-md">
            <div className="flex items-center justify-between border-b border-[#FF007F]/20 pb-1.5 mb-2">
              <div className="flex items-center gap-1.5">
                <Package className="w-3.5 h-3.5 text-[#FF007F]" />
                <span className="font-bold text-xs text-white">外置挂载模块</span>
              </div>
              <span className="text-[10px] text-slate-400 font-mono">
                {usedExternalSlots}/{getZoneCapacity('external')} 槽
              </span>
            </div>

            <div className="flex flex-wrap gap-2 items-center">
              {externalGears.map((gear, idx) => {
                const isPinned = pinnedItem?.id === gear.id
                const stats=effectiveGearStats(gear)
                const slotCost = gear.slots ?? gear.slotCost ?? 1
                const itemDetail: ActiveItemDetail = {
                  id: gear.id || `external-${idx}`,
                  name: gear.name,
                  icon: gear.icon,
                  image: gear.image,
                  tier: gear.tier || currentTier,
                  typeLabel: gear.cyberType || '外置装备',
                  zoneName: gear.zone || '通用挂载',
                  slotCost,
                  trait: stats.trait,
                  damage: stats.damage,
                  range: stats.range,
                  burden: stats.burden,
                  damageType: stats.damageType,
                  armorScore: stats.armorScore,
                  majorThreshold: stats.majorThreshold,
                  severeThreshold: stats.severeThreshold,
                  rulesText: gear.effect || gear.description,
                  description: gear.description,
                  onReplace: () => onOpenSelectModal('external', undefined, idx),
                  onRemove: () => handleRemoveGear(idx),
                }

                return (
                  <div
                    key={gear.id || idx}
                    className="relative cursor-pointer"
                    onMouseEnter={() => setHoveredItem(itemDetail)}
                    onMouseLeave={() => setHoveredItem(null)}
                    onClick={() => setPinnedItem(isPinned ? null : itemDetail)}
                  >
                    <CyberpunkSquareIcon
                      name={gear.name}
                      icon={gear.icon}
                      image={gear.image}
                      size="sm"
                      theme="external"
                      className={`${isPinned ? 'ring-2 ring-[#FF007F]' : ''}`}
                    />
                    {slotCost > 1 && (
                      <span className="absolute -top-1.5 -right-1.5 px-1 py-0.2 rounded-full bg-[#FF007F] text-white font-mono font-bold text-[8px] border border-black shadow">
                        {slotCost}槽
                      </span>
                    )}
                  </div>
                )
              })}

              {usedExternalSlots < getZoneCapacity('external') && (
                <button
                  type="button"
                  onClick={() => onOpenSelectModal('external')}
                  className="cyberpunk-empty-slot theme-external w-9 h-9 rounded-lg border-2 border-dashed border-[#FF007F]/40 bg-[#0B0320] text-[#FF007F] hover:border-[#FF007F] hover:bg-[#FF007F]/10 flex items-center justify-center transition-all"
                  title="添加外置挂载"
                >
                  <Plus className="w-3.5 h-3.5 text-current" />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* ======================= 全量卡片悬停 / 钉住浮窗 (直接调用工坊标准全量卡片呈现) ======================= */}
      {activeTooltip && (
        <div className="fixed bottom-8 right-6 z-50 animate-fade-in pointer-events-auto">
          <CyberpunkCardDisplay
            data={{
              id: activeTooltip.id,
              name: activeTooltip.name,
              icon: activeTooltip.icon,
              image: activeTooltip.image,
              tier: activeTooltip.tier || currentTier,
              cyberType: activeTooltip.typeLabel,
              zone: activeTooltip.zoneName,
              slots: activeTooltip.slotCost,
              trait: activeTooltip.trait,
              range: activeTooltip.range,
              damage: activeTooltip.damage,
              burden: activeTooltip.burden,
              damageType: activeTooltip.damageType,
              armorScore: activeTooltip.armorScore,
              majorThreshold: activeTooltip.majorThreshold,
              severeThreshold: activeTooltip.severeThreshold,
              effect: activeTooltip.rulesText,
              description: activeTooltip.description,
              isPinned: Boolean(pinnedItem),
              onClosePin: () => {
                setPinnedItem(null)
                setHoveredItem(null)
              },
              onReplace: activeTooltip.onReplace,
              onRemove: activeTooltip.onRemove,
            }}
          />
        </div>
      )}
    </div>
  )
}
