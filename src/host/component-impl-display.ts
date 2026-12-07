import type {ComponentImplementationContext,ComponentImplementationPart} from './component-impl-types.ts'
import {statusLine} from './component-impl-types.ts'

function badge(ctx:ComponentImplementationContext):ComponentImplementationPart {
  return {
    body:`<ul class="badge-list" aria-label="规范状态示例">
  <li><span class="badge badge-success" aria-label="状态：已确认">已确认</span><span>固定版本已进入项目知识，生成时锁定 hash。</span></li>
  <li><span class="badge badge-warning" aria-label="状态：待复核">待复核</span><span>需求原文变化，旧结论仍保留但不再自动采用。</span></li>
  <li><span class="badge badge-neutral" aria-label="状态：草稿">草稿</span><span>尚未选用，只出现在组件图谱。</span></li>
  <li><span class="badge badge-danger" aria-label="状态：不适用">不适用</span><span>与项目硬约束冲突，不进入本次生成。</span></li>
</ul>
<p class="hint">状态同时用文字、形状和 aria-label 表达，不只依赖颜色；徽标不是按钮。</p>`,
    script:``,
  }
}

function avatar(ctx:ComponentImplementationContext):ComponentImplementationPart {
  return {
    body:`<ul class="avatar-list" aria-label="项目协作者">
  <li><span class="avatar avatar-large" role="img" aria-label="陈雨的头像，缩写 CY"><span aria-hidden="true">CY</span><i class="presence presence-online" title="在线"></i></span><span><strong>陈雨</strong><small>产品设计 · 在线</small></span></li>
  <li><span class="avatar" role="img" aria-label="林舟的头像，缩写 LZ"><span aria-hidden="true">LZ</span><i class="presence presence-away" title="暂离"></i></span><span><strong>林舟</strong><small>前端实现 · 暂离</small></span></li>
  <li><span class="avatar avatar-small" role="img" aria-label="周晴的头像，缩写 ZQ"><span aria-hidden="true">ZQ</span></span><span><strong>周晴</strong><small>业务验收</small></span></li>
</ul>
<p class="hint">没有外链图片；缩写只是头像的可见内容，完整姓名仍在旁边可读。</p>`,
    script:``,
  }
}

function progress(ctx:ComponentImplementationContext):ComponentImplementationPart {
  const status=ctx.id+'-status',progressId=ctx.id+'-progress'
  return {
    body:`<div class="progress-block">
  <div class="progress-head"><label for="${progressId}">需求核对进度（示例）</label><strong>64%</strong></div>
  <progress id="${progressId}" max="100" value="64" aria-valuetext="示例：64%">64%</progress>
  <p class="hint">示例数据，只演示进度外观；不启动计时器，不伪造真实任务。</p>
</div>
<progress max="100" aria-label="等待数据时的示例进度">等待数据</progress>
<div class="button-row"><button type="button" class="btn secondary" data-role="toggle">切换为等待数据</button></div>
${statusLine(status,'当前为示例进度 64%；不是真实任务进度。')}`,
    script:`(()=>{
  const progress=document.getElementById('${progressId}');
  const status=document.getElementById('${status}');
  const toggle=document.querySelector('[data-role="toggle"]');
  if(!progress||!status||!toggle)return;
  let determinate=true;
  toggle.addEventListener('click',()=>{
    determinate=!determinate;
    if(determinate){progress.setAttribute('value','64');progress.textContent='64%';status.textContent='当前为示例进度 64%；不是真实任务进度。'}
    else {progress.removeAttribute('value');progress.textContent='等待数据';status.textContent='当前为不确定进度：等待真实任务数据，不猜测百分比。'}
  });
})()`,
  }
}

function skeleton(ctx:ComponentImplementationContext):ComponentImplementationPart {
  const status=ctx.id+'-status',contentId=ctx.id+'-content'
  return {
    body:`<div class="skeleton" aria-hidden="true">
  <div class="skeleton-line skeleton-title"></div>
  <div class="skeleton-line"></div>
  <div class="skeleton-line skeleton-short"></div>
  <div class="skeleton-block"></div>
</div>
<div class="skeleton-content" id="${contentId}" hidden>
  <h2>设计知识已加载</h2>
  <p>按钮规范 v1：固定版本参与生成；尺寸与适用边界需结合场景核对。</p>
</div>
<p class="hint">骨架屏只表示“内容尚未出现”，不模拟百分比或预计完成时间。</p>
<div class="button-row"><button type="button" class="btn secondary" data-role="load">切换为已加载示例</button></div>
${statusLine(status,'内容还在加载的视觉占位，不模拟真实进度。')}`,
    script:`(()=>{
  const skeleton=document.querySelector('.skeleton');
  const content=document.getElementById('${contentId}');
  const status=document.getElementById('${status}');
  const load=document.querySelector('[data-role="load"]');
  if(!skeleton||!content||!status||!load)return;
  let loaded=false;
  load.addEventListener('click',()=>{
    loaded=!loaded;
    skeleton.hidden=loaded;content.hidden=!loaded;
    load.textContent=loaded?'恢复加载占位':'切换为已加载示例';
    status.textContent=loaded?'已显示加载完成示例；这不是真实网络加载。':'内容还在加载的视觉占位，不模拟真实进度。';
  });
})()`,
  }
}

