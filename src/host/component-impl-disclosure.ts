import type {ComponentImplementationContext,ComponentImplementationPart} from './component-impl-types.ts'
import {statusLine} from './component-impl-types.ts'

function tabs(ctx:ComponentImplementationContext):ComponentImplementationPart {
  const status=ctx.id+'-status'
  return {
    body:`<div class="tabs" role="tablist" aria-label="组件规范分区">
  <button type="button" role="tab" id="${ctx.id}-tab-spec" aria-selected="true" aria-controls="${ctx.id}-panel-spec" tabindex="0">规范</button>
  <button type="button" role="tab" id="${ctx.id}-tab-state" aria-selected="false" aria-controls="${ctx.id}-panel-state" tabindex="-1">状态</button>
  <button type="button" role="tab" id="${ctx.id}-tab-a11y" aria-selected="false" aria-controls="${ctx.id}-panel-a11y" tabindex="-1">无障碍</button>
</div>
<section class="tab-panel" role="tabpanel" id="${ctx.id}-panel-spec" aria-labelledby="${ctx.id}-tab-spec" tabindex="0">
  <h2>适用与边界</h2><p>用于把同类信息放在相邻分区；一次只显示一个面板，不隐藏必读的安全提示。</p>
</section>
<section class="tab-panel" role="tabpanel" id="${ctx.id}-panel-state" aria-labelledby="${ctx.id}-tab-state" tabindex="0" hidden>
  <h2>状态</h2><p>默认、悬停 / 焦点、选中、禁用；切换标签后焦点保持在标签上。</p>
</section>
<section class="tab-panel" role="tabpanel" id="${ctx.id}-panel-a11y" aria-labelledby="${ctx.id}-tab-a11y" tabindex="0" hidden>
  <h2>无障碍</h2><p>方向键在标签间移动，Home / End 到首尾；面板有可读名称。</p>
</section>
${statusLine(status,'当前面板：规范')}`,
    script:`(()=>{
  const tabs=[...document.querySelectorAll('[role="tab"]')];
  const status=document.getElementById('${status}');
  if(!status)return;
  const activate=(tab,focus)=>{
    for(const item of tabs){
      const selected=item===tab;
      item.setAttribute('aria-selected',String(selected));item.tabIndex=selected?0:-1;
      const panel=document.getElementById(item.getAttribute('aria-controls'));
      if(panel)panel.hidden=!selected;
    }
    if(focus)tab.focus();
    status.textContent='当前面板：'+tab.textContent;
  };
  for(const [index,tab] of tabs.entries()){
    tab.addEventListener('click',()=>activate(tab,false));
    tab.addEventListener('keydown',(event)=>{
      let next=index;
      if(event.key==='ArrowRight')next=(index+1)%tabs.length;
      else if(event.key==='ArrowLeft')next=(index-1+tabs.length)%tabs.length;
      else if(event.key==='Home')next=0;
      else if(event.key==='End')next=tabs.length-1;
      else return;
      event.preventDefault();activate(tabs[next],true);
    });
  }
})()`,
  }
}

function breadcrumb(ctx:ComponentImplementationContext):ComponentImplementationPart {
  return {
    body:`<nav aria-label="面包屑">
  <ol class="breadcrumb">
    <li><a href="#projects">项目</a></li>
    <li><a href="#knowledge">项目知识</a></li>
    <li><a href="#components">组件图谱</a></li>
    <li aria-current="page">按钮规范</li>
  </ol>
</nav>
<p class="hint">当前位置用文字与 aria-current="page" 同时标识；末项不是链接。</p>`,
    script:``,
  }
}

