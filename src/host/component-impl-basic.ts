import type {ComponentImplementationContext,ComponentImplementationPart} from './component-impl-types.ts'
import {field,statusLine} from './component-impl-types.ts'

function button(ctx:ComponentImplementationContext):ComponentImplementationPart {
  const status=ctx.id+'-status'
  return {
    body:`<div class="button-row">
  <button type="button" class="btn primary" data-role="primary">保存需求</button>
  <button type="button" class="btn secondary" data-role="secondary">取消</button>
  <button type="button" class="btn quiet" disabled aria-describedby="${status}">审核中（不可重复提交）</button>
</div>
<p class="hint">主操作保持一个；执行中保留动作名称并防止重复提交。</p>
${statusLine(status,'尚未操作。选择“保存需求”演示提交状态。')}`,
    script:`(()=>{
  const primary=document.querySelector('[data-role="primary"]');
  const secondary=document.querySelector('[data-role="secondary"]');
  const status=document.getElementById('${status}');
  if(!primary||!secondary||!status)return;
  primary.addEventListener('click',()=>{
    primary.disabled=true;primary.setAttribute('aria-busy','true');primary.textContent='正在保存…';
    status.textContent='正在保存需求，按钮暂时禁用以防止重复提交。';
    setTimeout(()=>{
      primary.removeAttribute('aria-busy');primary.textContent='已保存';
      status.textContent='保存成功。主按钮保留动作名称，可以继续取消或返回编辑。';
    },700);
  });
  secondary.addEventListener('click',()=>{
    primary.disabled=false;primary.removeAttribute('aria-busy');primary.textContent='保存需求';
    status.textContent='已取消，尚未保存任何内容。';
  });
})()`,
  }
}

function input(ctx:ComponentImplementationContext):ComponentImplementationPart {
  const inputId=ctx.id+'-input',helpId=ctx.id+'-help',errorId=ctx.id+'-error',status=ctx.id+'-status'
  return {
    body:`${field(ctx,'项目名称',inputId,`<input id="${inputId}" name="projectName" type="text" maxlength="80" placeholder="例如：客户回访工作台" aria-describedby="${helpId} ${errorId}" aria-invalid="false" value="">`,`用于生成页面标题、导出文件名与需求上下文。`,helpId)}
<p class="hint" id="${helpId}">示例文字不是标签；标签始终可见。</p>
<p class="error" id="${errorId}" hidden>请填写项目名称；已输入的内容会保留，不会清空。</p>
<div class="button-row">${'<button type="button" class="btn primary" data-role="validate">检查输入</button>'}</div>
${statusLine(status,'尚未检查。输入后点击“检查输入”。')}`,
    script:`(()=>{
  const input=document.getElementById('${inputId}');
  const error=document.getElementById('${errorId}');
  const status=document.getElementById('${status}');
  const check=document.querySelector('[data-role="validate"]');
  if(!input||!error||!status||!check)return;
  const validate=()=>{
    const valid=Boolean(input.value.trim());
    input.setAttribute('aria-invalid',String(!valid));
    error.hidden=valid;
    status.textContent=valid?'名称有效：'+input.value.trim()+'。可以继续下一步。':'请填写项目名称。原因：名称为空或只有空格；原有输入会保留。';
  };
  check.addEventListener('click',validate);
  input.addEventListener('input',()=>{if(input.getAttribute('aria-invalid')==='true')validate()});
})()`,
  }
}

