import type { CyberpunkAugmentation, CyberpunkExternalGear } from '../../types/cyberpunk'
/**
 * DH-IN-ONE CrossFlavorEquipper (跨画风装备与义体编译器)
 */

import { VaultCard, VaultWeaponData, VaultArmorData, VaultCyberwareData, VaultLootData } from './vault-types';

export interface CompiledCyberwareItem {
  id: string;
  name: string;
  tier: string;
  zone: string;
  slots: number;
  effect: string;
  tag?: string;
  compCost?: string;
  surgCost?: string;
  isOriginalLoot?: boolean;
  sourceCardId: string;
}

export interface CompiledWeaponItem {
  id: string;
  name: string;
  tier: string;
  trait: string;
  damageType: string;
  range: string;
  burden: string;
  damage: string;
  featureName?: string;
  description?: string;
  sourceCardId: string;
  modifierContributions: Array<{
    id: string;
    definition: { target: string; kind: 'modifier' };
    editable: { label: string; value: number };
  }>;
}

export interface CompiledArmorItem {
  id: string;
  name: string;
  tier: string;
  baseThresholds: {
    minor: number;
    major: number;
  };
  baseArmorMax: number;
  featureName: string;
  description: string;
  sourceCardId: string;
  modifierContributions: Array<{
    id: string;
    definition: { target: string; kind: 'modifier' };
    editable: { label: string; value: number };
  }>;
}

export function extractModifierContributions(card: VaultCard): Array<{
  id: string;
  definition: { target: string; kind: 'modifier' };
  editable: { label: string; value: number };
}> {
  const contributions: Array<{
    id: string;
    definition: { target: string; kind: 'modifier' };
    editable: { label: string; value: number };
  }> = [];

  const lootData = card.data as VaultLootData;
  if (lootData && lootData.statBonus) {
    contributions.push({
      id: `${card.id}_${lootData.statBonus.target}`,
      definition: { target: lootData.statBonus.target, kind: 'modifier' },
      editable: { label: card.name, value: lootData.statBonus.value }
    });
    return contributions;
  }

  const anyData = (card.data || {}) as Record<string, any>;
  const textToScan = `${card.description || ''} ${anyData.effect || ''} ${anyData.feature || ''}`;
  
  const rules = [
    { regex: /敏捷\s*\+(\d+)/i, target: 'agility' },
    { regex: /力量\s*\+(\d+)/i, target: 'strength' },
    { regex: /灵巧\s*\+(\d+)/i, target: 'finesse' },
    { regex: /本能\s*\+(\d+)/i, target: 'instinct' },
    { regex: /风度\s*\+(\d+)/i, target: 'presence' },
    { regex: /知识\s*\+(\d+)/i, target: 'knowledge' },
    { regex: /闪避[值]?\s*\+(\d+)/i, target: 'evasion' },
    { regex: /闪避[值]?\s*-(\d+)/i, target: 'evasion', negative: true },
    { regex: /护甲[值]?\s*\+(\d+)/i, target: 'armorMax' },
  ];

  for (const rule of rules) {
    const match = textToScan.match(rule.regex);
    if (match) {
      const num = parseInt(match[1], 10);
      const val = rule.negative ? -num : num;
      contributions.push({
        id: `${card.id}_${rule.target}`,
        definition: { target: rule.target, kind: 'modifier' },
        editable: { label: card.name, value: val }
      });
    }
  }

  return contributions;
}

export function compileLootToCyberware(
  card: VaultCard,
  targetZone: string = 'arms',
  customSlots: number = 1,
  customAlias?: string
): CompiledCyberwareItem {
  const isCyber = card.category === 'cyberware';
  const cyberData = isCyber ? (card.data as VaultCyberwareData) : null;
  const anyData = (card.data || {}) as Record<string, any>;
  const effectText = isCyber
    ? cyberData?.effect || card.description || ''
    : anyData.effect || anyData.feature || card.description || '';

  return {
    id: `cyber_inst_${card.id}_${Date.now()}`,
    name: customAlias && customAlias.trim() !== '' ? customAlias.trim() : card.name,
    tier: cyberData?.tier || 'T1',
    zone: isCyber && cyberData?.zone ? cyberData.zone : targetZone,
    slots: gearSlotCount(cyberData?.slots, customSlots),
    effect: effectText,
    tag: cyberData?.tag || undefined,
    compCost: cyberData?.compCost,
    surgCost: cyberData?.surgCost,
    isOriginalLoot: false,
    sourceCardId: card.id
  };
}

