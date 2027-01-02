
import html2canvas from 'html2canvas';
import * as htmlToImage from 'html-to-image';
import { CardData, CardLayout, CardType, LibraryItem } from './types';
import { validLayout } from './layout';
import { vaultStorage } from '../../lib/vault/vault-storage';
import { VaultCard, VAULT_SCHEMA_VERSION } from '../../lib/vault/vault-types';

// Steganography: Append JSON data to the end of the image file
const SEPARATOR = "||TRPG_DATA||";

const isDarkMode = () => {
  if (typeof window === 'undefined') return true;
  return document.documentElement.classList.contains('dark');
};

/**
 * 通用后处理剪裁：应用 Cyberpunk 异形多边形切角或标准圆角
 */
const applyCardClipping = (
  rawCanvas: HTMLCanvasElement,
  originalElement: HTMLElement,
  scaleFactor: number
): HTMLCanvasElement => {
  const computedStyle = window.getComputedStyle(originalElement);
  const clipPathVal = originalElement.style.clipPath || computedStyle.clipPath || '';

  const hasCyberCut =
    clipPathVal.includes('polygon') ||
    originalElement.innerHTML.includes('calc(100% - 20px)') ||
    originalElement.getAttribute('data-card-type') === 'cyberware';

  const finalCanvas = document.createElement('canvas');
  finalCanvas.width = rawCanvas.width;
  finalCanvas.height = rawCanvas.height;
  const ctx = finalCanvas.getContext('2d');

  if (!ctx) return rawCanvas;

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  if (hasCyberCut) {
    // 赛博朋克经典切角：右上角 20px 切角，左下角 20px 切角
    const w = finalCanvas.width;
    const h = finalCanvas.height;
    const cut = 20 * scaleFactor;

    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(w - cut, 0);
    ctx.lineTo(w, cut);
    ctx.lineTo(w, h);
    ctx.lineTo(cut, h);
    ctx.lineTo(0, h - cut);
    ctx.closePath();
    ctx.clip();
  } else {
    // 标准圆角卡片裁切
    const borderRadius = parseFloat(computedStyle.borderRadius) || 0;
    if (borderRadius > 0) {
      const r = borderRadius * scaleFactor;
      const w = finalCanvas.width;
      const h = finalCanvas.height;
      ctx.beginPath();
      ctx.roundRect(0, 0, w, h, r);
      ctx.closePath();
      ctx.clip();
    }
  }

  // 将渲染好的卡片内容绘制到带裁切路径的画布中
  ctx.drawImage(rawCanvas, 0, 0);
  return finalCanvas;
};

/**
 * 引擎 1（首选）：基于浏览器原生渲染引擎 (html-to-image)
 * 100% 忠实还原浏览器真实排版，文字在胶囊内绝对垂直居中，不沉底、不偏位。
 */
const generateCanvasViaHtmlToImage = async (
  originalElement: HTMLElement,
  scaleFactor: number
): Promise<HTMLCanvasElement> => {
  const rawCanvas = await htmlToImage.toCanvas(originalElement, {
    pixelRatio: scaleFactor,
    backgroundColor: undefined, // 透明背景，保留切角透明通道
    cacheBust: true,
    skipFonts: false,
  });

  return applyCardClipping(rawCanvas, originalElement, scaleFactor);
};

/**
 * 引擎 2（保底降级）：基于 html2canvas 的离屏克隆渲染
 * 优点：对跨域图片容错极强，保证 100% 成功率。
 */
const generateCanvasViaHtml2Canvas = async (
  originalElement: HTMLElement,
  elementId: string,
  scaleFactor: number
): Promise<HTMLCanvasElement | null> => {
  const clone = originalElement.cloneNode(true) as HTMLElement;
  const rect = originalElement.getBoundingClientRect();
  const naturalWidth = Math.ceil(rect.width) || 380;

  clone.style.position = 'fixed';
  clone.style.top = '-10000px';
  clone.style.left = '-10000px';
  clone.style.zIndex = '-1000';
  clone.style.width = `${naturalWidth}px`;
  clone.style.height = 'auto';
  clone.style.transform = 'none';
  clone.style.margin = '0';
  clone.style.boxShadow = 'none';

  document.body.appendChild(clone);
  void clone.offsetHeight;

  const fullHeight = Math.max(clone.offsetHeight, Math.ceil(rect.height));

  try {
    const rawCanvas = await html2canvas(clone, {
      scale: scaleFactor,
      backgroundColor: null,
      useCORS: true,
      logging: false,
      allowTaint: true,
      width: naturalWidth,
      height: fullHeight,
      windowWidth: document.documentElement.offsetWidth,
      windowHeight: document.documentElement.offsetHeight,
      onclone: (clonedDoc) => {
        const clonedEl = clonedDoc.getElementById(elementId);
        if (clonedEl) {
          clonedEl.style.display = 'block';
          clonedEl.style.height = 'auto';
          clonedEl.style.overflow = 'visible';
        }
      }
    });

    return applyCardClipping(rawCanvas, originalElement, scaleFactor);
  } finally {
    if (document.body.contains(clone)) {
      document.body.removeChild(clone);
    }
  }
};