function choice(ctx:ComponentImplementationContext):ComponentImplementationPart {
  const name=ctx.id+'-scope',status=ctx.id+'-status'
  const option=(value:string,title:string,note:string,checked=false)=>`<label class="option"><input type="radio" name="${name}" value="${value}"${checked?' checked':''}><span class="option-copy"><strong>${title}</strong><small>${note}</small></span></label>`
  return {
    body:`<fieldset class="choice-set">
  <legend>本次交付重点（单选）</legend>
  ${option('ui','UI 设计图','先确认页面结构、视觉层次与状态。',true)}
  ${option('product','产品方案','先确认范围、流程与逐项验收。')}
  ${option('demo','交互 DEMO','先确认关键操作能否真实完成。')}
</fieldset>
<p class="hint">选择状态同时有文字和描边提示，不只依赖颜色。</p>
${statusLine(status,'当前选择：UI 设计图')}`,
    script:`(()=>{
  const status=document.getElementById('${status}');
  const inputs=[...document.querySelectorAll('input[name="${name}"]')];
  if(!status)return;
  for(const input of inputs)input.addEventListener('change',()=>{
    const label=input.closest('label');
    const title=label?label.querySelector('strong'):null;
    status.textContent='当前选择：'+(title?title.textContent:input.value)+'。提交前仍可修改。';
  });
})()`,
  }
}

function navigation(ctx:ComponentImplementationContext):ComponentImplementationPart {
  const status=ctx.id+'-status',steps=['选择参考','回答问题','核对需求','生成成果']
  return {
    body:`<nav aria-label="需求澄清步骤">
  <ol class="steps">
    ${steps.map((step,index)=>`<li><button type="button" class="step" data-step="${index}"${index===1?' aria-current="step"':''}><span class="step-index" aria-hidden="true">${index+1}</span><span>${step}</span></button></li>`).join('\n    ')}
  </ol>
</nav>
<p class="hint">允许回看已完成步骤；草稿会保留。</p>
${statusLine(status,'当前步骤：回答问题（第 2 / 4 步）')}`,
    script:`(()=>{
  const buttons=[...document.querySelectorAll('[data-step]')];
  const status=document.getElementById('${status}');
  if(!status)return;
  for(const button of buttons)button.addEventListener('click',()=>{
    for(const other of buttons)other.removeAttribute('aria-current');
    button.setAttribute('aria-current','step');
    const index=Number(button.dataset.step)+1;
    status.textContent='当前步骤：'+button.textContent.replace(/^[0-9]+/,'')+'（第 '+index+' / '+buttons.length+' 步）。切换不会丢失已填写草稿。';
  });
})()`,
  }
}

function card(ctx:ComponentImplementationContext):ComponentImplementationPart {
  const more=ctx.id+'-more',status=ctx.id+'-status'
  return {
    body:`<article class="knowledge-card" aria-labelledby="${ctx.id}-title">
  <p class="card-kicker">内置设计实践 · 待场景验证</p>
  <h2 id="${ctx.id}-title">选项式问答：先选择，再整理成需求</h2>
  <p>适用于候选范围明确、需要多轮澄清的界面任务；每批只问 1–3 个关键问题。</p>
  <div class="button-row">
    <button type="button" class="btn secondary" data-role="expand" aria-expanded="false" aria-controls="${more}">查看适用边界</button>
    <button type="button" class="btn primary" data-role="adopt">选入当前项目</button>
  </div>
  <div id="${more}" class="card-more" hidden>
    <p><strong>适用：</strong>候选可以点选，答案会影响后续页面与验收。</p>
    <p><strong>不适用：</strong>选项模糊、互相重叠，或用户还不知道目标时。</p>
  </div>
</article>
${statusLine(status,'尚未选入项目。展开不会修改当前项目。')}`,
    script:`(()=>{
  const more=document.getElementById('${more}');
  const expand=document.querySelector('[data-role="expand"]');
  const adopt=document.querySelector('[data-role="adopt"]');
  const status=document.getElementById('${status}');
  if(!more||!expand||!adopt||!status)return;
  expand.addEventListener('click',()=>{
    const open=expand.getAttribute('aria-expanded')!=='true';
    expand.setAttribute('aria-expanded',String(open));more.hidden=!open;
    status.textContent=open?'已展开适用边界。':'已收起适用边界。';
  });
  adopt.addEventListener('click',()=>{
    adopt.disabled=true;adopt.textContent='已选入（示例）';
    status.textContent='示例卡片已选入当前项目；真实选用会固定版本并写入项目知识。';
  });
})()`,
  }
}

