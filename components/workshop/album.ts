import { CardData } from './types'
import { finishes } from './layout'
import { TOOL_CONFIG } from './constants'

function escapeHtml(value:string){
  return value.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
}

export async function albumEntry(card:CardData,front:Blob[],back:Blob[],root:HTMLElement){
  const layout=card.workshopLayout
  const surface=layout?.surface??'paper'
  const selector={title:'h2,[data-card-title]',art:'[data-region="插画"]',badge:'[data-badge]',edge:'',paper:''}[surface]
  const target=selector?root.querySelector(selector):root
  const motion=layout?.dynamic && layout.finish && Object.hasOwn(finishes,layout.finish) && layout.finish!=='plain' && !layout.finishOff && layout.strength!==0 && target
  const bounds=root.getBoundingClientRect(), rect=target?.getBoundingClientRect()
  const light=motion && rect?'<i class="'+surface+'" style="left:'+100*(rect.left-bounds.left)/bounds.width+'%;top:'+100*(rect.top-bounds.top)/bounds.height+'%;width:'+100*rect.width/bounds.width+'%;height:'+100*rect.height/bounds.height+'%;--power:'+((layout.strength??40)/100)+'"></i>':''
  const name=escapeHtml(card.name||'未命名'),type=escapeHtml(TOOL_CONFIG[card.type].label)
  async function face(images:Blob[],effect=''){
    const urls=await Promise.all(images.map(blob=>new Promise<string>((resolve,reject)=>{
      const reader=new FileReader()
      reader.onload=()=>resolve(String(reader.result))
      reader.onerror=()=>reject(reader.error)
      reader.readAsDataURL(blob)
    })))
    return '<div>'+urls.map(url=>'<img alt="'+name+'" src="'+url+'">').join('')+effect+'</div>'
  }
  return '<article data-type="'+type+'"><h2>'+name+'</h2><section>'+await face(front,light)+(back.length?await face(back):'')+'</section></article>'
}

