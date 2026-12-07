import type {ComponentImplementationContext,ComponentImplementationPart} from './component-impl-types.ts'
import {field,statusLine} from './component-impl-types.ts'

function checkbox(ctx:ComponentImplementationContext):ComponentImplementationPart {
  const status=ctx.id+'-status'
  const options=[['inbox','站内提醒','有新回复时显示在工作台。',true],['email','邮件摘要','每天合并发送一次，不推送密码或凭据。',false],['weekly','每周回顾','周一汇总未处理的需求变化。',true]] as const
  return {
    body:`<fieldset class="choice-set">
  <legend>同步方式（可多选）</legend>
  <label class="option option-all"><input type="checkbox" data-role="all"><span class="option-copy"><strong>全选同步方式</strong><small>勾选后仍可单独取消某一项。</small></span></label>
  ${options.map(([value,title,note,checked])=>`<label class="option"><input type="checkbox" name="${ctx.id}-channel" value="${value}"${checked?' checked':''}><span class="option-copy"><strong>${title}</strong><small>${note}</small></span></label>`).join('\n  ')}
</fieldset>
<p class="hint">“全选”会显示已选、未选和部分选择（indeterminate）三种原生状态。</p>
${statusLine(status,'已选 2 项：站内提醒、每周回顾。')}`,
    script:`(()=>{
  const all=document.querySelector('[data-role="all"]');
  const boxes=[...document.querySelectorAll('input[name="${ctx.id}-channel"]')];
  const status=document.getElementById('${status}');
  if(!all||!status)return;
  const sync=()=>{
    const selected=boxes.filter(box=>box.checked);
    all.checked=selected.length===boxes.length;
    all.indeterminate=selected.length>0&&selected.length<boxes.length;
    status.textContent=selected.length?'已选 '+selected.length+' 项：'+selected.map(box=>box.parentElement.querySelector('strong').textContent).join('、')+'。':'尚未选择同步方式；保存前会提示补充。';
  };
  all.addEventListener('change',()=>{for(const box of boxes)box.checked=all.checked;sync()});
  for(const box of boxes)box.addEventListener('change',sync);
  sync();
})()`,
  }
}

function radio(ctx:ComponentImplementationContext):ComponentImplementationPart {
  const status=ctx.id+'-status'
  const options=[['daily','每天一次','适合处理节奏快、当天就能消化的变更。',true],['weekly','每周一次','适合汇总型知识，减少打断。',false],['manual','只在打开时','不主动提醒，自己决定何时查看。',false]] as const
  return {
    body:`<fieldset class="choice-set">
  <legend>提醒频率（单选）</legend>
  ${options.map(([value,title,note,checked])=>`<label class="option"><input type="radio" name="${ctx.id}-frequency" value="${value}"${checked?' checked':''}><span class="option-copy"><strong>${title}</strong><small>${note}</small></span></label>`).join('\n  ')}
</fieldset>
<p class="hint">同一组内只能选一个；使用原生方向键切换。</p>
${statusLine(status,'当前选择：每天一次')}`,
    script:`(()=>{
  const status=document.getElementById('${status}');
  const inputs=[...document.querySelectorAll('input[name="${ctx.id}-frequency"]')];
  if(!status)return;
  for(const input of inputs)input.addEventListener('change',()=>{
    const title=input.parentElement.querySelector('strong');
    status.textContent='当前选择：'+(title?title.textContent:input.value)+'。提交前仍可修改。';
  });
})()`,
  }
}

function switchPart(ctx:ComponentImplementationContext):ComponentImplementationPart {
  const status=ctx.id+'-status'
  return {
    body:`<div class="switch-row">
  <button type="button" class="switch" role="switch" aria-checked="false" aria-labelledby="${ctx.id}-switch-label" data-role="switch">
    <span class="switch-track" aria-hidden="true"><span class="switch-thumb"></span></span>
    <span id="${ctx.id}-switch-label" class="switch-label">自动保存草稿</span>
  </button>
  <p class="hint">按 Space 或 Enter 切换；开关状态有 aria-checked 和文字双重提示。</p>
</div>
${statusLine(status,'自动保存已关闭。')}`,
    script:`(()=>{
  const control=document.querySelector('[data-role="switch"]');
  const status=document.getElementById('${status}');
  if(!control||!status)return;
  control.addEventListener('click',()=>{
    const open=control.getAttribute('aria-checked')!=='true';
    control.setAttribute('aria-checked',String(open));
    status.textContent=open?'自动保存已开启：编辑中的草稿会保留。':'自动保存已关闭：离开前请手动保存。';
  });
})()`,
  }
}