function pagination(ctx:ComponentImplementationContext):ComponentImplementationPart {
  const status=ctx.id+'-status'
  const pages=[[1,'回答支持自己写一句','已确认'],[1,'修改旧答案后重新检查','待复核'],[2,'筛选无结果可以清除','已确认'],[2,'窄屏切为有标签条目','待确认'],[3,'提交前逐项核对验收','待复核'],[3,'选入项目后固定版本','已确认']] as const
  return {
    body:`<ul class="record-list" aria-label="需求分页结果">
  ${pages.map(([page,title,state],index)=>`<li data-page="${page}"><span>${title}</span><span class="state state-${state==='已确认'?'done':'pending'}">${state}</span><span class="sr-only">第 ${page} 页</span></li>`).join('\n  ')}
</ul>
<nav aria-label="分页" class="pager">
  <button type="button" class="btn secondary" data-page-prev disabled>上一页</button>
  <button type="button" class="page-btn" data-page="1" aria-current="page">1</button>
  <button type="button" class="page-btn" data-page="2">2</button>
  <button type="button" class="page-btn" data-page="3">3</button>
  <button type="button" class="btn secondary" data-page-next>下一页</button>
</nav>
${statusLine(status,'第 1 / 3 页，显示 2 条需求。')}`,
    script:`(()=>{
  const rows=[...document.querySelectorAll('[data-page]')].filter(node=>node.tagName==='LI');
  const buttons=[...document.querySelectorAll('.page-btn')];
  const prev=document.querySelector('[data-page-prev]');
  const next=document.querySelector('[data-page-next]');
  const status=document.getElementById('${status}');
  if(!prev||!next||!status)return;
  let page=1;
  const render=(nextPage)=>{
    page=Math.min(3,Math.max(1,nextPage));
    for(const row of rows)row.hidden=Number(row.dataset.page)!==page;
    for(const button of buttons){
      const current=Number(button.dataset.page)===page;
      if(current)button.setAttribute('aria-current','page');else button.removeAttribute('aria-current');
    }
    prev.disabled=page===1;next.disabled=page===3;
    status.textContent='第 '+page+' / 3 页，显示 '+rows.filter(row=>Number(row.dataset.page)===page).length+' 条需求。';
  };
  prev.addEventListener('click',()=>render(page-1));
  next.addEventListener('click',()=>render(page+1));
  for(const button of buttons)button.addEventListener('click',()=>render(Number(button.dataset.page)));
  render(1);
})()`,
  }
}

function menu(ctx:ComponentImplementationContext):ComponentImplementationPart {
  const status=ctx.id+'-status',menuId=ctx.id+'-menu',triggerId=ctx.id+'-trigger'
  return {
    body:`<div class="menu-wrap" data-role="menu-wrap">
  <button type="button" class="btn primary" id="${triggerId}" aria-haspopup="menu" aria-expanded="false" aria-controls="${menuId}">更多操作</button>
  <div class="menu" role="menu" id="${menuId}" aria-labelledby="${triggerId}" aria-label="组件操作菜单" hidden>
    <button type="button" role="menuitem">复制规范链接</button>
    <button type="button" role="menuitem">下载实现 HTML</button>
    <button type="button" role="menuitem">查看变更记录</button>
  </div>
</div>
<p class="hint">点击打开；方向键在菜单项间移动，Escape 关闭并把焦点还给触发按钮。</p>
${statusLine(status,'菜单当前关闭。')}`,
    script:`(()=>{
  const wrap=document.querySelector('[data-role="menu-wrap"]');
  const trigger=document.getElementById('${triggerId}');
  const menu=document.getElementById('${menuId}');
  const status=document.getElementById('${status}');
  if(!wrap||!trigger||!menu||!status)return;
  const items=[...menu.querySelectorAll('[role="menuitem"]')];
  const close=(focus)=>{
    menu.hidden=true;trigger.setAttribute('aria-expanded','false');
    if(focus)trigger.focus();
  };
  const open=(focusFirst)=>{
    menu.hidden=false;trigger.setAttribute('aria-expanded','true');
    if(focusFirst&&items[0])items[0].focus();
    status.textContent='菜单已打开，共 '+items.length+' 项。';
  };
  trigger.addEventListener('click',()=>{if(menu.hidden)open(false);else close(false)});
  trigger.addEventListener('keydown',(event)=>{
    if(event.key==='ArrowDown'){event.preventDefault();open(true)}
    else if(event.key==='Escape'&&!menu.hidden){event.preventDefault();close(true);status.textContent='已按 Escape 关闭菜单。'}
  });
  for(const [index,item] of items.entries()){
    item.addEventListener('click',()=>{status.textContent='已选择菜单项：'+item.textContent+'（演示，不执行真实下载）。';close(true)});
    item.addEventListener('keydown',(event)=>{
      if(event.key==='ArrowDown'){event.preventDefault();items[(index+1)%items.length].focus()}
      else if(event.key==='ArrowUp'){event.preventDefault();items[(index-1+items.length)%items.length].focus()}
      else if(event.key==='Escape'){event.preventDefault();close(true);status.textContent='已按 Escape 关闭菜单。'}
      else if(event.key==='Home'){event.preventDefault();items[0].focus()}
      else if(event.key==='End'){event.preventDefault();items[items.length-1].focus()}
    });
  }
  document.addEventListener('click',(event)=>{if(!wrap.contains(event.target))close(false)});
})()`,
  }
}