function table(ctx:ComponentImplementationContext):ComponentImplementationPart {
  const status=ctx.id+'-status',filter=ctx.id+'-filter'
  const rows=[
    ['回答支持自己写一句','已确认','done'],
    ['修改旧答案后重新复核','待复核','pending'],
    ['提交前逐项核对验收条件','待确认','pending'],
    ['窄屏切换为有标签的条目','已确认','done'],
  ] as const
  return {
    body:`<div class="table-toolbar">
  <label for="${filter}">筛选状态</label>
  <select id="${filter}"><option value="all">全部需求</option><option value="pending">只看待复核 / 待确认</option><option value="done">只看已确认</option></select>
</div>
<table>
  <caption>需求矩阵（演示数据）</caption>
  <thead><tr><th scope="col">需求</th><th scope="col">状态</th></tr></thead>
  <tbody>${rows.map(row=>`<tr data-state="${row[2]}"><td>${row[0]}</td><td><span class="state state-${row[2]}">${row[1]}</span></td></tr>`).join('')}</tbody>
</table>
<p class="empty" id="${ctx.id}-empty" hidden>当前筛选没有结果。可以切回“全部需求”，这不是项目没有知识。</p>
${statusLine(status,'显示 4 条演示需求。')}`,
    script:`(()=>{
  const filter=document.getElementById('${filter}');
  const status=document.getElementById('${status}');
  const empty=document.getElementById('${ctx.id}-empty');
  const rows=[...document.querySelectorAll('tbody tr')];
  if(!filter||!status||!empty)return;
  filter.addEventListener('change',()=>{
    let visible=0;
    for(const row of rows){
      const show=filter.value==='all'||row.dataset.state===filter.value;
      row.hidden=!show;if(show)visible++;
    }
    empty.hidden=visible!==0;
    status.textContent=visible?'显示 '+visible+' 条演示需求。':'当前筛选没有结果；可切回“全部需求”。';
  });
})()`,
  }
}

function dialog(ctx:ComponentImplementationContext):ComponentImplementationPart {
  const status=ctx.id+'-status',dialogId=ctx.id+'-dialog'
  return {
    body:`<button type="button" class="btn primary" data-role="open">打开确认对话框</button>
<dialog id="${dialogId}" aria-labelledby="${ctx.id}-dialog-title" aria-describedby="${ctx.id}-dialog-copy">
  <h2 id="${ctx.id}-dialog-title">放弃未保存的回答？</h2>
  <p id="${ctx.id}-dialog-copy">本轮选项尚未提交，关闭后会丢失；取消会回到原来的编辑位置。</p>
  <form method="dialog" class="dialog-actions">
    <button type="button" class="btn secondary" data-role="cancel">继续编辑</button>
    <button type="submit" class="btn danger" value="discard">放弃回答</button>
  </form>
</dialog>
${statusLine(status,'对话框尚未打开。')}`,
    script:`(()=>{
  const dialog=document.getElementById('${dialogId}');
  const open=document.querySelector('[data-role="open"]');
  const status=document.getElementById('${status}');
  if(!dialog||!open||!status)return;
  open.addEventListener('click',()=>{if(!dialog.open)dialog.showModal();status.textContent='对话框已打开。Escape 可取消，焦点限制在对话框内。'});
  dialog.addEventListener('close',()=>{
    status.textContent=dialog.returnValue==='discard'?'已选择放弃回答，原编辑内容不会保存。':'已关闭对话框，回到编辑位置。';
    open.focus();
  });
  const cancel=dialog.querySelector('[data-role="cancel"]');
  if(cancel)cancel.addEventListener('click',()=>dialog.close('cancel'));
  const form=dialog.querySelector('form');
  if(form)form.addEventListener('submit',(event)=>{event.preventDefault();dialog.close('discard')});
})()`,
  }
}