function select(ctx:ComponentImplementationContext):ComponentImplementationPart {
  const selectId=ctx.id+'-select',status=ctx.id+'-status'
  return {
    body:`${field(ctx,'导出格式',selectId,`<select id="${selectId}"><option value="markdown">Markdown（推荐）</option><option value="json">JSON 数据</option><option value="pdf" disabled>PDF（稍后支持）</option></select>`,`只导出当前项目选用的组件规范，不包含凭据。`)}
${statusLine(status,'当前格式：Markdown（推荐）。')}`,
    script:`(()=>{
  const select=document.getElementById('${selectId}');
  const status=document.getElementById('${status}');
  if(!select||!status)return;
  select.addEventListener('change',()=>{
    const option=select.options[select.selectedIndex];
    status.textContent=option.disabled?'该格式暂不可用，请选择 Markdown 或 JSON。':'当前格式：'+option.textContent+'。';
  });
})()`,
  }
}

function combobox(ctx:ComponentImplementationContext):ComponentImplementationPart {
  const inputId=ctx.id+'-combo',listId=ctx.id+'-list',status=ctx.id+'-status',emptyId=ctx.id+'-empty'
  const options=[['customer','客户回访工作台','客服'],['knowledge','设计知识检索','知识库'],['review','验收证据核对','交付'],['content','内容排期看板','运营']] as const
  return {
    body:`${field(ctx,'选择项目模板',inputId,`<div class="combo"><input id="${inputId}" type="text" role="combobox" aria-expanded="false" aria-controls="${listId}" aria-autocomplete="list" autocomplete="off" placeholder="输入关键词筛选模板"><ul id="${listId}" role="listbox" aria-label="项目模板候选" hidden>${options.map(([value,title,group])=>`<li id="${ctx.id}-option-${value}" role="option" data-value="${title}" aria-selected="false"><strong>${title}</strong><small>${group}</small></li>`).join('')}</ul><p class="empty" id="${emptyId}" hidden>没有匹配模板，可以换一个词。</p></div>`,`输入后筛选，↑ ↓ 移动，Enter 选择，Escape 关闭。`)}
${statusLine(status,'尚未选择模板。输入“知识”试试。')}`,
    script:`(()=>{
  const input=document.getElementById('${inputId}');
  const list=document.getElementById('${listId}');
  const status=document.getElementById('${status}');
  const empty=document.getElementById('${emptyId}');
  if(!input||!list||!status||!empty)return;
  const options=[...list.querySelectorAll('[role="option"]')];
  const open=(show)=>{
    list.hidden=!show;input.setAttribute('aria-expanded',String(show));
    if(!show)input.removeAttribute('aria-activedescendant');
  };
  const setActive=(option)=>{
    for(const item of options)item.setAttribute('aria-selected',String(item===option));
    input.setAttribute('aria-activedescendant',option.id);
    option.scrollIntoView({block:'nearest'});
  };
  const filter=()=>{
    const query=input.value.trim().toLowerCase();
    let visible=0;
    for(const option of options){
      const show=!query||option.textContent.toLowerCase().includes(query);
      option.hidden=!show;if(show)visible++;
    }
    empty.hidden=visible!==0;
    if(visible)open(true);
    return options.filter(option=>!option.hidden);
  };
  const choose=(option)=>{
    input.value=option.dataset.value;
    status.textContent='已选择模板：'+option.dataset.value+'。列表已关闭，焦点仍在输入框。';
    open(false);
  };
  input.addEventListener('input',filter);
  input.addEventListener('focus',()=>{filter()});
  input.addEventListener('keydown',(event)=>{
    const visible=options.filter(option=>!option.hidden);
    if(event.key==='ArrowDown'||event.key==='ArrowUp'){
      event.preventDefault();
      if(list.hidden)open(true);
      if(!visible.length)return;
      let index=visible.findIndex(option=>option.id===input.getAttribute('aria-activedescendant'));
      if(index<0)index=event.key==='ArrowDown'?0:visible.length-1;
      else index=(index+(event.key==='ArrowDown'?1:-1)+visible.length)%visible.length;
      setActive(visible[index]);
    }else if(event.key==='Enter'){
      const active=options.find(option=>option.id===input.getAttribute('aria-activedescendant'));
      if(active){event.preventDefault();choose(active)}
    }else if(event.key==='Escape'){
      event.preventDefault();open(false);status.textContent='已关闭候选列表，保留当前输入。';
    }
  });
  list.addEventListener('mousedown',(event)=>{
    const option=event.target.closest('[role="option"]');
    if(!option)return;
    event.preventDefault();choose(option);
  });
})()`,
  }
}

function textarea(ctx:ComponentImplementationContext):ComponentImplementationPart {
  const textareaId=ctx.id+'-textarea',counter=ctx.id+'-counter',status=ctx.id+'-status'
  return {
    body:`${field(ctx,'验收说明',textareaId,`<textarea id="${textareaId}" rows="4" maxlength="120" placeholder="写一条可观察的验收结果">修改旧答案后，相关需求显示“待复核”，生成前逐项确认。</textarea><div class="counter-row"><output id="${counter}" for="${textareaId}">28 / 120</output><span class="hint">只统计本字段字符，不自动提交。</span></div>`,`最多 120 字；错误会保留输入。`)}
${statusLine(status,'已填写 28 / 120 字。')}`,
    script:`(()=>{
  const textarea=document.getElementById('${textareaId}');
  const counter=document.getElementById('${counter}');
  const status=document.getElementById('${status}');
  if(!textarea||!counter||!status)return;
  const sync=()=>{
    const length=textarea.value.length;
    counter.textContent=length+' / 120';
    status.textContent=length?'已填写 '+length+' / 120 字。':'验收说明为空；提交时会提示补充可观察结果。';
  };
  textarea.addEventListener('input',sync);sync();
})()`,
  }
}