/**
 * 混合双引擎 Canvas 导出主函数：
 * 优先使用浏览器原生排版引擎 html-to-image 彻底解决胶囊文字掉出、对齐错位等顽疾；
 * 若因极端跨域外链报错，无缝平滑回退至 html2canvas 兜底，确保成熟功能 100% 可用。
 */
export const generateCanvas = async (elementId: string, scaleFactor = 3): Promise<HTMLCanvasElement | null> => {
  if (typeof document !== 'undefined' && document.fonts) {
    try {
      await document.fonts.ready;
    } catch (e) {
      console.warn("[Workshop] Fonts ready wait failed:", e);
    }
  }

  const originalElement = document.getElementById(elementId);
  if (!originalElement) {
    console.error(`[Workshop] Element with id ${elementId} not found`);
    return null;
  }

  if (originalElement.closest('.dh-face')) {
    const images = Array.from(originalElement.querySelectorAll('img'));
    await Promise.all(images.map(img => img.decode()));
    // Recheck font and image measurements before either export path.
    originalElement.dispatchEvent(new Event('workshop:measure'));
  }
  if (originalElement.dataset.layoutError) throw new RangeError(originalElement.dataset.layoutError);

  // 1. 优先尝试原生引擎 html-to-image
  try {
    const canvas = await generateCanvasViaHtmlToImage(originalElement, scaleFactor);
    if (canvas && canvas.width > 0 && canvas.height > 0) {
      return canvas;
    }
  } catch (primaryErr) {
    console.warn("[Workshop] html-to-image export warning, smoothly falling back to html2canvas:", primaryErr);
  }

  // 2. 降级回退引擎 html2canvas
  try {
    // Keep the V4 frame in its CSS context (size, crop and typography variables).
    if (originalElement.closest('.dh-face')) {
      const canvas = await html2canvas(originalElement, {
        scale: scaleFactor, backgroundColor: null, useCORS: true, logging: false,
      });
      return applyCardClipping(canvas, originalElement, scaleFactor);
    }
    return await generateCanvasViaHtml2Canvas(originalElement, elementId, scaleFactor);
  } catch (fallbackErr) {
    console.error("[Workshop] html2canvas fallback failed as well:", fallbackErr);
    return null;
  }
};

export function downloadFile(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export type ImageFormat = 'png'|'pure'|'webp'

async function encodeFace(canvas: HTMLCanvasElement, data: CardData, format:ImageFormat) {
  const image = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, format==='webp'?'image/webp':'image/png',.94));
  if (!image) throw new Error('图片数据生成失败');
  if(format==='webp' && image.type!=='image/webp')throw new Error('浏览器不支持 WebP')
  if(format!=='png')return image
  return new Blob([image, SEPARATOR, JSON.stringify(data)], { type: 'image/png' });
}

// Keep long electronic cards at full resolution. Every slice remains independently editable.
export async function cardPngs(elementId:string,data:CardData,format:ImageFormat='png') {
  const el=document.getElementById(elementId)
  if (!el) throw new Error('找不到卡牌预览')
  await document.fonts.ready
  if (el.offsetHeight <= 4800) {
    const canvas=await generateCanvas(elementId)
    if (!canvas) throw new Error('图片生成初始化失败')
    return [await encodeFace(canvas,data,format)]
  }
  await Promise.all(Array.from(el.querySelectorAll('img'),img=>img.decode()))
  el.dispatchEvent(new Event('workshop:measure'))
  if (el.dataset.layoutError) throw new Error(el.dataset.layoutError)
  const height=el.offsetHeight
  const pages:Blob[]=[]
  for(let y=0;y<height;y+=3200){
    const canvas=await html2canvas(el,{scale:3,useCORS:true,logging:false,backgroundColor:null,
      y,width:el.offsetWidth,height:Math.min(3200,height-y)})
    pages.push(await encodeFace(canvas,data,format))
  }
  return pages
}

export function pngName(name:string,index:number,total:number,format:ImageFormat='png') {
  return name+(total>1?'-'+String(index+1).padStart(3,'0'):'')+(format==='webp'?'.webp':'.png')
}

export const editablePngWarning = '可编辑 PNG 会嵌入完整卡牌数据，包括未显示的插画、图标和卡背。收件人可以提取这些素材。公开分享建议使用纯图片 PNG 或 WebP。'