function tooltip(ctx:ComponentImplementationContext):ComponentImplementationPart {
  const status=ctx.id+'-status',tipId=ctx.id+'-tip'
  return {
    body:`<div class="tooltip-row">
  <button type="button" class="btn secondary" aria-describedby="${tipId}" data-role="tip-trigger">查看版本规则</button>
  <span id="${tipId}" role="tooltip" hidden>当前为 v1 内置实践；尺寸需结合场景验证，不代表官方组件库。</span>
</div>
<p class="hint">悬停或键盘聚焦时显示，Escape 隐藏；说明文字不会被读屏重复播报。</p>
${statusLine(status,'提示当前隐藏。')}`,
    script:`(()=>{
  const trigger=document.querySelector('[data-role="tip-trigger"]');
  const tip=document.getElementById('${tipId}');
  const status=document.getElementById('${status}');
  if(!trigger||!tip||!status)return;
  const show=(open)=>{
    tip.hidden=!open;
    status.textContent=open?'提示已显示：版本与适用边界。':'提示当前隐藏。';
  };
  trigger.addEventListener('mouseenter',()=>show(true));
  trigger.addEventListener('mouseleave',()=>show(false));
  trigger.addEventListener('focusin',()=>show(true));
  trigger.addEventListener('focusout',()=>show(false));
  trigger.addEventListener('keydown',(event)=>{if(event.key==='Escape'){event.preventDefault();show(false)}});
})()`,
  }
}

function popover(ctx:ComponentImplementationContext):ComponentImplementationPart {
  const status=ctx.id+'-status',panelId=ctx.id+'-popover',triggerId=ctx.id+'-trigger'
  return {
    body:`<button type="button" class="btn primary" id="${triggerId}" aria-haspopup="dialog" aria-expanded="false" aria-controls="${panelId}">筛选条件</button>
<div id="${panelId}" class="popover" popover="auto" role="dialog" aria-labelledby="${ctx.id}-popover-title">
  <h2 id="${ctx.id}-popover-title">筛选组件</h2>
  <label class="option"><input type="checkbox" checked>只看已确认规范</label>
  <label class="option"><input type="checkbox">只看待场景验证</label>
  <div class="button-row">
    <button type="button" class="btn secondary" data-role="close">关闭</button>
    <button type="button" class="btn primary" data-role="apply">应用筛选</button>
  </div>
</div>
<p class="hint">弹层打开时焦点进入内容；Escape 或点击关闭按钮收起，触发按钮的 aria-expanded 会同步。</p>
${statusLine(status,'弹层当前关闭。')}`,
    script:`(()=>{
  const trigger=document.getElementById('${triggerId}');
  const panel=document.getElementById('${panelId}');
  const status=document.getElementById('${status}');
  if(!trigger||!panel||!status)return;
  const isOpen=()=>{
    try{return panel.matches(':popover-open')}catch{return !panel.hidden}
  };
  const open=()=>{
    if(typeof panel.showPopover==='function'){try{panel.showPopover()}catch{panel.hidden=false}}
    else panel.hidden=false;
    trigger.setAttribute('aria-expanded','true');
    status.textContent='弹层已打开：可设置筛选条件。';
  };
  const close=()=>{
    if(typeof panel.hidePopover==='function'){try{panel.hidePopover()}catch{panel.hidden=true}}
    else panel.hidden=true;
    trigger.setAttribute('aria-expanded','false');
    status.textContent='弹层已关闭，筛选条件没有提交。';
    trigger.focus();
  };
  trigger.addEventListener('click',()=>{if(isOpen())close();else open()});
  panel.addEventListener('toggle',(event)=>{
    const opened=event.newState==='open';
    trigger.setAttribute('aria-expanded',String(opened));
    status.textContent=opened?'弹层已打开：可设置筛选条件。':'弹层已关闭。';
  });
  panel.addEventListener('keydown',(event)=>{if(event.key==='Escape'){event.preventDefault();close()}});
  for(const button of panel.querySelectorAll('[data-role="close"]'))button.addEventListener('click',close);
  for(const button of panel.querySelectorAll('[data-role="apply"]'))button.addEventListener('click',()=>{
    status.textContent='筛选条件已应用（演示）。';close();
  });
})()`,
  }
}