export function compileVaultToWeapon(card: VaultCard): CompiledWeaponItem {
  const anyData = (card.data || {}) as Record<string, any>;
  const textToScan = `${card.description || ''} ${anyData.effect || ''} ${anyData.feature || ''}`;

  const traitMap: Record<string, string> = {
    '敏捷': 'agility',
    '力量': 'strength',
    '灵巧': 'finesse',
    '本能': 'instinct',
    '风度': 'presence',
    '知识': 'knowledge'
  };

  // Explicit stats take precedence over dice or conditions mentioned in rule text.
  const trait = anyData.trait || textToScan.match(/敏捷|力量|灵巧|本能|风度|知识/)?.[0]
  const damage = anyData.damage || textToScan.match(/d\d+(?:\s*[+-]\s*\d+)?/i)?.[0].replace(/\s+/g,'')
  const range = anyData.range || textToScan.match(/近战|邻近|近距离|远距离|极远/)?.[0]
  const burden = anyData.burden || textToScan
  const resolvedBurden = /双手|twoHanded|双持/.test(burden) ? 'twoHanded'
    : /副手|offHand/.test(burden) ? 'offHand' : 'oneHanded'

  let damageType = anyData.damageType;
  if (!damageType && (textToScan.includes('魔法') || textToScan.includes('法术') || textToScan.includes('能量'))) {
    damageType = 'magic';
  }

  const resolvedTrait = traitMap[trait] || trait || 'agility';


  return {
    id: card.id,
    name: card.name,
    tier: anyData.tier || 'T1',
    trait: resolvedTrait,
    damageType: damageType === '魔法' || damageType === 'magical' || damageType === 'magic' ? 'magical' : 'physical',
    range: range || 'melee',
    burden: resolvedBurden,
    damage: damage || 'd8',
    featureName: card.name,
    description: anyData.feature || anyData.effect || card.description || '',
    sourceCardId: card.id,
    modifierContributions: extractModifierContributions(card)
  };
}

function numericStat(value:unknown){
  if(value==null || !String(value).trim())return undefined
  const number=Number(value)
  return Number.isFinite(number)?number:undefined
}

function thresholdPair(value:unknown){
  const match=String(value??'').match(/[+＋]?\s*(\d+)\s*[/／]\s*[+＋]?\s*(\d+)/)
  return match ? [Number(match[1]),Number(match[2])] : undefined
}

export function compileVaultToArmor(card: VaultCard): CompiledArmorItem {
  const isCyber = card.category === 'cyberware' || card.category === 'external_gear';
  const anyData = (card.data || {}) as Record<string, any>;
  const textToScan = `${card.description || ''} ${anyData.effect || ''} ${anyData.feature || ''}`;

  const fromText=isCyber ? thresholdPair(textToScan.match(/[+＋]?\s*\d+\s*[/／]\s*[+＋]?\s*\d+\s*(?:全)?(?:伤害)?阈值/)?.[0]) : undefined
  const pair=thresholdPair(anyData.thresholdBonus)
  const score=numericStat(anyData.score)??numericStat(anyData.armorScore)??
    (isCyber?numericStat(textToScan.match(/护甲[值]?\s*[+＋:：]?\s*(\d+)/)?.[1]):undefined)
  const legacy=numericStat(anyData.minorThreshold)
  const major=numericStat(anyData.majorThreshold)
  const severe=numericStat(anyData.severeThreshold)
  const minor=pair?.[0]??(severe==null?legacy??major:major??legacy)??fromText?.[0]
  const upper=pair?.[1]??severe??(legacy!=null?major:undefined)??fromText?.[1]

  return {
    id: card.id,
    name: card.name,
    tier: (anyData.tier as any) || 'T1',
    baseThresholds: {
      minor: minor ?? 6,
      major: upper ?? 13
    },
    baseArmorMax: score ?? 3,
    featureName: card.name,
    description: anyData.feature || anyData.effect || card.description || '',
    sourceCardId: card.id,
    modifierContributions: extractModifierContributions(card)
  };
}

function workshopIcon(card:VaultCard){
  const data=card.data as {icon?:string;workshopLayout?:{showIcon?:boolean}}
  return data?.workshopLayout?.showIcon===false?undefined:data?.icon
}

