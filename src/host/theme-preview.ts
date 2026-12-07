import {designThemes,type DesignTheme} from './ui-theme-catalog.ts'
import {themePresentation} from './theme-presentation.ts'
import {fail} from '../shared/errors.ts'
const esc=(s:string)=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;')
/** Schematic drawn from the catalog's layout family, never a generated business page. */
function layoutPattern(t:DesignTheme){
 const family=t.family
 const groups:Record<string,string[]>={
  document:['纸本编辑','学术排版','书页排版','单色书版','保单文档'],
  grid:['网格主义','方格手账','格子追踪','时段网格','药盒分格'],
  console:['控制台','命令分屏','控制室'],ledger:['账页主义','表格优先','海事台账','账单流水','训练组表'],
  notes:['便签拼贴','手工拼贴','贴纸拼贴','拼贴相册'],blueprint:['工程制图'],
  magazine:['编辑排版','报纸排版','移动杂志'],bento:['模块化网格','便当首页','智能磁贴'],
  glass:['亚克力层','光晕玻璃','原生玻璃层'],poster:['新粗野主义','几何构成','材料色调'],terminal:['终端复古'],
  quiet:['轻雾极简','间与余白','手账自然','有机极简','有机圆角'],deco:['装饰几何'],
  radar:['观测仪表','战术界面','状态监控','赛事 HUD'],timeline:['时间叙事','纵向时间轴','配送追踪','学习路径'],
  kanban:['看板列'],tree:['层级导航','有机分支'],masonry:['瀑布画廊','双列瀑布','摊位陈列'],
  index:['索引页','卡片索引','展签排版','履历排版'],split:['对照排版','上下对照','双栏笔记'],
  gallery:['暗房展示','封面主导','横向胶片','封面书架','房源图卡'],story:['全屏分页','全屏滑动','直播浮层'],
  sheet:['底部抽屉'],chat:['消息流','社交动态'],rings:['环形指标','资产配比','周环日历'],
  camera:['相机 HUD','扫描取景'],map:['地图浮层','城市指南','路线地图','户外地图'],
  stack:['卡片堆叠','叠卡钱包','卡片滑动'],ticket:['票证排版','票根收藏','活动票面'],
  steps:['步骤轮播','体式序列'],orb:['呼吸节律','计时表盘','复古旋钮'],weather:['天际渐变'],
  wave:['波形声场','混音台'],curve:['夜间曲线','剖面图','码表数据'],receipt:['热敏小票'],
  avatars:['头像网格'],calendar:['时间块'],news:['快讯流'],game:['游戏大厅'],menu:['菜单排版'],checklist:['勾选清单','行李清单'],
 }
 return Object.entries(groups).find(([,families])=>families.includes(family))?.[0]??'document'
}
export function themePreview(id:string){
 const t=designThemes.find(t=>t.id===id);if(!t)fail('UI_THEME_NOT_FOUND')
 const k=t.tokens,p=themePresentation(t),app=t.platform==='app',pattern=layoutPattern(t),x=app?150:28,y=16,w=app?180:424,h=254,ox=x+12,oy=y+46,W=w-24,H=h-60
 const n=(v:number)=>Number(v.toFixed(2)),X=(v:number)=>n(ox+v*W),Y=(v:number)=>n(oy+v*H),R=(v:number)=>n(v*Math.min(W,H)),rx=Math.min(p.radius,12)
 const rect=(a:number,b:number,c:number,d:number,fill=k.surface,rad=rx,opacity=1)=>`<rect x="${X(a)}" y="${Y(b)}" width="${n(c*W)}" height="${n(d*H)}" rx="${rad}" fill="${fill}" opacity="${opacity}" stroke="${k.border}" stroke-width="${Math.min(p.borderWidth,3)}"/>`
 const line=(a:number,b:number,c:number,accent=false)=>`<path d="M${X(a)} ${Y(b)}h${n(c*W)}" stroke="${accent?k.text:k.muted}" stroke-width="${accent?5:2.5}" opacity="${accent?1:.42}" stroke-linecap="round"/>`
 const path=(points:number[][],color=k.accent,width=2,close=false)=>`<path d="${points.map(([a,b],i)=>(i?'L':'M')+X(a!)+' '+Y(b!)).join(' ')}${close?' Z':''}" fill="${close?color:'none'}" stroke="${color}" stroke-width="${width}" stroke-linejoin="round" stroke-linecap="round"/>`
 const circle=(a:number,b:number,r:number,fill=k.accent,opacity=1)=>`<circle cx="${X(a)}" cy="${Y(b)}" r="${R(r)}" fill="${fill}" opacity="${opacity}"/>`
 const bars=(a:number,b:number,c:number,rows:number,step=.07)=>Array.from({length:rows},(_,i)=>line(a,b+i*step,c*(i===rows-1?.65:1))).join('')
 const photo=(a:number,b:number,c:number,d:number)=>rect(a,b,c,d,k.accent,rx,.14)+circle(a+c*.73,b+d*.25,Math.min(c,d)*.1,k.accent,.55)+path([[a+c*.1,b+d*.82],[a+c*.4,b+d*.38],[a+c*.63,b+d*.67],[a+c*.83,b+d*.5]],k.accent,2)
 const ring=(a:number,b:number,r:number)=>`<circle cx="${X(a)}" cy="${Y(b)}" r="${R(r)}" fill="none" stroke="${k.border}" stroke-width="6"/><circle cx="${X(a)}" cy="${Y(b)}" r="${R(r)}" fill="none" stroke="${k.accent}" stroke-width="6" stroke-dasharray="${R(r)*4} ${R(r)*6.3}" transform="rotate(-90 ${X(a)} ${Y(b)})"/>`
 const text=(a:number,b:number,value:string,size=14)=>`<text x="${X(a)}" y="${Y(b)}" fill="${k.text}" font-family="${esc(p.headingFont)}" font-size="${size}" font-weight="${p.headingWeight}">${esc(value)}</text>`
 let art=''
 switch(pattern){
  case 'document': art=rect(0,0,.17,.95)+bars(.035,.07,.1,8,.09)+rect(.21,0,.57,.95)+line(.25,.08,.36,true)+bars(.25,.18,.47,8)+rect(.82,.17,.18,.22,k.accent,2,.13)+bars(.84,.23,.12,2)+rect(.82,.58,.18,.2);break
  case 'grid': art=Array.from({length:12},(_,i)=>path([[i/12,0],[i/12,.94]],k.border,1)).join('')+rect(0,.04,.23,.88)+rect(.27,.04,.73,.24)+line(.3,.12,.4,true)+Array.from({length:5},(_,i)=>rect(.27,.34+i*.11,.73,.085,i===1?k.accent:k.surface,0,i===1?.22:1)).join('');break
  case 'console': art=rect(0,0,.23,.98)+bars(.03,.06,.16,9,.095)+rect(.26,0,.74,.46)+bars(.3,.07,.5,4)+rect(.26,.5,.35,.48)+rect(.65,.5,.35,.48)+path([[.3,.84],[.36,.69],[.43,.77],[.52,.6]],k.accent);break
  case 'ledger': art=rect(0,0,1,.98)+rect(0,0,1,.12,k.accent,0,.17)+Array.from({length:7},(_,i)=>path([[.02,.2+i*.11],[.98,.2+i*.11]],k.border,1)+line(.04,.17+i*.11,.26)+line(.5,.17+i*.11,.13)+line(.79,.17+i*.11,.14,i===5)).join('')+path([[.4,0],[.4,.98]],k.border,1);break
  case 'notes': art=rect(.03,.06,.45,.39,k.surface,2)+rect(.53,0,.45,.5,k.accent,2,.18)+rect(.03,.52,.45,.44)+rect(.53,.58,.45,.33)+bars(.08,.15,.28,3)+bars(.58,.12,.3,4)+photo(.08,.59,.33,.26)+line(.58,.7,.27,true);break
  case 'blueprint': art=Array.from({length:10},(_,i)=>path([[i*.1,0],[i*.1,1]],k.border,1)+path([[0,i*.1],[1,i*.1]],k.border,1)).join('')+path([[.18,.8],[.18,.2],[.66,.2],[.66,.4],[.84,.4],[.84,.8],[.18,.8]],k.accent,3)+path([[.18,.48],[.66,.48],[.66,.8]],k.text,1)+circle(.42,.64,.1,k.surface);break
  case 'magazine': art=line(.02,.04,.92,true)+photo(.02,.12,.62,.42)+text(.69,.24,'Aa',22)+bars(.69,.35,.27,3)+bars(.02,.64,.29,5)+bars(.36,.64,.29,5)+bars(.71,.64,.27,5);break
  case 'bento': art=rect(0,0,.6,.58,k.accent,rx,.18)+ring(.29,.28,.17)+rect(.65,0,.35,.27)+rect(.65,.32,.35,.26)+line(.69,.41,.2,true)+rect(0,.63,.35,.35)+rect(.4,.63,.6,.35)+bars(.45,.72,.4,3);break
  case 'glass': art=circle(.24,.22,.24,k.accent,.2)+circle(.8,.68,.3,k.accent,.1)+rect(.08,.06,.72,.4,k.surface,rx,.6)+line(.15,.18,.4,true)+bars(.15,.29,.5,2)+rect(.25,.38,.72,.4,k.surface,rx,.72)+ring(.58,.58,.13)+rect(.12,.87,.76,.1,k.surface,14,.9);break
  case 'poster': art=rect(0,0,1,.31,k.accent,0,.24)+text(.04,.25,'Aa',44)+rect(0,.37,.6,.61,k.text,0)+circle(.3,.66,.18,k.accent)+rect(.65,.37,.35,.27,k.accent,0,.75)+bars(.69,.76,.27,3);break
  case 'terminal': art=rect(0,0,1,.96,k.surface,0)+text(.04,.13,'> _',18)+Array.from({length:8},(_,i)=>line(.05,.23+i*.08,.15+(i%3)*.22,i===6)).join('')+rect(.65,.25,.27,.48,k.accent,0,.09);break
  case 'quiet': art=circle(.73,.19,.19,k.accent,.15)+text(.08,.26,'Aa',28)+line(.08,.37,.4)+rect(.08,.58,.84,.27,k.surface,rx)+bars(.14,.67,.55,2)+line(.08,.96,.25);break
  case 'deco': art=rect(.04,.03,.92,.91,k.surface,0)+rect(.08,.07,.84,.83,k.surface,0)+path([[.12,.25],[.5,.1],[.88,.25]],k.accent,3)+text(.35,.43,'Aa',26)+bars(.25,.56,.5,4)+path([[.15,.79],[.5,.9],[.85,.79]],k.accent,2);break
  case 'radar': art=rect(0,0,.66,.98)+ring(.32,.45,.26)+ring(.32,.45,.13)+path([[.32,.45],[.47,.23]],k.accent,3)+rect(.7,0,.3,.29)+rect(.7,.34,.3,.29)+rect(.7,.68,.3,.3)+line(.75,.13,.2,true)+line(.75,.48,.2,true)+line(.75,.82,.2,true);break
  case 'timeline': art=path([[.16,.04],[.16,.95]],k.border,3)+[0,1,2,3].map(i=>circle(.16,.13+i*.23,.025)+rect(.27,.04+i*.23,.7,.19)+line(.32,.1+i*.23,.43,true)+line(.32,.17+i*.23,.52)).join('');break
  case 'kanban': art=[0,1,2].map(i=>rect(i*.34,0,.31,.98,k.accent,rx,.06)+line(i*.34+.03,.06,.22,true)+Array.from({length:3-i},(_,j)=>rect(i*.34+.02,.13+j*.25,.27,.2)+bars(i*.34+.05,.19+j*.25,.2,2)).join('')).join('');break
  case 'tree': art=path([[.1,.05],[.1,.9]],k.border,2)+[0,1,2,3].map(i=>path([[.1,.12+i*.22],[.3,.12+i*.22]],k.border)+circle(.1,.12+i*.22,.025)+rect(.3,.05+i*.22,.67,.15)+line(.35,.12+i*.22,.42)).join('');break
  case 'masonry': art=photo(0,0,.47,.42)+photo(.53,0,.47,.62)+photo(0,.49,.47,.48)+photo(.53,.69,.47,.28);break
  case 'index': art=text(.02,.14,'Aa',25)+line(.02,.22,.36)+[0,1,2,3].map(i=>rect(.03,.33+i*.16,.94,.13)+circle(.1,.395+i*.16,.025)+line(.18,.39+i*.16,.58)).join('');break
  case 'split': art=app?rect(0,0,1,.45)+rect(0,.53,1,.45)+bars(.07,.1,.83,4)+bars(.07,.64,.83,4)+path([[.45,.49],[.55,.49]],k.accent,3):rect(0,0,.47,.98)+rect(.53,0,.47,.98)+bars(.05,.1,.36,10)+bars(.58,.1,.36,10);break
  case 'gallery': art=photo(0,0,1,.63)+text(.04,.74,'Aa',23)+line(.04,.83,.55)+[0,1,2,3].map(i=>rect(i*.26,.89,.22,.1,k.accent,2,.15)).join('');break
  case 'story': art=photo(0,0,1,.98)+[0,1,2,3].map(i=>rect(.03+i*.24,.025,.2,.012,k.surface,1)).join('')+text(.07,.72,'Aa',34)+line(.08,.8,.63,true)+line(.08,.88,.42)+circle(.9,.62,.035)+circle(.9,.76,.035);break
  case 'sheet': art=photo(0,0,1,.65)+rect(0,.36,1,.62,k.surface,rx)+rect(.36,.39,.28,.015,k.muted,2,.4)+line(.07,.5,.5,true)+bars(.07,.6,.8,3)+rect(.07,.85,.86,.09,k.accent);break
  case 'chat': art=[0,1,2,3].map(i=>circle(i%2?.93:.07,.12+i*.19,.035,k.accent,.5)+rect(i%2?.27:.15,.04+i*.19,.58,.13,i%2?k.accent:k.surface,10,i%2?.22:1)).join('')+rect(0,.88,1,.1,k.surface,12);break
  case 'rings': art=ring(.5,.4,.34)+ring(.5,.4,.24)+ring(.5,.4,.14)+text(.37,.43,'42%',17)+[0,1,2].map(i=>circle(.12+i*.34,.83,.035,k.accent,1-i*.25)+line(.06+i*.34,.95,.2)).join('');break
  case 'camera': art=photo(0,0,1,.98)+path([[.08,.3],[.08,.08],[.3,.08]],k.text,3)+path([[.7,.08],[.92,.08],[.92,.3]],k.text,3)+path([[.08,.65],[.08,.85],[.3,.85]],k.text,3)+path([[.7,.85],[.92,.85],[.92,.65]],k.text,3)+circle(.5,.82,.075,k.surface);break
  case 'map': art=rect(0,0,1,.98,k.accent,0,.07)+[0,1,2,3].map(i=>path([[0,.1+i*.23],[.4,.25+i*.18],[1,.05+i*.24]],k.border,7)).join('')+path([[.1,.75],[.27,.5],[.62,.6],[.83,.24]],k.accent,4)+circle(.83,.24,.045)+rect(.06,.03,.88,.12)+rect(.07,.79,.86,.16);break
  case 'stack': art=rect(.13,.05,.74,.8,k.accent,rx,.16)+rect(.07,.1,.86,.8,k.surface,rx)+rect(.01,.17,.98,.8,k.surface,rx)+photo(.07,.23,.86,.39)+line(.09,.73,.59,true)+bars(.09,.83,.7,2);break
  case 'ticket': art=rect(.08,.02,.84,.96)+circle(.08,.67,.04,k.canvas)+circle(.92,.67,.04,k.canvas)+path([[.13,.67],[.87,.67]],k.border,1)+text(.16,.22,'Aa',26)+bars(.16,.33,.66,3)+Array.from({length:22},(_,i)=>rect(.18+i*.03,.76,.012,.12,k.text,0)).join('');break
  case 'steps': art=[0,1,2,3].map(i=>circle(.12+i*.25,.06,.035,i===0?k.accent:k.border)).join('')+photo(.05,.18,.9,.48)+bars(.08,.75,.84,2)+rect(.12,.9,.76,.08,k.accent);break
  case 'orb': art=circle(.5,.43,.37,k.accent,.08)+circle(.5,.43,.28,k.accent,.13)+ring(.5,.43,.23)+text(.34,.46,'42%',20)+line(.25,.8,.5)+rect(.3,.91,.4,.07,k.accent,12);break
  case 'weather': art=circle(.63,.27,.23,k.accent,.25)+circle(.36,.35,.17,k.surface,.9)+text(.1,.65,'24°',37)+bars(.12,.78,.68,3);break
  case 'wave': art=Array.from({length:23},(_,i)=>{const z=.08+(Math.sin(i*1.6)+1)*.15;return rect(.02+i*.043,.44-z/2,.024,z,k.accent,3)}).join('')+text(.08,.14,'Aa',23)+rect(.03,.78,.94,.14)+[0,1,2,3].map(i=>circle(.16+i*.23,.85,.035,k.accent,.7)).join('');break
  case 'curve': art=rect(0,0,1,.64)+[0,1,2,3].map(i=>path([[.05,.12+i*.14],[.95,.12+i*.14]],k.border,1)).join('')+path([[.05,.5],[.2,.39],[.31,.46],[.46,.17],[.62,.3],[.8,.21],[.95,.08]],k.accent,4)+rect(0,.73,.46,.24)+rect(.54,.73,.46,.24)+text(.06,.91,'42',22)+text(.6,.91,'68',22);break
  case 'receipt': art=path([[.1,.02],[.2,.05],[.3,.02],[.4,.05],[.5,.02],[.6,.05],[.7,.02],[.8,.05],[.9,.02],[.9,.96],[.8,.93],[.7,.96],[.6,.93],[.5,.96],[.4,.93],[.3,.96],[.2,.93],[.1,.96]],k.surface,1,true)+bars(.18,.14,.64,9)+line(.18,.84,.64,true);break
  case 'avatars': art=[0,1,2].flatMap(i=>[0,1,2].map(j=>circle(.16+j*.34,.16+i*.31,.1,k.accent,.15+i*.15)+circle(.16+j*.34,.14+i*.31,.035)+line(.08+j*.34,.3+i*.31,.16))).join('');break
  case 'calendar': art=[0,1,2,3,4].map(i=>path([[i*.2,0],[i*.2,1]],k.border,1)+path([[0,i*.2],[1,i*.2]],k.border,1)).join('')+rect(.03,.05,.34,.32,k.accent,3,.3)+rect(.43,.25,.34,.5,k.accent,3,.17)+rect(.03,.65,.34,.29)+rect(.83,.04,.14,.68);break
  case 'news': art=[0,1,2,3].map(i=>line(.02,.06+i*.24,.63,true)+bars(.02,.13+i*.24,.6,2,.05)+photo(.75,i*.24,.24,.19)).join('');break
  case 'game': art=photo(0,0,1,.5)+rect(.03,.42,.94,.15,k.accent,rx,.8)+[0,1,2].map(i=>photo(i*.34,.66,.31,.3)).join('');break
  case 'menu': art=text(.12,.15,'Aa',30)+[0,1,2,3].map(i=>circle(.13,.34+i*.17,.045,k.accent,.2)+line(.25,.33+i*.17,.43,true)+line(.25,.39+i*.17,.6)).join('');break
  case 'checklist': art=[0,1,2,3,4].map(i=>rect(.04,.03+i*.19,.13,.1,i<2?k.accent:k.surface,3,i<2?.25:1)+line(.24,.075+i*.19,.68,i===0)+line(.24,.13+i*.19,.42)).join('');break
 }
 const canvas=`<rect width="480" height="300" fill="${k.canvas}"/>`,frame=`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${app?22:Math.min(p.radius,10)}" fill="${k.surface}" stroke="${k.border}" stroke-width="${Math.min(p.borderWidth,3)}"/>`,heading=`<text x="${x+13}" y="${y+28}" font-family="${esc(p.headingFont)}" font-weight="${p.headingWeight}" font-size="17" fill="${k.text}">Aa</text><rect x="${x+w-51}" y="${y+17}" width="36" height="8" rx="${rx}" fill="${k.accent}"/>`
 return `<svg xmlns="http://www.w3.org/2000/svg" width="480" height="300" viewBox="0 0 480 300" role="img"><title>${esc(t.name)} · 布局与组件示意</title>${canvas}${frame}${heading}<g data-layout-pattern="${pattern}">${art}</g><text x="18" y="289" font-family="sans-serif" font-size="10" fill="${k.muted}">${app?'APP':'PC'} · ${esc(t.family)} · 布局与组件示意</text></svg>`
}