function feedback(ctx:ComponentImplementationContext):ComponentImplementationPart {
  const status=ctx.id+'-status',alert=ctx.id+'-alert'
  return {
    body:`<div class="button-row">
  <button type="button" class="btn secondary" data-kind="success">保存结果</button>
  <button type="button" class="btn secondary" data-kind="error">失败说明</button>
  <button type="button" class="btn secondary" data-kind="review">待复核</button>
</div>
<div class="feedback feedback-success" id="${status}" role="status" aria-live="polite">
  <span aria-hidden="true">✓</span><span>需求已保存，可以继续生成。</span>
</div>
<div class="feedback feedback-danger" id="${alert}" role="alert" aria-live="assertive" hidden>
  <span aria-hidden="true">!</span><span>生成未完成。请检查模型连接后重试，原有需求不会丢失。</span>
</div>
<p class="hint">需要处理的问题持续展示，不自动几秒后消失；进度不伪造百分比。</p>`,
    script:`(()=>{
  const status=document.getElementById('${status}');
  const alert=document.getElementById('${alert}');
  const buttons=[...document.querySelectorAll('[data-kind]')];
  if(!status||!alert)return;
  const show=(kind)=>{
    status.hidden=kind==='error';
    alert.hidden=kind!=='error';
    if(kind==='success'){status.lastElementChild.textContent='需求已保存，可以继续生成。'}
    if(kind==='review'){status.hidden=false;alert.hidden=true;status.lastElementChild.textContent='旧答案已修改，有 3 条需求需要复核；请逐项确认后再生成。'}
  };
  for(const button of buttons)button.addEventListener('click',()=>show(button.dataset.kind));
})()`,
  }
}

function interview(ctx:ComponentImplementationContext):ComponentImplementationPart {
  const status=ctx.id+'-status'
  return {
    body:`<form class="interview" data-role="interview">
  <fieldset class="question-card">
    <legend>1. 这次最想先确认什么？</legend>
    <label class="option"><input type="radio" name="${ctx.id}-q1" value="视觉方向" checked><span class="option-copy"><strong>视觉方向</strong><small>先看页面层次与信息密度。</small></span></label>
    <label class="option"><input type="radio" name="${ctx.id}-q1" value="交互路径"><span class="option-copy"><strong>交互路径</strong><small>先看关键操作是否走得通。</small></span></label>
    <label class="option"><input type="radio" name="${ctx.id}-q1" value="验收条件"><span class="option-copy"><strong>验收条件</strong><small>先看怎样算完成、如何核对。</small></span></label>
  </fieldset>
  <fieldset class="question-card">
    <legend>2. 谁来验收这份设计？</legend>
    <label class="option"><input type="radio" name="${ctx.id}-q2" value="产品设计" checked><span class="option-copy"><strong>产品设计</strong><small>关注范围、结构和措辞。</small></span></label>
    <label class="option"><input type="radio" name="${ctx.id}-q2" value="研发"><span class="option-copy"><strong>研发</strong><small>关注可实现性和状态边界。</small></span></label>
    <label class="option"><input type="radio" name="${ctx.id}-q2" value="业务代表"><span class="option-copy"><strong>业务代表</strong><small>关注真实任务是否省事。</small></span></label>
  </fieldset>
  <div class="button-row"><button type="submit" class="btn primary">提交本轮回答</button></div>
</form>
${statusLine(status,'尚未提交。每题可独立修改；提交后会生成一条需求摘要。','status',' tabindex="-1"')}`,
    script:`(()=>{
  const form=document.querySelector('[data-role="interview"]');
  const status=document.getElementById('${status}');
  if(!form||!status)return;
  form.addEventListener('submit',(event)=>{
    event.preventDefault();
    const answers=[...form.querySelectorAll('input[type="radio"]:checked')].map(input=>input.value);
    status.textContent='已提交 2 题：'+answers.join('；')+'。修改旧答案后，受影响需求应标记为待复核。';
    status.focus();
  });
})()`,
  }
}

export function basicImplementation(ctx:ComponentImplementationContext):ComponentImplementationPart|undefined {
  switch(ctx.id){
    case 'button':return button(ctx)
    case 'input':return input(ctx)
    case 'choice':return choice(ctx)
    case 'navigation':return navigation(ctx)
    case 'card':return card(ctx)
    case 'table':return table(ctx)
    case 'dialog':return dialog(ctx)
    case 'feedback':return feedback(ctx)
    case 'interview':return interview(ctx)
    default:return undefined
  }
}