function accordion(ctx:ComponentImplementationContext):ComponentImplementationPart {
  const status=ctx.id+'-status'
  return {
    body:`<div class="accordion">
  <details open>
    <summary>组件何时选用？</summary>
    <p>候选范围明确、用户能理解选项时，优先点选而不是让用户从零描述。</p>
  </details>
  <details>
    <summary>什么时候必须保留自填？</summary>
    <p>候选项无法覆盖真实任务，或用户需要补充上下文时；自填内容不能被下一次刷新覆盖。</p>
  </details>
  <details>
    <summary>修改旧答案后怎么处理？</summary>
    <p>保留旧值，标记受影响需求为“待复核”，在生成前重新确认。</p>
  </details>
</div>
${statusLine(status,'已展开 1 个分区。')}`,
    script:`(()=>{
  const details=[...document.querySelectorAll('.accordion details')];
  const status=document.getElementById('${status}');
  if(!status)return;
  for(const item of details)item.addEventListener('toggle',()=>{
    const open=details.filter(detail=>detail.open);
    status.textContent='已展开 '+open.length+' 个分区：'+open.map(detail=>detail.querySelector('summary').textContent).join('、')+'。';
  });
})()`,
  }
}

function drawer(ctx:ComponentImplementationContext):ComponentImplementationPart {
  const status=ctx.id+'-status',drawerId=ctx.id+'-drawer'
  return {
    body:`<button type="button" class="btn primary" data-role="open">打开筛选抽屉</button>
<dialog id="${drawerId}" class="drawer" aria-labelledby="${ctx.id}-drawer-title" aria-describedby="${ctx.id}-drawer-copy">
  <header class="drawer-head">
    <div><p class="card-kicker">项目知识</p><h2 id="${ctx.id}-drawer-title">筛选组件规范</h2></div>
    <button type="button" class="btn quiet" data-role="close" aria-label="关闭抽屉">关闭</button>
  </header>
  <p id="${ctx.id}-drawer-copy">抽屉从侧边打开，保留背后的项目上下文；Escape 关闭并还原焦点。</p>
  <fieldset class="choice-set">
    <legend>规范状态</legend>
    <label class="option"><input type="checkbox" checked>已确认</label>
    <label class="option"><input type="checkbox">待场景验证</label>
  </fieldset>
  <footer class="drawer-foot">
    <button type="button" class="btn secondary" data-role="close">取消</button>
    <button type="button" class="btn primary" data-role="apply">应用筛选</button>
  </footer>
</dialog>
${statusLine(status,'抽屉尚未打开。')}`,
    script:`(()=>{
  const drawer=document.getElementById('${drawerId}');
  const open=document.querySelector('[data-role="open"]');
  const status=document.getElementById('${status}');
  if(!drawer||!open||!status)return;
  open.addEventListener('click',()=>{if(!drawer.open)drawer.showModal();status.textContent='抽屉已打开。Escape 可关闭，焦点限制在抽屉内。'});
  drawer.addEventListener('close',()=>{status.textContent='抽屉已关闭，焦点回到触发按钮。';open.focus()});
  for(const button of drawer.querySelectorAll('[data-role="close"]'))button.addEventListener('click',()=>drawer.close('cancel'));
  const apply=drawer.querySelector('[data-role="apply"]');
  if(apply)apply.addEventListener('click',()=>{status.textContent='筛选已应用（演示）；关闭抽屉。';drawer.close('apply')});
  // 原生 dialog：Escape 由浏览器关闭，close 事件负责还原焦点。
})()`,
  }
}

export function disclosureImplementation(ctx:ComponentImplementationContext):ComponentImplementationPart|undefined {
  switch(ctx.id){
    case 'tabs':return tabs(ctx)
    case 'breadcrumb':return breadcrumb(ctx)
    case 'pagination':return pagination(ctx)
    case 'menu':return menu(ctx)
    case 'tooltip':return tooltip(ctx)
    case 'popover':return popover(ctx)
    case 'accordion':return accordion(ctx)
    case 'drawer':return drawer(ctx)
    default:return undefined
  }
}
