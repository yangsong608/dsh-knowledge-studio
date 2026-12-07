import {escapeHTML as e} from './component-impl-types.ts'

/** Schematic previews; the downloadable HTML and screenshots remain the actual implementation. */
export function componentThumbnail(p:{id:string;name:string;description:string;states:string[]},style:{id:string;name:string;tokens:Record<string,string|number>}):string{
 const t=style.tokens,soft=style.id==='soft',dark=style.id==='dark',radius=soft?14:dark?2:5
 const rect=(x:number,y:number,w:number,h:number,fill=String(t.surface),stroke=String(t.border),r=radius)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" stroke="${stroke}"/>`
 const text=(x:number,y:number,s:string,color=String(t.text),size=14)=>`<text x="${x}" y="${y}" fill="${color}" font-size="${size}">${e(s)}</text>`
 const action=(x:number,y:number,s:string,primary=false,w=132)=>rect(x,y,w,36,primary?String(t.accent):String(t.surface),primary?String(t.accent):String(t.border))+text(x+14,y+23,s,primary?String(t.accentText):String(t.text),13)
 const line=(x:number,y:number,w:number)=>`<path d="M${x} ${y}h${w}" stroke="${t.border}"/>`
 const mark=(x:number,y:number,checked=true,round=false)=>rect(x,y,18,18,checked?String(t.accent):String(t.surface),checked?String(t.accent):String(t.border),round?9:3)+(checked?text(x+3,y+14,round?'●':'✓',String(t.accentText),13):'')
 const field=(s:string,value:string)=>text(0,14,s,String(t.muted),12)+rect(0,26,440,38)+text(12,51,value)+text(0,86,'填写说明与状态反馈',String(t.muted),12)
 let art=''
 switch(p.id){
  case 'button':art=action(0,18,'保存需求',true)+action(146,18,'继续编辑')+action(292,18,'正在保存…',false,150);break
  case 'input':art=field('项目名称','回访工作台')+line(0,100,440);break
  case 'textarea':art=text(0,14,'补充说明',String(t.muted),12)+rect(0,25,440,79)+text(12,51,'修改后需要重新核对')+text(367,125,'10 / 120',String(t.muted),11);break
  case 'choice':case 'radio':case 'checkbox':case 'interview':
   art=[p.id==='interview'?'更关注哪种交付？':'设计知识检索','交互路径核对','产品方案评审'].map((s,i)=>rect(0,i*42,440,35)+mark(12,i*42+9,i===0,p.id!=='checkbox')+text(42,i*42+23,s)).join('');break
  case 'switch':art=text(0,25,'生成完成后提醒')+rect(300,5,62,30,String(t.accent),String(t.accent),15)+rect(332,9,22,22,String(t.accentText),'none',11)+text(0,83,'静默模式',String(t.muted))+rect(300,63,62,30)+rect(304,67,22,22,String(t.muted),'none',11);break
  case 'select':art=field('导出格式','Markdown 文档')+text(405,50,'⌄',String(t.muted),20);break
  case 'combobox':art=rect(0,0,440,36)+text(12,24,'知识')+rect(0,42,440,78)+text(12,69,'设计知识检索',String(t.accent))+text(12,103,'↑ ↓ 定位 · Enter 选择',String(t.muted),12);break
  case 'slider':art=text(0,20,'预览缩放')+rect(0,58,420,5,String(t.border),'none',2)+rect(0,58,315,5,String(t.accent),'none',2)+rect(307,50,20,20,String(t.accent),String(t.accent),10)+text(445,65,'75%',String(t.accent));break
  case 'date-picker':art=field('计划复核日期','2026 / 11 / 28')+rect(402,37,22,20)+line(402,43,22)+text(407,53,'28',String(t.muted),8);break
  case 'upload':art=rect(0,0,440,90)+text(150,33,'↑ 选择参考文件',String(t.accent))+text(134,63,'仅预览名称，尚未上传',String(t.muted),12)+text(0,121,'参考截图.png · 132 KB',String(t.muted),12);break
  case 'navigation':art=['梳理需求','选择知识','核对方案'].map((s,i)=>rect(i*158,20,145,64,i===1?String(t.canvas):String(t.surface),i===1?String(t.accent):String(t.border))+text(i*158+12,44,String(i+1),String(t.accent))+text(i*158+12,67,s)).join('');break
  case 'tabs':art=action(0,0,'规范',true,110)+action(114,0,'状态',false,110)+action(228,0,'无障碍',false,110)+rect(0,44,450,80)+text(16,74,'内容随当前标签切换')+text(16,101,'支持方向键与焦点定位',String(t.muted),12);break
  case 'breadcrumb':art=text(0,48,'设计资源  /  组件图谱  /  按钮规范')+line(0,72,465)+text(0,103,'当前位置保留清晰的层级关系',String(t.muted),12);break
  case 'pagination':art=text(0,16,'第 2 / 3 页 · 共 24 条',String(t.muted),12)+action(0,42,'上一页',false,90)+[1,2,3].map((n,i)=>action(100+i*48,42,String(n),n===2,40)).join('')+action(254,42,'下一页',false,90);break
  case 'menu':art=action(0,0,'更多操作 ⌄',false,150)+rect(0,44,230,86)+text(16,69,'查看规范')+text(16,96,'复制链接')+text(16,121,'关闭菜单 · Esc',String(t.muted),11);break
  case 'tooltip':art=action(0,63,'实现说明',false,150)+rect(0,9,340,40)+text(12,35,'聚焦或悬停查看说明；Esc 关闭',String(t.muted),12);break
  case 'popover':art=action(0,0,'查看版本',false,140)+rect(162,0,300,120)+text(180,30,'当前规范 · v1')+text(180,61,'先核对适用范围，再选用。',String(t.muted),12)+action(180,77,'知道了',true,110);break
  case 'accordion':art=['适用场景','交互与状态','无障碍说明'].map((s,i)=>line(0,i*43,450)+text(0,i*43+25,(i===0?'−  ':'＋  ')+s)).join('')+text(140,25,'展开查看正文',String(t.muted),12);break
  case 'drawer':art=rect(0,0,470,130,String(t.canvas))+rect(218,0,252,130)+text(235,28,'组件规范')+text(435,28,'×')+line(235,42,217)+text(235,67,'状态、尺寸与适用边界',String(t.muted),12)+action(235,84,'完成核对',true,130);break
  case 'dialog':art=rect(25,0,420,132)+text(44,31,'放弃未保存的回答？')+text(44,61,'关闭后将回到当前问答。',String(t.muted),12)+action(150,83,'继续编辑',false,120)+action(282,83,'放弃',true,140);break
  case 'feedback':art=rect(0,0,456,50)+text(14,31,'✓  操作完成，知识已加入项目',String(t.accent))+rect(0,67,456,50)+text(14,98,'!  生成未完成，可以重试',dark?'#ffb4b4':'#8c3030');break
  case 'card':art=rect(0,0,456,132)+text(16,28,'知识来源 · 已复核',String(t.muted),11)+text(16,56,'让设计选择有据可查')+text(16,82,'适用条件、证据与固定版本',String(t.muted),12)+action(280,88,'选入项目',true,154);break
  case 'table':art=rect(0,0,478,128)+['需求项','状态','来源'].map((s,i)=>text(12+i*160,23,s,String(t.muted),11)).join('')+[0,1,2].map((n)=>line(0,34+n*31,478)+text(12,55+n*31,['支持键盘定位','明确错误反馈','保留选用版本'][n]!,String(t.text),12)+text(172,55+n*31,n===1?'待复核':'已确认',String(t.accent),12)+text(332,55+n*31,'原文证据',String(t.muted),12)).join('');break
  case 'badge':art=[['已确认',String(t.accent)],['待复核',dark?'#efc78f':'#80551e'],['不适用',dark?'#ffb4b4':'#8c3030']].map(([s,c],i)=>rect(i*145,25,132,32,String(t.surface),c)+text(i*145+14,47,s!,c,12)).join('')+text(0,103,'状态同时使用文字，不只依赖颜色',String(t.muted),12);break
  case 'avatar':art=[['陈雨','设计评审'],['李明','需求维护'],['＋3','协作成员']].map(([s,role],i)=>rect(i*152,10,52,52,String(t.canvas),String(t.border),soft?26:radius)+text(i*152+12,42,s!)+text(i*152,92,role!,String(t.muted),12)).join('');break
  case 'progress':art=text(0,22,'来源归档进度')+text(410,22,'3 / 4',String(t.accent))+rect(0,47,450,12,String(t.canvas))+rect(0,47,337,12,String(t.accent),'none')+text(0,96,'示例进度，按真实任务事件更新',String(t.muted),12);break
  case 'skeleton':art=rect(0,4,260,20,String(t.border),'none')+rect(0,40,430,12,String(t.border),'none')+rect(0,68,380,12,String(t.border),'none')+rect(0,96,310,12,String(t.border),'none');break
  case 'empty-state':art=rect(0,0,470,132)+text(143,32,'尚未采用组件规范')+text(118,62,'从组件图谱选择适合的实现',String(t.muted),12)+action(157,80,'浏览组件',true,150);break
  case 'tree':art=text(0,24,'⌄ 设计知识')+text(27,57,'⌄ 组件图谱')+text(60,89,'按钮规范',String(t.accent))+text(60,119,'表单校验',String(t.muted))+`<path d="M12 34v76m0-59h12m20 18v42m0-25h13m-13 25h13" fill="none" stroke="${t.border}"/>`;break
  default:throw Error('Missing component thumbnail: '+p.id)
 }
 const frame=soft?rect(24,20,592,320,String(t.surface),String(t.border),26):rect(24,20,592,320,String(t.surface),String(t.border),dark?2:6)
 return `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360" viewBox="0 0 640 360" role="img" aria-labelledby="title-${p.id}-${style.id}"><title id="title-${p.id}-${style.id}">${e(p.name)} · ${e(style.name)} 组件设计示意图</title><desc>${e(p.description)}</desc><rect width="640" height="360" fill="${t.canvas}"/>${frame}<g font-family="${dark?'monospace':'PingFang SC,Microsoft YaHei,sans-serif'}">${text(48,53,style.name,String(t.muted),11)}${text(48,92,p.name,String(t.text),25)}${text(48,119,p.description.slice(0,34),String(t.muted),12)}<g data-artwork="${p.id}" transform="translate(48 151)">${art}</g>${text(48,318,p.states.join(' · ').slice(0,43),String(t.muted),10)}</g></svg>`
}