function emptyState(ctx:ComponentImplementationContext):ComponentImplementationPart {
  const status=ctx.id+'-status'
  return {
    body:`<section class="empty-state" aria-labelledby="${ctx.id}-empty-title">
  <div class="empty-mark" aria-hidden="true">◇</div>
  <h2 id="${ctx.id}-empty-title">还没有选入组件</h2>
  <p>先从组件图谱选一个固定版本；选入后会出现在项目知识中，并参与后续需求与生成。</p>
  <div class="button-row">
    <button type="button" class="btn primary" data-role="browse">去组件图谱</button>
    <button type="button" class="btn secondary" data-role="clear">清除筛选</button>
  </div>
</section>
${statusLine(status,'当前项目还没有选入组件。')}`,
    script:`(()=>{
  const status=document.getElementById('${status}');
  const browse=document.querySelector('[data-role="browse"]');
  const clear=document.querySelector('[data-role="clear"]');
  if(!status||!browse||!clear)return;
  browse.addEventListener('click',()=>{status.textContent='已定位到组件图谱入口（演示）；真实页面会切换视图。'});
  clear.addEventListener('click',()=>{status.textContent='筛选已清除（演示）；空状态不会伪装成有数据。'});
})()`,
  }
}

function tree(ctx:ComponentImplementationContext):ComponentImplementationPart {
  const status=ctx.id+'-status',treeId=ctx.id+'-tree'
  return {
    body:`<ul class="tree" id="${treeId}" role="tree" aria-label="设计规范目录">
  <li role="treeitem" aria-expanded="true" tabindex="0" data-key="basics">
    <span class="tree-label">基础规范</span>
    <ul role="group" class="tree-group">
      <li role="treeitem" tabindex="-1" data-key="color">颜色与对比度</li>
      <li role="treeitem" tabindex="-1" data-key="type">字号与行高</li>
    </ul>
  </li>
  <li role="treeitem" aria-expanded="false" tabindex="-1" data-key="components">
    <span class="tree-label">组件规范</span>
    <ul role="group" class="tree-group" hidden>
      <li role="treeitem" tabindex="-1" data-key="button">按钮</li>
      <li role="treeitem" tabindex="-1" data-key="combobox">组合框</li>
      <li role="treeitem" tabindex="-1" data-key="tree">树形目录</li>
    </ul>
  </li>
  <li role="treeitem" tabindex="-1" data-key="delivery">交付门槛</li>
</ul>
<p class="hint">← → 展开或收起，↑ ↓ 在当前可见节点间移动；节点状态使用 aria-expanded。</p>
${statusLine(status,'基础规范已展开；组件规范已收起。')}`,
    script:`(()=>{
  const tree=document.getElementById('${treeId}');
  const status=document.getElementById('${status}');
  if(!tree||!status)return;
  const items=[...tree.querySelectorAll('[role="treeitem"]')];
  const visible=()=>items.filter(item=>{
    let node=item;
    while(node&&node!==tree){if(node.hidden)return false;node=node.parentElement}
    return true;
  });
  const label=(item)=>{const own=item.querySelector(':scope > .tree-label');return own?own.textContent:item.textContent.trim()};
  const group=(item)=>item.querySelector(':scope > .tree-group');
  const setOpen=(item,open)=>{
    if(!group(item))return;
    item.setAttribute('aria-expanded',String(open));
    group(item).hidden=!open;
    status.textContent=label(item)+(open?'已展开':'已收起')+'。';
  };
  const focusItem=(item)=>{for(const other of items)other.tabIndex=other===item?0:-1;item.focus()};
  for(const item of items){
    item.addEventListener('click',(event)=>{
      const clicked=event.target.closest('[role="treeitem"]');
      if(clicked!==item)return;
      if(group(item))setOpen(item,item.getAttribute('aria-expanded')!=='true');
      else status.textContent='已定位叶子节点：'+label(item)+'。';
    });
    item.addEventListener('keydown',(event)=>{
      const openItems=visible(),index=openItems.indexOf(item);
      if(event.key==='ArrowRight'){
        event.preventDefault();
        if(group(item)&&item.getAttribute('aria-expanded')!=='true')setOpen(item,true);
        else{const first=item.querySelector('[role="treeitem"]');if(first)focusItem(first)}
      }else if(event.key==='ArrowLeft'){
        event.preventDefault();
        if(group(item)&&item.getAttribute('aria-expanded')==='true')setOpen(item,false);
        else{const parent=item.parentElement.closest('[role="treeitem"]');if(parent)focusItem(parent)}
      }else if(event.key==='ArrowDown'){
        event.preventDefault();const next=openItems[(index+1)%openItems.length];if(next)focusItem(next);
      }else if(event.key==='ArrowUp'){
        event.preventDefault();const next=openItems[(index-1+openItems.length)%openItems.length];if(next)focusItem(next);
      }else if(event.key==='Home'){
        event.preventDefault();focusItem(openItems[0]);
      }else if(event.key==='End'){
        event.preventDefault();focusItem(openItems[openItems.length-1]);
      }else if(event.key==='Enter'||event.key===' '){
        event.preventDefault();
        if(group(item))setOpen(item,item.getAttribute('aria-expanded')!=='true');
        else status.textContent='已定位叶子节点：'+label(item)+'。';
      }
    });
  }
})()`,
  }
}

export function displayImplementation(ctx:ComponentImplementationContext):ComponentImplementationPart|undefined {
  switch(ctx.id){
    case 'badge':return badge(ctx)
    case 'avatar':return avatar(ctx)
    case 'progress':return progress(ctx)
    case 'skeleton':return skeleton(ctx)
    case 'empty-state':return emptyState(ctx)
    case 'tree':return tree(ctx)
    default:return undefined
  }
}