function slider(ctx:ComponentImplementationContext):ComponentImplementationPart {
  const sliderId=ctx.id+'-slider',outputId=ctx.id+'-output',status=ctx.id+'-status'
  return {
    body:`${field(ctx,'界面密度',sliderId,`<div class="slider-row"><span class="hint">疏朗</span><input id="${sliderId}" type="range" min="0" max="100" step="5" value="40" aria-valuetext="40%" aria-describedby="${outputId}"><span class="hint">紧凑</span></div>`,`左右方向键每次调整 5；数值同时显示在输出区。`)}
<div class="output-row"><output id="${outputId}" for="${sliderId}">40%</output><span class="hint">仅调整本演示的视觉密度。</span></div>
${statusLine(status,'当前密度：40%。')}`,
    script:`(()=>{
  const slider=document.getElementById('${sliderId}');
  const output=document.getElementById('${outputId}');
  const status=document.getElementById('${status}');
  if(!slider||!output||!status)return;
  const sync=()=>{
    const value=slider.value;
    output.textContent=value+'%';
    slider.setAttribute('aria-valuetext',value+'%');
    status.textContent='当前密度：'+value+'%。左右方向键可继续调整。';
  };
  slider.addEventListener('input',sync);sync();
})()`,
  }
}

function datePicker(ctx:ComponentImplementationContext):ComponentImplementationPart {
  const dateId=ctx.id+'-date',status=ctx.id+'-status'
  return {
    body:`${field(ctx,'复核日期',dateId,`<div class="date-row"><input id="${dateId}" type="date" value="2026-01-15" min="2026-01-01" aria-describedby="${ctx.id}-date-help"><button type="button" class="btn secondary" data-role="check">核对日期</button></div>`,`使用浏览器原生日期选择器；日期改变不会自动提交。`)}
<p class="hint" id="${ctx.id}-date-help">示例：到期后提醒复核，不伪造已复核状态。</p>
${statusLine(status,'当前复核日期：2026-01-15。')}`,
    script:`(()=>{
  const input=document.getElementById('${dateId}');
  const status=document.getElementById('${status}');
  const check=document.querySelector('[data-role="check"]');
  if(!input||!status||!check)return;
  const sync=()=>{status.textContent='当前复核日期：'+(input.value||'未选择')+'。';};
  input.addEventListener('change',sync);
  check.addEventListener('click',()=>{
    status.textContent=input.value?'已核对日期格式：'+input.value+'。此演示不会创建真实复核任务。':'请选择日期后再核对。';
  });
})()`,
  }
}

function upload(ctx:ComponentImplementationContext):ComponentImplementationPart {
  const fileId=ctx.id+'-file',listId=ctx.id+'-files',status=ctx.id+'-status'
  return {
    body:`${field(ctx,'参考截图',fileId,`<input id="${fileId}" type="file" accept=".png,.jpg,.jpeg,.pdf" multiple aria-describedby="${status}">`,`选择后只在本地列出文件名和大小，不会上传，也不会读取文件内容。`)}
<ul class="file-list" id="${listId}" aria-label="已选择文件"></ul>
${statusLine(status,'尚未选择文件。所有文件都留在本机；未上传。')}`,
    script:`(()=>{
  const input=document.getElementById('${fileId}');
  const list=document.getElementById('${listId}');
  const status=document.getElementById('${status}');
  if(!input||!list||!status)return;
  input.addEventListener('change',()=>{
    const files=[...input.files];
    list.replaceChildren();
    for(const file of files){
      const item=document.createElement('li');
      item.textContent=file.name+' · '+Math.max(1,Math.round(file.size/1024))+' KB';
      list.append(item);
    }
    status.textContent=files.length?'已选择 '+files.length+' 个文件：'+files.map(file=>file.name).join('、')+'。仅预览文件名，未上传。':'尚未选择文件。所有文件都留在本机；未上传。';
  });
})()`,
  }
}

export function formImplementation(ctx:ComponentImplementationContext):ComponentImplementationPart|undefined {
  switch(ctx.id){
    case 'checkbox':return checkbox(ctx)
    case 'radio':return radio(ctx)
    case 'switch':return switchPart(ctx)
    case 'select':return select(ctx)
    case 'combobox':return combobox(ctx)
    case 'textarea':return textarea(ctx)
    case 'slider':return slider(ctx)
    case 'date-picker':return datePicker(ctx)
    case 'upload':return upload(ctx)
    default:return undefined
  }
}