export const saveCardAsImage = async (elementId: string, data: CardData, filename: string, format:ImageFormat='png') => {
  if(format==='png' && !confirm(editablePngWarning+'\n继续下载可编辑 PNG？'))return
  const back = document.getElementById(elementId)?.dataset.face === 'back';
  try {
    const name=(filename||'card').replace(/[\\/:*?"<>|\s]+/g,'_')+(back?'_背面':'')
    const parts=await cardPngs(elementId,data,format)
    const root=document.getElementById(elementId)
    const both=root?.closest('[data-continued]')
    if(parts.length===1 && !both) downloadFile(parts[0],pngName(name,0,1,format))
    else {
      const zip=new (await import('jszip')).default()
      parts.forEach((blob,i)=>zip.file(pngName(name,i,parts.length,format),blob))
      const base=(filename||'card').replace(/[\\/:*?"<>|\s]+/g,'_')
      if(both && root){
        root.dispatchEvent(new Event('workshop:flip'))
        try {
          const other=await cardPngs(elementId,data,format)
          other.forEach((blob,i)=>zip.file(pngName(base+(back?'':'_背面'),i,other.length,format),blob))
        } finally { root.dispatchEvent(new Event('workshop:flip')) }
      }
      downloadFile(await zip.generateAsync({type:'blob'}),base+'.zip')
    }
  } catch (error) {
    alert(error instanceof Error ? error.message : '图片生成失败，请检查图片权限。');
  }
};

export const copyImageToClipboard = async (elementId: string) => {
  try {
    const canvas = await generateCanvas(elementId);
    if (!canvas) {
       alert("复制失败：无法生成画布。");
       return;
    }
    
    canvas.toBlob(async (blob) => {
      if (!blob) return;
      try {
        const data = [new ClipboardItem({ [blob.type]: blob })];
        await navigator.clipboard.write(data);
        alert("图片已复制到剪贴板！");
      } catch (e) {
        console.error(e);
        alert("复制失败，可能是浏览器安全限制 (需HTTPS环境) 或不支持Clipboard API。");
      }
    });
  } catch (error) {
    if (error instanceof RangeError) return alert(error.message);
    console.error("Error copying image:", error);
    alert("复制过程中发生错误。");
  }
};

export const loadDataFromImage = async (file: File): Promise<CardData | null> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const buffer = e.target?.result as ArrayBuffer;
        // Skip PNG chunks before decoding the UTF-8 trailer. Embedded artwork
        // metadata and literal separators inside the JSON are not boundaries.
        const view = new DataView(buffer);
        let offset = 0;
        if (buffer.byteLength >= 8 && view.getUint32(0) === 0x89504e47) {
          for (let pos = 8; pos + 12 <= buffer.byteLength;) {
            const next = pos + 12 + view.getUint32(pos);
            if (next > buffer.byteLength) break;
            if (view.getUint32(pos + 4) === 0x49454e44) { offset = next; break; }
            pos = next;
          }
        }
        const text = new TextDecoder().decode(new Uint8Array(buffer, offset));
        const start = text.indexOf(SEPARATOR);
        if (start < 0) throw new Error("No hidden data found");
        resolve(JSON.parse(text.slice(start + SEPARATOR.length).replace(/\0+$/, '')));
      } catch (error) {
        console.error("Error reading image data:", error);
        reject("无法从图片中读取数据，请确保这是由本工具生成的图片。");
      }
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(file);
  });
};

// Local Storage Library
import { writeLibrary } from './library'

const presetKey = (type: CardType) => 'trpg_card_layout_v4:' + type
export function presets(type: CardType, change?: { name: string; layout?: CardLayout }) {
  const key = presetKey(type)
  const values: unknown = JSON.parse(localStorage.getItem(key) ?? '[]')
  if (!Array.isArray(values) || !values.every(v => Array.isArray(v) && typeof v[0] === 'string' && validLayout(v[1])))
    throw new Error('预设无法读取，已保留原数据。')
  const result = new Map<string, CardLayout>(values)
  if (change) {
    if (change.layout) result.set(change.name, change.layout)
    else result.delete(change.name)
    localStorage.setItem(key, JSON.stringify(Array.from(result)))
  }
  return result
}

export function syncWorkshopCard(card: CardData) {
  const vaultCard: VaultCard = {
    id: card.id,
    schemaVersion: VAULT_SCHEMA_VERSION,
    name: card.name || '未命名卡牌',
    category: card.type as any,
    sourceApp: 'workshop',
    description: card.description || '',
    data: card,
    updatedAt: Date.now(),
    createdAt: Date.now(),
  };
  return vaultStorage.saveCard(vaultCard).then(
    () => true,
    error => {
      console.error('[Workshop] Vault sync failed', error);
      return false;
    }
  );
}

export async function saveToLibrary(card: CardData, expected?: number|null) {
  try {
    const library = await writeLibrary(card.id,card,expected)
    return { library, card:library.find(item=>item.id===card.id)!.data, synced: syncWorkshopCard(card) }
  } catch (e) {
    console.error('[Workshop] Local save failed',e)
    return undefined
  }
}

export async function deleteFromLibrary(id:string, expected:number|null) {
  const remaining = await writeLibrary(id,undefined,expected)
  return { remaining, synced: vaultStorage.deleteCard(id) }
}