export function installedAugmentation(card:VaultCard,zone:string):CyberpunkAugmentation{
  const item=compileLootToCyberware(card,zone,1)
  const data=card.data as {cyberType?:string;restriction?:string}
  return {...item,zone,sourceUpdatedAt:card.updatedAt,icon:workshopIcon(card),
    cyberType:card.category==='cyberware'?data.cyberType||'植入体':'战利品',
    restriction:data.restriction||''}
}

export function installedGear(card:VaultCard):CyberpunkExternalGear{
  return {...compileVaultToExternalGear(card),sourceUpdatedAt:card.updatedAt,icon:workshopIcon(card)}
}

export function effectiveGearStats(gear:CyberpunkExternalGear){
  const active=gear.active?gear.activeTransposition:undefined
  const w=active?.weaponStats, a=active?.armorStats
  const weapon=gear.weaponStats, armor=gear.armorStats
  return {
    trait:w?.trait||weapon?.trait, range:w?.range||weapon?.range, damage:w?.damage||weapon?.damage,
    burden:w?.burden||weapon?.burden, damageType:w?.damageType||weapon?.damageType,
    armorScore:a?.armorScore??armor?.armorScore,
    majorThreshold:a?.majorThreshold??armor?.majorThreshold,
    severeThreshold:a?.severeThreshold??armor?.severeThreshold,
    thresholdBonusText:a?.thresholdBonusText || (a?.majorThreshold==null && a?.severeThreshold==null?armor?.thresholdBonusText:undefined)
  }
}

export function gearSlotCount(value:unknown, fallback=0){
  const text = String(value ?? '').trim()
  if (text === '免槽') return 0
  const count = Number(text.match(/-?\d+/)?.[0])
  return Number.isSafeInteger(count) ? Math.max(0, count) : fallback
}

export function gearChanges(data:{hasTransposition?:boolean;gearType?:string;transTrait?:string;transDamage?:string;transRange?:string;transArmorScore?:number|string;transThresholdBonus?:string}){
  const armorScore=String(data.transArmorScore??'').trim()
  const weapon=data.gearType!=='护甲' && !!(data.transTrait||data.transDamage||data.transRange)
  const armor=!['主武器','副武器'].includes(data.gearType??'') && !!(armorScore||data.transThresholdBonus)
  return {weapon,armor,armorScore,enabled:data.hasTransposition??(weapon||armor)}
}