// The same self-contained reader runs in a sandboxed preview and in the downloaded file.
// User text is escaped only into markup. No storage, network, or script interpolation.
export function albumHtml(name:string,entries:string[],favorites?:boolean[]){
  const title=escapeHtml(name)
  return `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'">
<title>${title}</title><style>
*{box-sizing:border-box}body{background:#121923;color:#f6e6c2;text-align:center;font:15px system-ui;margin:0}
header{position:sticky;top:0;z-index:5;background:#1a2432;display:flex;flex-wrap:wrap;justify-content:center;gap:6px;padding:10px}
input,button,select{font:inherit;max-width:100%;border:1px solid #647689;background:#202e3e;color:inherit;border-radius:6px;padding:7px}
button{cursor:pointer}button:disabled{opacity:.4}button[aria-pressed=true]{background:#925627}
h1,h2{overflow-wrap:anywhere}h1{font: bold 2em serif;margin:12px}h2{font-size:16px}
aside{margin:5vh auto;border:4px double #bc9962;max-width:min(92vw,540px);padding:5vh 12px;background:radial-gradient(ellipse,#303648,#161c26)}
nav{display:flex;gap:8px;flex-wrap:wrap;justify-content:center;margin:22px 0}
section{width:min(92vw,460px);margin:0 auto 32px;cursor:pointer;position:relative;touch-action:pan-y pinch-zoom;box-shadow:0 15px 40px #0008}
.zoom section{touch-action:auto;width:min(1200px,155vw)}section div{position:relative}img{display:block;width:100%}
i{position:absolute;pointer-events:none;opacity:0;background:radial-gradient(circle at var(--x) var(--y),#fff9,#84efff66 12%,transparent 42%)}
i.edge{mask:linear-gradient(white,white) content-box,linear-gradient(white,white);mask-composite:exclude;padding:7px}
section:hover i.active{opacity:var(--power)}section:hover i.paper.active{opacity:calc(var(--power)*.35)}article[hidden],[hidden]{display:none}
</style><header hidden><button id="home">目录</button><input id="q" type="search" placeholder="搜索卡名或分类" size="14"><select id="types"><option value="">全部分类</option></select>
<button id="only">仅收藏</button><button id="prev">上一张</button><button id="next">下一张</button><button id="turn">翻面</button><button id="star">收藏</button><button id="zoom">放大</button><button id="full">全屏</button><label><input type="checkbox" id="still">减少动态</label></header>
<aside><small>✧　电子卡册　·　${entries.length} 张　✧</small><h1>${title}</h1><nav></nav><button id="open">开始阅读</button><p>点击或横滑翻面 · 方向键翻页 · ${favorites?'收藏保存在此浏览器，下载不包含收藏':'收藏仅本次有效'}</p></aside>
<p id="status"></p>${entries.join('')}
<script>
const $=id=>document.getElementById(id),cards=[...document.querySelectorAll('article')],cover=document.querySelector('aside'),bar=document.querySelector('header')
${favorites?`const saved=${JSON.stringify(favorites)}
cards.forEach((c,i)=>{if(saved[i])c.dataset.star='1'})`:''}
let index=0,list=cards,fav=false,current
const media=matchMedia('(prefers-reduced-motion: reduce)')
$('still').checked=media.matches||navigator.hardwareConcurrency<=2
function resetMotion(){
  const s=current?.querySelector('section')
  if(s){s.style.transform='';s.querySelector('i')?.classList.remove('active')}
}
$('still').addEventListener('change',resetMotion)
media.addEventListener('change',resetMotion)
function show(n=0){
  resetMotion()
  cover.hidden=true;bar.hidden=false
  index=list.length?(n+list.length)%list.length:0
  current=list[index]
  cards.forEach(c=>c.hidden=c!==current)
  $('status').textContent=current?(index+1)+' / '+list.length+'　'+current.dataset.type:'没有匹配卡牌'
  for(const id of ['star','zoom','prev','next'])$(id).disabled=!current
  $('turn').disabled=!current||current.querySelectorAll('section div').length<2
  $('star').setAttribute('aria-pressed',String(!!current?.dataset.star))
  $('star').textContent=current?.dataset.star?'取消收藏':'收藏'
  current?.querySelectorAll('section div').forEach((d,i)=>d.hidden=i>0)
  scrollTo(0,0)
}
function filter(){
  const q=$('q').value.trim().toLowerCase()
  list=cards.filter(c=>(!fav||c.dataset.star)&&(!$('types').value||c.dataset.type===$('types').value)&&(c.dataset.type+c.querySelector('h2').textContent).toLowerCase().includes(q))
  show()
}
for(const t of new Set(cards.map(c=>c.dataset.type))){
  $('types').add(new Option(t,t))
  const btn=document.createElement('button');btn.textContent=t+' · '+cards.filter(c=>c.dataset.type===t).length
  btn.onclick=()=>{$('types').value=t;filter()};document.querySelector('nav').append(btn)
}
$('types').onchange=$('q').oninput=filter
$('open').onclick=filter
$('home').onclick=()=>{resetMotion();document.body.classList.remove('zoom');$('zoom').textContent='放大';cards.forEach(c=>c.hidden=true);cover.hidden=false;$('status').textContent='';bar.hidden=true;$('types').value=$('q').value='';fav=false;$('only').setAttribute('aria-pressed','false');scrollTo(0,0)}
$('only').onclick=()=>{fav=!fav;$('only').setAttribute('aria-pressed',String(fav));filter()}
$('star').onclick=()=>{
  const active=!current.dataset.star
  current.dataset.star=active?'1':''
  $('star').setAttribute('aria-pressed',String(active))
  $('star').textContent=active?'取消收藏':'收藏'
  ${favorites?"parent.postMessage({type:'workshop:favorite',index:cards.indexOf(current),active},'*')":''}
  if(fav)filter()
}
$('prev').onclick=()=>show(index-1);$('next').onclick=()=>show(index+1)
$('turn').onclick=()=>{resetMotion();current.querySelectorAll('section div').forEach(d=>d.hidden=!d.hidden);scrollTo(0,0)}
$('zoom').onclick=()=>{resetMotion();$('zoom').textContent=document.body.classList.toggle('zoom')?'还原':'放大'}
$('full').hidden=!document.fullscreenEnabled
$('full').onclick=()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen()
document.onkeydown=e=>{if(!cover.hidden||e.target.matches('input,select'))return;if(e.key==='ArrowRight')$('next').click();if(e.key==='ArrowLeft')$('prev').click()}
for(const c of cards){
  const s=c.querySelector('section'),light=s.querySelector('i')
  let start=null,ignoreClickUntil=0
  s.onclick=()=>{if(performance.now()>ignoreClickUntil)$('turn').click()}
  s.onpointerdown=e=>{
    start=e.pointerType==='touch'&&e.isPrimary&&!document.body.classList.contains('zoom')?e:null
    if(start)s.setPointerCapture(e.pointerId)
  }
  s.onpointercancel=()=>{start=null}
  s.onpointerup=e=>{
    if(!start||start.pointerId!==e.pointerId)return
    const dx=Math.abs(e.clientX-start.clientX),dy=Math.abs(e.clientY-start.clientY)
    start=null
    if(dx>50&&dy<40){ignoreClickUntil=performance.now()+350;$('turn').click()}
  }
  s.onpointerleave=resetMotion
  s.onpointermove=e=>{
    if(e.pointerType!=='mouse'||media.matches||$('still').checked||s.offsetHeight>1.85*s.offsetWidth||document.body.classList.contains('zoom'))return s.onpointerleave()
    const r=s.getBoundingClientRect(),x=(e.clientX-r.left)/r.width-.5,y=(e.clientY-r.top)/r.height-.5
    s.style.transform='perspective(1100px) rotateY('+x*10+'deg) rotateX('+-y*10+'deg)'
    if(light){const b=light.getBoundingClientRect();light.style.setProperty('--x',e.clientX-b.left+'px');light.style.setProperty('--y',e.clientY-b.top+'px');light.classList.add('active')}
  }
}
$('home').click()
</script></html>`
}