export function compileVaultToExternalGear(
  card: VaultCard,
  customAlias?: string
): {
  id: string;
  name: string;
  tier?: string;
  cyberType?: string;
  zone?: string;
  slots: number;
  active: boolean;
  restriction?: string;
  feature?: string;
  activeFeature?: string;
  effect?: string;
  description?: string;
  tag?: string;
  compCost?: string;
  surgCost?: string;
  cost?: string;
  weaponStats?: {
    trait?: string;
    damage?: string;
    range?: string;
    burden?: string;
    damageType?: string;
  };
  armorStats?: {
    armorScore?: number;
    majorThreshold?: number;
    severeThreshold?: number;
    thresholdBonusText?: string;
  };
  activeTransposition?: {
    weaponStats?: {
      trait?: string;
      damage?: string;
      range?: string;
      burden?: string;
      damageType?: string;
    };
    armorStats?: {
      armorScore?: number;
      majorThreshold?: number;
      severeThreshold?: number;
      thresholdBonusText?: string;
    };
  };
  sourceCardId: string;
} {
  const anyData = (card.data || {}) as Record<string, any>;
  const textToScan = `${card.description || ''} ${anyData.effect || ''} ${anyData.feature || ''} ${anyData.activeFeature || ''}`;

  // 1. 检查是否为武器
  const isWeapon = card.category === 'weapon' ||
    anyData.gearType === '主武器' ||
    anyData.gearType === '副武器' ||
    anyData.damage ||
    anyData.zone === '主武器' ||
    anyData.zone === '副武器' ||
    (textToScan.match(/(敏捷|力量|灵巧|本能|风度|知识)/i) && textToScan.match(/d\d+/i));

  // 2. 检查是否为护甲
  const isArmor = card.category === 'armor' ||
    anyData.gearType === '护甲' ||
    anyData.score ||
    anyData.armorScore ||
    anyData.thresholdBonus ||
    anyData.zone === '护甲' ||
    anyData.zone === '战术护甲' ||
    textToScan.match(/护甲[值]?\s*[+＋:：]?\s*(\d+)/i);

  let weaponStats: any = undefined;
  if (isWeapon) {
    const compiledW = compileVaultToWeapon(card);
    weaponStats = {
      trait: anyData.trait || (textToScan.match(/(敏捷|力量|灵巧|本能|风度|知识)/)?.[1]) || '敏捷',
      damage: compiledW.damage,
      range: anyData.range || (textToScan.match(/(近战|邻近|近距离|远距离|极远)/)?.[1]) || '近战',
      burden: compiledW.burden === 'twoHanded' ? '双手' : compiledW.burden === 'offHand' ? '副手' : '单手',
      damageType: compiledW.damageType === 'magical' ? '魔法' : '物理'
    };
  }

  let armorStats: any = undefined;
  if (isArmor) {
    const compiledA = compileVaultToArmor(card);
    armorStats = {
      armorScore: compiledA.baseArmorMax,
      majorThreshold: compiledA.baseThresholds.minor,
      severeThreshold: compiledA.baseThresholds.major,
      thresholdBonusText: anyData.thresholdBonus || `+${compiledA.baseThresholds.minor}/+${compiledA.baseThresholds.major}`
    };
  }

  // 解析槽位：不填、-、——、0 均解析为 0 (免激活槽位)
  const slotCount=gearSlotCount(anyData.activeSlots ?? anyData.slots ?? anyData.slotCost)

  // 判定规范分类
  let resolvedZone = anyData.gearType || anyData.zone;
  if (!resolvedZone) {
    if (isWeapon) resolvedZone = (anyData.burden === '双手' || textToScan.includes('双手')) ? '主武器' : (anyData.zone === '副武器' ? '副武器' : '主武器');
    else if (isArmor) resolvedZone = '护甲';
    else resolvedZone = '通用挂载';
  } else if (resolvedZone === '战术护甲') {
    resolvedZone = '护甲';
  } else if (resolvedZone === '外置设备' || resolvedZone === '外置挂载' || resolvedZone === '其他外置') {
    resolvedZone = '通用挂载';
  }

  // 解析激活转置模板
  let activeTransposition: any = undefined;
  const changes=gearChanges(anyData)
  if (changes.enabled) {
    if (isWeapon && changes.weapon) {
      activeTransposition = {
        weaponStats: {
          trait: anyData.transTrait || weaponStats?.trait || '敏捷',
          damage: anyData.transDamage || weaponStats?.damage || 'd10+3',
          range: anyData.transRange || weaponStats?.range || '近战',
          burden: weaponStats?.burden || '单手',
          damageType: weaponStats?.damageType || '物理'
        }
      };
    } else if (isArmor && changes.armor) {
      const pair=thresholdPair(anyData.transThresholdBonus)
      activeTransposition = {
        armorStats: {
          armorScore: numericStat(changes.armorScore) ?? armorStats?.armorScore,
          majorThreshold: pair?.[0] ?? armorStats?.majorThreshold,
          severeThreshold: pair?.[1] ?? armorStats?.severeThreshold,
          thresholdBonusText: anyData.transThresholdBonus || armorStats?.thresholdBonusText
        }
      };
    }
  }

  // 普通特性与激活特性区分
  const normalFeature = anyData.feature || '';
  const activeFeature = anyData.activeFeature || anyData.effect || '';

  return {
    id: `ext_gear_${card.id}_${Date.now()}`,
    name: customAlias && customAlias.trim() !== '' ? customAlias.trim() : card.name,
    tier: anyData.tier || 'T1',
    cyberType: anyData.cyberType || '外置装备',
    zone: resolvedZone,
    slots: slotCount,
    active: slotCount === 0, // 免槽位装备默认常驻激活，需消耗槽位者初始未激活放入背包
    restriction: anyData.restriction || '',
    feature: normalFeature,
    activeFeature: activeFeature,
    effect: activeFeature || normalFeature || card.description || '',
    description: card.description || anyData.description || '',
    tag: anyData.tag || undefined,
    compCost: anyData.compCost,
    surgCost: anyData.surgCost,
    cost: anyData.cost,
    weaponStats,
    armorStats,
    activeTransposition,
    sourceCardId: card.id
  };
}

