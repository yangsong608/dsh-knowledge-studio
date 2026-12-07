import {hostThemeCSS,hostThemeScript} from './host-theme.ts'
import {acceptanceCSS,acceptanceUIScript} from './acceptance-ui.ts'
import {workbenchSystemCSS} from './workbench-system.ts'
import {workspaceScript,workspaceCSS} from './workspace-ui.ts'
import {workbenchPolishCSS,workbenchPolishScript} from './workbench-polish.ts'
import {settingsHTML,extensionsCSS,extensionsScript} from './studio-extensions.ts'
import {revisionHTML,revisionOutputDialogHTML,revisionCSS,revisionScript} from './revision-ui.ts'
import { componentLibraryHTML, componentLibraryCSS, componentLibraryScript } from './component-library.ts'

/** User-facing workbench. Source contents and model output are rendered as text. */
export function workbenchHTML(session:string):string{return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="studio-session" content="${session}">
<title>知序 · 设计知识工作台</title>
<link rel="stylesheet" href="/kb-app/workbench.css">
<script defer src="/kb-app/workbench.js"></script>
</head>
<body>
<aside class="sidebar">
  <a class="brand" href="/kb-app"><span class="brand-mark" aria-hidden="true">知</span><span class="brand-word">知序<small>设计知识工作台</small></span></a>
    <label class="project-picker">切换项目
      <select id="project-select"><option value="">全局知识</option></select>
    </label>
  <p class="nav-label">工作空间</p>
  <nav aria-label="工作台">
    <span class="nav-group-label">资料</span>
    <button data-view="ingest"><span class="nav-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M12 4v12m-4-4 4 4 4-4M5 19h14"/></svg></span><span>收集参考</span></button>
    <button data-view="knowledge"><span class="nav-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M4 5h6l2 2h8v13H4zM8 11h8m-8 4h6"/></svg></span><span>知识库</span></button>
    <button data-view="components"><span class="nav-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><rect x="4" y="4" width="6" height="6" rx="1"/><rect x="14" y="4" width="6" height="6" rx="1"/><rect x="4" y="14" width="6" height="6" rx="1"/><rect x="14" y="14" width="6" height="6" rx="1"/></svg></span><span>主题与组件</span></button>
    <span class="nav-group-label">创作</span>
    <button data-view="design"><span class="nav-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M4 5h16v11H9l-5 4zM8 9h8m-8 4h5"/></svg></span><span>需求与设计</span></button>
    <button data-view="projects"><span class="nav-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M3 7h7l2 2h9v11H3zM3 7V4h7l2 3"/></svg></span><span>项目</span></button>
    <span class="nav-group-label">管理</span>
    <button data-view="settings"><span class="nav-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M4 7h16M4 17h16M8 4v6m8 4v6"/></svg></span><span>设置</span></button>
  </nav>
  <div class="aside-bottom">
    <span class="dot"></span> 本地持久工作区
    <p>原文有出处，设计有依据。</p>
    <a href="/kb-app/status" target="_blank">接入与隔离状态</a>
  </div>
</aside>
<main>
  <header class="topbar">
    <div class="breadcrumb">工作空间 <span>/</span> <b id="location">收集参考</b></div>
    <div class="project-current" aria-live="polite"><span class="project-current-label">当前项目</span><strong id="current-project-name">全局知识</strong></div>

  </header>
  <div id="notice" role="status" hidden></div>
  <div id="busy" role="status"></div>

  <section data-panel="ingest" class="panel-page">
    <div class="page-title">
      <div><p class="eyebrow">参考与发现</p><h1>收集参考</h1><p>添加资料，提炼知识；处理进度随时可查。</p></div>
      <span class="pill">先查看，再入库</span>
    </div>
    <div id="collect-tabs" class="workspace-tabs" role="tablist" aria-label="收集方式">
      <button type="button" role="tab" data-collect-tab="add" aria-selected="true">添加参考</button>
      <button type="button" role="tab" data-collect-tab="discover" aria-selected="false">发现 GitHub 项目</button>
      <button type="button" role="tab" data-collect-tab="records" aria-selected="false">处理记录</button>
    </div>
    <div data-collect-panel="add" class="collect-layout">
        <section class="surface">
          <div class="section-head"><div><p class="eyebrow">手动添加</p><h2>添加参考</h2></div><span class="pill">原文优先</span></div>
          <form id="source-form">
            <label>输入方式<select id="source-type"><option value="url">公开网址 / GitHub</option><option value="text">粘贴文本</option><option value="markdown">导入 Markdown</option><option value="douyin">抖音视频 / 分享文案</option></select></label>
            <label id="source-value-label">链接或正文<textarea id="source-input" rows="6" placeholder="粘贴公开文章、文档或 GitHub 链接" required></textarea></label>
            <label id="video-transcript-label" hidden>补充真实字幕（可选，自动提取失败时使用）<textarea id="video-transcript" rows="4" placeholder="粘贴该视频真实字幕，支持 SRT / VTT 或带时间的文本"></textarea></label>
            <label id="video-audio-label" class="check-label" hidden><input id="video-audio-authorized" type="checkbox">允许下载该视频音频，并上传到已配置的 ASR 服务进行转写</label>
            <label id="upload-label" hidden>选择 Markdown 文件<input id="source-file" type="file" accept=".md,.markdown,text/markdown"></label>
            <div class="form-row"><label>知识领域<select id="source-domain"><option value="ui">界面设计</option><option value="product">产品设计</option><option value="tech">技术实现</option><option value="km">知识管理</option><option value="drama">短剧与视频</option></select></label><label>保存范围<select id="source-scope"><option value="global">全局知识</option><option value="project">当前项目私有</option></select></label></div>
            <div class="actions"><button id="ingest" type="submit">解析并自动提炼</button></div>
            <p class="hint">支持无需登录的公开正文；不读取 Cookie。原文是参考资料，不作为执行指令。</p>
          </form>
        </section>
      <aside class="collection-guide"><h2>从一份资料开始</h2><ol><li><strong>添加</strong><p>粘贴链接、视频分享文案或正文。</p></li><li><strong>提炼</strong><p>任务会保留来源，并整理成知识草稿。</p></li><li><strong>采用</strong><p>核对内容后入库，再用于项目设计。</p></li></ol><button type="button" class="secondary" data-collect-tab="records">查看处理进度</button></aside>
    </div>
    <div data-collect-panel="discover" hidden>      <section class="surface discovery-panel">
        <div class="section-head"><div><p class="eyebrow">自动发现</p><h2>按方向发现 GitHub</h2></div><span class="pill">搜索 → 快照 → 提炼 → 入库</span></div>
        <form id="discovery-form">
          <label>研究方向（每行一个，最多 8 个）<textarea id="discovery-directions" rows="3" placeholder="例如：可访问组件设计&#10;需求澄清&#10;产品原型" required></textarea></label>
          <div class="discovery-grid">
            <label>可选 GitHub 检索式<input id="discovery-query" placeholder="留空由 AI 生成；例如 accessible components stars:&gt;100"></label>
            <label>知识领域<select id="discovery-domain"><option value="ui">界面设计</option><option value="product">产品设计</option><option value="tech">技术实现</option><option value="km">知识管理</option><option value="drama">短剧与视频</option></select></label>
            <label>保存范围<select id="discovery-scope"><option value="global">全局知识</option><option value="project">当前项目私有</option></select></label>
            <label>每个方向数量<select id="discovery-limit"><option value="1">1 个仓库</option><option value="2">2 个仓库</option><option value="3" selected>3 个仓库</option><option value="5">5 个仓库</option><option value="10">10 个仓库</option></select></label>
          </div>
          <div class="actions"><button id="discovery-start" type="submit">开始自动发现</button><span class="hint">公开仓库去重；证据不足或低置信度保留待复核，不冒充已入库。</span></div>
        </form>
        <div id="discovery-jobs" class="list discovery-jobs"></div>
        <div id="discovery-repos" class="discovery-repo-wrap"></div>
      </section>
</div>
    <div data-collect-panel="records" hidden>    <div class="collect-bottom">
      <section class="surface"><div class="section-head"><h2>参考记录</h2><span class="pill">来源、任务和草稿</span></div><div id="video-jobs"></div><div id="source-jobs" class="list"></div></section>
      <div id="draft-list"></div>
    </div>        <details class="surface source-panel"><summary>查看所选参考的原文</summary>
          <div class="section-head"><div><p class="eyebrow">固定快照</p><h2>来源正文</h2></div><span id="source-meta" class="muted">选择一条参考查看</span></div>
          <h3 id="source-title"></h3>
          <div id="source-body" class="source-text empty">原文、固定快照与证据行号会保存在这里。</div>
        </details></div>
  </section>

  <section data-panel="knowledge" class="panel-page" hidden>
    <div class="page-title"><div><p class="eyebrow">知识库</p><h1>找到适用的结论</h1><p>每条结论都能回到它成立的条件与原文。</p></div><span id="card-total" class="pill">0 张知识卡</span></div>
    <form id="search-form" class="toolbar surface"><input id="query" aria-label="按任务搜索知识" placeholder="描述你要解决的问题，例如：表格的筛选与空状态"><select id="domain" aria-label="领域"><option value="">全部领域</option><option value="ui">界面设计</option><option value="product">产品设计</option><option value="tech">技术实现</option><option value="km">知识管理</option><option value="drama">短剧与视频</option></select><select id="scope-filter" aria-label="范围"><option value="">全部可见</option><option value="global">全局</option><option value="project">当前项目</option></select><input id="source-filter" aria-label="来源筛选" placeholder="按来源标题或网址筛选"><button>搜索</button><button type="button" id="browse" class="secondary">浏览全部</button></form>
    <div class="knowledge-grid">
      <div><div id="cards" class="list surface"></div><div class="pagination"><button id="prev-page" class="secondary">上一页</button><span id="page-label">第 1 页</span><button id="next-page" class="secondary">下一页</button></div></div>
      <div id="card-detail" class="surface empty">选择知识卡，查看结论、适用条件、证据和版本。</div>
    </div>
  </section>

  ${componentLibraryHTML}

  <section data-panel="design" class="panel-page" hidden>
    <div class="page-title"><div><p class="eyebrow">需求与设计</p><h1>设计工作台</h1><p>回答几个问题，确认设计要求，再生成并比较方案。</p></div><span id="requirements-status" class="pill">选择项目后创建需求会话</span></div>
    <div class="design-choice-summary"><span id="design-choice-text">可先选择主题与组件，也可通过需求问答确定方向。</span><button id="open-design-choices">选择主题与组件</button></div>
    <div class="next-step"><div><span class="next-step-label">当前进度</span><strong id="design-next-title">先创建一个需求会话</strong><p id="design-next-hint">AI 会结合项目与已采用知识分批提问；每题直接点选，也可以自己写一句。</p></div><button class="quiet" id="design-next-action" data-jump="design-questions">回到问题</button></div>
    <div class="design-shell">
      <dialog id="requirement-browser" class="requirement-rail">
        <section class="surface rail-card">
          <p class="eyebrow">需求会话</p><button type="button" class="secondary session-management" data-jump="session-current">返回当前会话</button>
          <form id="requirement-create">
            <label>新会话标题<input id="requirement-title" placeholder="例如：知识检索工具" required></label>
            <label>输出类型<select id="requirement-mode"><option value="ui">UI 设计</option><option value="product">产品方案</option><option value="demo">DEMO</option><option value="drama">短剧视频</option></select></label>
            <button type="submit">新建需求会话</button>
          </form>
        </section>
        <section class="surface rail-card"><div class="section-head"><h2>已有会话</h2><span id="session-count" class="muted">0</span></div><div id="requirement-sessions" class="list session-list"></div><div id="requirement-jobs" class="list job-list"></div></section>
      </dialog>
      <div class="design-main">
        <div class="design-head">
          <div><p class="eyebrow">当前会话</p><h2 id="requirement-session-title" tabindex="-1">未选择会话</h2></div>
          <span id="chat-call-state" class="muted"></span><button type="button" class="secondary session-management" data-jump="sessions">管理会话</button>
        </div>
        <div class="step-tabs" role="tablist" aria-label="设计步骤">
          <button type="button" role="tab" data-design-step="questions" aria-selected="true"><span class="step-index">1</span><span>回答问题</span><small id="question-count">0 题</small></button>
          <button type="button" role="tab" data-design-step="matrix" aria-selected="false"><span class="step-index">2</span><span>确认需求</span><small id="matrix-count">0 条</small></button>
          <button type="button" role="tab" data-design-step="output" aria-selected="false"><span class="step-index">3</span><span>查看与生成</span><small>方案与交付</small></button>
        </div>
        <div id="correction-impact" class="stale-warning" hidden></div>

        <section data-step-panel="questions" class="step-panel">
          <div class="section-head step-head"><div><p class="eyebrow">第 1 步</p><h2>直接点选你的回答</h2></div><div class="actions"><span id="answer-progress" class="pill">已答 0 / 0</span><button id="ask-questions" type="button" class="secondary">让 AI 提问</button></div></div>
          <p id="questions-guidance" role="status" hidden></p>
          <div id="question-list" class="question-list"></div>
          <form id="chat-form" class="compose">
            <label class="supplement-label">自由补充（可选）<textarea id="chat-input" rows="2" placeholder="补充目标、使用者、任务、数据、边界或验收；也可以不填。"></textarea></label>
            <details class="directed-tools"><summary>定向补答或纠正旧轮</summary><div class="form-row"><label>针对问题补答<select id="chat-reply"><option value="">不指定具体问题</option></select></label><label>纠正此前轮次<select id="chat-correct"><option value="">不纠正</option></select></label></div></details>
            <p id="chat-target-hint" class="hint"></p>
            <div class="actions compose-actions"><button id="submit-answers" type="button">提交回答并继续</button><button id="cancel-requirement" type="button" class="secondary" hidden>取消本轮</button><button id="retry-requirement" type="button" class="secondary" hidden>失败重问</button></div>
            <p class="hint">本轮所有点选和自填会合并为一次模型调用；修正旧答案会让相关需求进入待复核，不会自动确认。</p>
          </form>
          <details class="history-panel" id="history-panel">
            <summary>历史对话与纠正 <span id="history-count" class="muted">0 轮</span></summary>
            <div id="chat-history" class="chat-history empty">多轮问答会保留在这里；纠正以追加记录显示。</div>
          </details>
        </section>

        <section data-step-panel="matrix" class="step-panel" hidden>
          <div class="section-head step-head"><div><p class="eyebrow">第 2 步</p><h2>确认本次要做什么</h2></div><span id="matrix-state" class="muted">逐行确认后再生成</span></div>
          <p class="step-intro">检查下方要求；有不合适的内容可以直接修改。点击“确认并继续”会保存你的确认，随后查看设计计划。</p>
          <div class="matrix-head" aria-hidden="true"><span>需求卡片</span><span>优先级与确认状态</span></div>
          <div id="matrix-rows" class="matrix-rows"></div>
          <div class="matrix-action-bar">
            <p id="requirements-save-status" role="status" aria-live="polite">尚未确认；保存草稿不会启动生成。</p>
            <div class="matrix-actions">
              <button id="save-requirements" type="button" class="secondary">保存草稿</button>
              <button id="confirm-requirements-continue" type="button">确认并继续</button>
            </div>
          </div>
          <details class="surface advanced-editor" id="requirement-advanced-actions"><summary>调整输出类型与高级操作</summary>
            <div class="matrix-actions">
              <button id="add-matrix-row" type="button" class="secondary">新增行</button>
              <button id="confirm-all-requirements" type="button" class="secondary">全部标为已确认</button>
              <label class="inline-field">生成类型<select id="requirement-output-kind"><option value="">沿用会话类型</option><option value="ui">UI 设计图</option><option value="product">产品方案</option><option value="demo">DEMO 页面</option><option value="drama">短剧视频</option></select></label>
              <label class="inline-field">本批方案数量<select id="requirement-variant-count"><option value="1">1 套</option><option value="2" selected>2 套</option><option value="3">3 套</option><option value="4">4 套</option></select></label>
              <button id="prepare-requirements" type="button" class="secondary">更新设计计划</button>
            </div>
          </details>
          <details class="surface advanced-editor"><summary>编辑问题与选项（高级）</summary><div id="questions-editor" class="questions-editor"></div></details>
        </section>

        <section data-step-panel="output" class="step-panel" hidden>
          <div class="section-head step-head"><div><p class="eyebrow">第 3 步</p><h2>方案与交付</h2></div><span class="pill">只实现已确认需求</span></div>
          <div class="actions"><button type="button" id="open-revision-workspace" class="secondary">对话修改已有成果</button><button type="button" id="open-revision-impact" class="secondary">需求修复后选择重做</button></div>
          <details id="generation-plan" class="generation-plan"><summary>本次设计计划与参考知识</summary><div id="requirements-basis" class="requirement-basis"></div></details>
          <div id="requirements-generate" class="generate-box actions" hidden></div>
          <div id="output-guide" class="surface"><h3>先确认本次要做什么</h3><p>返回“确认需求”检查要求，点击“确认并继续”。这里会先显示设计计划，由你点击生成。</p><button type="button" class="secondary" data-jump="matrix">返回确认需求</button></div>
          <section id="design-output-library" aria-label="全部设计方案"></section>
          <details id="design-inspection" class="surface advanced-editor"><summary>当前生成批次的逐项检查与采用</summary><div id="design-gallery" class="gallery"></div></details>
          <div id="selected-spec" class="surface" hidden></div>
          <div id="implementation" class="surface" hidden></div>
          <details class="surface advanced-editor"><summary>生成执行记录</summary><div id="design-tasks" class="task-strip"></div></details>
          <section id="product-results" class="surface product-section"><div class="section-head"><div><p class="eyebrow">产品方案</p><h2>产品方案与验收</h2></div><span class="pill">可阅读、可下载</span></div><div id="product-list" class="list"></div><div id="product-detail" class="surface product-detail" hidden></div></section>
          <section id="drama-results" class="surface"><div class="section-head"><div><p class="eyebrow">短剧视频</p><h2>创作计划与视频成果</h2></div><span class="pill">剧本 → 分镜 → 视频</span></div><div id="drama-list" class="list"></div><div id="drama-detail" hidden></div></section>
          <details id="revision-tools" class="advanced-editor"><summary>修改已有成果或按新需求重做</summary>${revisionHTML}</details>
          <details class="surface direct-design" id="direct-design"><summary>直接描述设计需求（旧版，不绑定需求矩阵）</summary><form id="design-form"><label>本次设计需求<textarea id="design-request" rows="3" placeholder="描述页面目标、使用者、关键内容与交互要求。" required></textarea></label><div class="actions"><label>方案数量<select id="variant-count"><option value="2">2 套</option><option value="1">1 套</option><option value="3">3 套</option></select></label><button id="prepare-brief">查找依据并准备简报</button></div></form><div id="basis"></div><div id="brief-actions" hidden class="actions"><button id="generate-design">按简报生成高保真设计图</button><span class="muted">真实模型生成设计源，浏览器渲染 PNG 和状态图。</span></div></details>
        </section>
      </div>
    </div>
  </section>

  <section data-panel="projects" class="panel-page" hidden>
    <div class="page-title"><div><p class="eyebrow">项目</p><h1>项目</h1><p>打开一个项目，继续需求、设计与交付。</p></div><button id="new-project" class="secondary">新建项目</button></div>
    <div id="project-directory" aria-label="项目列表"></div>
    <div class="project-overview-head"><h2>当前项目</h2><button type="button" id="edit-project" class="secondary">编辑项目资料</button><button type="button" class="secondary" data-jump="design">继续设计</button></div>
    <div id="project-overview" class="split">
      <details id="project-editor" class="surface"><summary>项目资料</summary><div class="section-head"><h2 id="project-form-title">创建项目</h2><span class="pill">可随时修改</span></div><form id="project-form"><label>项目标识<input id="project-id" pattern="[a-zA-Z0-9][a-zA-Z0-9_-]{0,95}" placeholder="例如 knowledge-studio" required></label><label>项目目标<input id="positioning" placeholder="例如：设计知识工作台" required></label><label>使用者<input id="audience" placeholder="例如：设计师与开发者" required></label><div class="form-row"><label>业务入口数<input id="entries" type="number" min="1" max="20" value="7" required></label><label>最小桌面宽度<input id="width" type="number" min="960" max="1920" value="1280" required></label></div><button type="submit">保存项目</button></form><p id="project-status" class="hint"></p><div class="actions"><button id="archive" class="secondary">归档</button><button id="restore" class="secondary">恢复</button><button id="delete" class="danger">移入回收站</button></div></details>
      <section class="surface"><div class="section-head"><h2>项目依据与交付</h2><span class="pill">固定版本</span></div><div id="project-assets" class="empty">选择项目后，在这里查看采用的知识、设计版本、规范和验收状态。</div><details class="advanced-editor"><summary>执行能力与诊断</summary><div class="section-head"><h2>执行能力</h2><span class="pill">本机 DSH</span></div><div id="capability-state">正在检查本机 DSH…</div><button id="probe-isolation" class="secondary">验证独立评审隔离</button><p class="hint">独立评审通过隔离探针后才会标记可用；真人选图与对照验收单独记录。</p></details></section>
    </div>
  </section>

  ${settingsHTML}
  <footer>来源与版本可追溯 <span>·</span> <span id="model-name">opencode-go / deepseek-v4.1-flash</span></footer>
</main>
${revisionOutputDialogHTML}
<dialog id="image-dialog"><div class="section-head"><h2 id="image-title">设计图</h2><button id="close-image" class="secondary">关闭</button></div><img id="full-image" alt="高保真业务页面设计图"></dialog>
</body>
</html>`}
export const workbenchCSS=`:root{
  font:14px/1.6 "PingFang SC","Helvetica Neue","Microsoft YaHei",system-ui,sans-serif;
  color:#292438;
  background:#F4F2F8;
  --canvas:#F4F2F8;
  --surface:#FFFFFF;
  --surface-soft:#FBFAFD;
  --ink:#292438;
  --muted:#6F687C;
  --line:#E2DDEA;
  --line-strong:#CFC7DC;
  --iris:#7052A3;
  --iris-dark:#5C418B;
  --iris-soft:#F0EBF8;
  --teal:#267568;
  --teal-soft:#E9F5F1;
  --warn:#8A6225;
  --warn-soft:#FFF6E7;
  --danger:#A33F4E;
  --danger-soft:#FDF0F1;
  --shadow:0 10px 30px rgba(41,36,56,.06);
  --radius:14px;
}
*{box-sizing:border-box}
html{background:var(--canvas)}
body{
  margin:0;
  display:grid;
  grid-template-columns:184px minmax(0,1fr);
  min-height:100vh;
  background:var(--canvas);
  color:var(--ink);
}
a{color:var(--iris)}
a:hover{color:var(--iris-dark)}
p{margin:8px 0;max-width:82ch}
h1,h2,h3{color:var(--ink);letter-spacing:-.02em}
h1{font-size:28px;line-height:1.28;font-weight:650;margin:2px 0 6px}
h2{font-size:22px;line-height:1.35;font-weight:620;margin:0 0 10px}
h3{font-size:15px;line-height:1.4;font-weight:600;margin:12px 0 6px}
small{font-size:12px}
.eyebrow{font-size:12px;line-height:1.4;letter-spacing:.08em;text-transform:uppercase;color:var(--iris);margin:0 0 6px;font-weight:600}
.muted,.hint{color:var(--muted)}
.hint{font-size:12px;line-height:1.6;margin-top:10px}
.pill{
  display:inline-flex;
  align-items:center;
  gap:6px;
  min-height:28px;
  padding:4px 10px;
  border:1px solid var(--line);
  border-radius:999px;
  background:var(--surface);
  color:var(--muted);
  font-size:12px;
  white-space:nowrap;
}
.tag{
  display:inline-flex;
  align-items:center;
  min-height:24px;
  padding:2px 8px;
  margin:0 6px 4px 0;
  border-radius:6px;
  background:var(--iris-soft);
  color:var(--iris-dark);
  font-size:12px;
}
.status-failed{color:var(--danger)}
.status-completed{color:var(--teal)}
.stale-warning{
  display:block;
  margin:10px 0;
  padding:10px 12px;
  border-left:3px solid #C98B36;
  border-radius:0 8px 8px 0;
  background:var(--warn-soft);
  color:var(--warn);
  font-size:13px;
  overflow-wrap:anywhere;
}
[hidden]{display:none!important}

/* Shell */
.sidebar{
  position:sticky;
  top:0;
  align-self:start;
  height:100vh;
  display:flex;
  flex-direction:column;
  gap:22px;
  padding:24px 14px;
  border-right:1px solid var(--line);
  background:linear-gradient(180deg,#FCFBFE 0%,#F7F4FB 100%);
}
.brand{display:flex;align-items:center;gap:10px;color:var(--ink);text-decoration:none;padding:0 6px}
.brand-mark{
  display:grid;
  place-items:center;
  width:34px;
  height:34px;
  border-radius:10px;
  background:var(--iris);
  color:#fff;
  font-size:17px;
  font-weight:700;
  box-shadow:0 6px 14px rgba(112,82,163,.24);
}
.brand-word{display:flex;flex-direction:column;font-size:19px;font-weight:700;letter-spacing:.04em;line-height:1.2}
.brand-word small{font-size:10px;font-weight:400;letter-spacing:.04em;color:var(--muted);margin-top:3px}
.nav-icon svg{width:17px;height:17px;fill:none;stroke:currentColor;stroke-width:1.5;stroke-linecap:round;stroke-linejoin:round}.nav-label{font-size:11px;letter-spacing:.12em;color:#948CA2;margin:0 8px;font-weight:600}
nav{display:grid;gap:4px}
nav button{
  display:flex;
  align-items:center;
  gap:9px;
  width:100%;
  min-height:42px;
  padding:8px 10px;
  border:0;
  border-radius:9px;
  background:transparent;
  color:#5F576D;
  font:inherit;
  font-size:13px;
  text-align:left;
  cursor:pointer;
}
nav button:hover{background:#F1EDF8;color:var(--ink)}
nav button[aria-current]{background:var(--surface);color:var(--iris-dark);box-shadow:0 2px 10px rgba(41,36,56,.07);font-weight:600}
nav button[aria-current] .nav-icon{background:var(--iris);color:#fff;border-color:var(--iris)}
.nav-icon{display:grid;place-items:center;width:24px;height:24px;border:1px solid var(--line);border-radius:7px;font-size:10px;color:var(--muted);background:var(--surface)}
.aside-bottom{margin-top:auto;padding:12px 8px 0;border-top:1px solid var(--line);color:var(--muted);font-size:11px;line-height:1.6}
.aside-bottom p{margin:6px 0}
.aside-bottom a{color:#61567A}
.dot{display:inline-block;width:6px;height:6px;border-radius:50%;background:var(--teal);margin-right:5px}

main{min-width:0;width:100%;max-width:1520px;padding:0 34px;margin:0 auto}
.topbar{
  position:sticky;
  top:0;
  z-index:8;
  display:flex;
  align-items:center;
  justify-content:space-between;
  gap:20px;
  min-height:74px;
  border-bottom:1px solid var(--line);
  background:rgba(244,242,248,.94);
  backdrop-filter:blur(8px);
}
.breadcrumb{font-size:12px;color:var(--muted);white-space:nowrap}
.breadcrumb span{margin:0 8px;color:#B4ADC0}
.breadcrumb b{font-weight:600;color:var(--ink)}
.project-current{display:flex;align-items:center;gap:8px;min-width:0;margin-left:auto;font-size:12px;color:var(--muted)}
.project-current strong{max-width:280px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--ink);font-weight:600}
.project-current-label{padding:2px 7px;border-radius:5px;background:var(--iris-soft);color:var(--iris-dark)}
.project-picker{display:flex;align-items:center;gap:8px;margin:0;font-size:12px;color:var(--muted);white-space:nowrap}
.project-picker select{width:210px;margin:0}
#notice{margin:18px 0 0;padding:11px 14px;border-left:3px solid #C98B36;border-radius:0 8px 8px 0;background:var(--warn-soft);color:var(--warn);overflow-wrap:anywhere}
#busy{position:fixed;top:14px;right:26px;z-index:20;color:var(--iris);font-size:12px;background:var(--surface);border:1px solid var(--line);border-radius:999px;padding:4px 10px;box-shadow:var(--shadow)}
#busy:empty{display:none}
footer{display:flex;gap:8px;margin:44px 0 26px;color:#8E869B;font-size:12px}

.panel-page{padding:34px 0 0}
[data-panel=components]{padding-top:34px}
.page-title{display:flex;align-items:flex-start;justify-content:space-between;gap:28px;margin:0 0 22px}
.page-title p{color:var(--muted);margin:0}
.next-step{
  display:flex;
  align-items:flex-start;
  justify-content:space-between;
  gap:22px;
  margin:0 0 24px;
  padding:17px 20px;
  border:1px solid #DCD2ED;
  border-radius:var(--radius);
  background:linear-gradient(110deg,#F7F1FF 0%,#FBF9FE 58%,#F1F8F5 100%);
}
.next-step strong{display:block;font-size:14px;color:var(--ink);margin:2px 0 3px}
.next-step p{margin:0;color:var(--muted);font-size:12px}
.next-step-label{display:inline-block;font-size:10px;letter-spacing:.12em;color:var(--iris);font-weight:700}
.next-step .quiet{align-self:center;flex:0 0 auto}

.surface{
  min-width:0;
  padding:22px;
  border:1px solid var(--line);
  border-radius:var(--radius);
  background:var(--surface);
  box-shadow:var(--shadow);
}
.surface + .surface{margin-top:18px}
.section-head{display:flex;align-items:flex-start;justify-content:space-between;gap:16px}
.section-head h2{margin-bottom:0}
.section-head .eyebrow{margin-bottom:3px}
.divider{height:1px;background:var(--line);margin:20px 0}
.empty{color:#8C8498}
.split{display:grid;grid-template-columns:minmax(0,.92fr) minmax(0,1.08fr);gap:20px;align-items:start}
.form-row{display:grid;grid-template-columns:1fr 1fr;gap:14px}
label{display:block;margin:13px 0;color:#4A4356;font-size:12px;font-weight:500}
input,textarea,select{
  display:block;
  width:100%;
  margin-top:6px;
  padding:9px 11px;
  border:1px solid #D7D0E2;
  border-radius:8px;
  background:#fff;
  color:var(--ink);
  font:inherit;
  font-size:13px;
}
textarea{resize:vertical;line-height:1.65;min-height:44px}
input::placeholder,textarea::placeholder{color:#A49CAD}
input:focus,textarea:focus,select:focus{outline:2px solid #CBBEE6;outline-offset:1px;border-color:var(--iris)}
button{
  display:inline-flex;
  align-items:center;
  justify-content:center;
  gap:6px;
  min-height:38px;
  padding:8px 14px;
  border:1px solid transparent;
  border-radius:8px;
  background:var(--iris);
  color:#fff;
  font:inherit;
  font-size:13px;
  font-weight:550;
  cursor:pointer;
}
button:hover{background:var(--iris-dark)}
button:focus-visible,a:focus-visible,summary:focus-visible{outline:3px solid #B7A1DE;outline-offset:2px}
button:disabled{opacity:.45;cursor:default}
.secondary{border-color:var(--line-strong);background:#fff;color:#51495E}
.secondary:hover{background:#F7F4FB;color:var(--ink)}
.quiet{border-color:transparent;background:transparent;color:var(--iris-dark);padding-inline:8px}
.quiet:hover{background:var(--iris-soft);color:var(--iris-dark)}
.danger{border-color:#E8C2C7;background:#fff;color:var(--danger)}
.danger:hover{background:var(--danger-soft)}
.actions{display:flex;align-items:end;gap:10px;flex-wrap:wrap;margin:16px 0}
.actions label{margin:0}
.actions .hint{margin:0}
.toolbar{display:flex;gap:10px;flex-wrap:wrap;padding:14px}
.toolbar input{flex:2;min-width:180px;margin:0}
.toolbar select{flex:1;min-width:108px;margin:0}
.pagination{display:flex;align-items:center;justify-content:center;gap:14px;margin:18px 0}

/* Collection */
.collect-layout{display:grid;grid-template-columns:minmax(0,1.12fr) minmax(340px,.88fr);gap:20px;align-items:start}
.collect-side{display:grid;gap:18px;min-width:0}
.collect-side .surface + .surface{margin-top:0}
.collect-bottom{display:grid;grid-template-columns:minmax(0,.92fr) minmax(0,1.08fr);gap:20px;align-items:start;margin-top:20px}
.collect-bottom > .surface + #draft-list{margin-top:0}
.discovery-panel{margin:0}
.discovery-grid{display:grid;grid-template-columns:minmax(0,1.5fr) repeat(3,minmax(94px,.7fr));gap:10px;align-items:end}
.discovery-grid label{margin:0}
.discovery-jobs{margin-top:10px}
.discovery-job{border-top:1px solid var(--line);padding:13px 0}
.discovery-job:first-child{border-top:0}
.direction-tag{display:inline-block;margin:2px 5px 2px 0;padding:1px 7px;border-radius:999px;background:var(--iris-soft);color:var(--iris-dark);font-size:11px}
.discovery-result{border-top:1px dashed var(--line);padding:10px 0}
.discovery-result:first-child{border-top:0}
.discovery-url{overflow-wrap:anywhere;font-size:12px}
.step-strip{display:flex;gap:7px;flex-wrap:wrap;margin:9px 0}
.step{padding:2px 8px;border:1px solid var(--line);border-radius:999px;background:var(--surface-soft);color:var(--muted);font-size:11px}
.step.done{border-color:#B9DBCD;background:var(--teal-soft);color:var(--teal)}
.step.active{border-color:#CDBDE8;background:var(--iris-soft);color:var(--iris-dark)}
.discovery-repos{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:10px;margin-top:12px}
.repo-card{min-width:0;padding:12px;border:1px solid var(--line);border-radius:10px;background:var(--surface-soft)}
.repo-card p{font-size:12px;margin:3px 0;overflow-wrap:anywhere}
.source-text{max-height:360px;overflow:auto;margin-top:14px;padding-top:14px;border-top:1px solid var(--line);white-space:pre-wrap;overflow-wrap:anywhere;font:12px/1.85 ui-monospace,SFMono-Regular,Menlo,monospace}
.source-text mark{background:#FFF0B8}
.source-text.empty{padding:26px 0}
.list>article{padding:14px 0;border-bottom:1px solid var(--line)}
.list>article:first-child{padding-top:0}
.list>article:last-child{border-bottom:0}
.list p{font-size:12px;color:var(--muted)}
.list button.link{min-height:0;padding:0;border:0;background:transparent;color:var(--iris-dark);font-weight:600;text-align:left;white-space:normal}
.list button.link:hover{background:transparent;text-decoration:underline}
.draft-card{margin-top:14px}
.draft-card .surface{margin-top:10px}

/* Knowledge */
.knowledge-grid{display:grid;grid-template-columns:230px minmax(0,1fr);gap:20px;margin-top:20px;align-items:start}
#cards{min-height:300px}
.card-columns{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:22px}
.card-evidence{min-width:0;padding-left:20px;border-left:1px solid var(--line)}
.card-evidence .source-text{max-height:560px}
.knowledge-grid #cards .link{text-align:left;white-space:normal}

/* Design workflow */
.session-management{display:none}
.design-head{flex-wrap:wrap}
.design-shell{display:grid;grid-template-columns:236px minmax(0,1fr);gap:20px;align-items:start}
.requirement-rail{display:grid;gap:16px;min-width:0;align-items:start}
.rail-card{padding:17px}
.rail-card .eyebrow{margin-bottom:8px}
.rail-card form{margin:0}
.rail-card form label{margin-top:0}
.session-list{max-height:220px;overflow:auto;scrollbar-gutter:stable}
.session-item{padding:9px 0!important}
.session-item.active{border-left:3px solid var(--iris);padding-left:9px!important}
.session-item button.link{font-size:13px}
.job-list article{padding:7px 0!important}
.job-list p{font-size:11px}
.design-main{min-width:0}
.design-head{display:flex;align-items:flex-start;justify-content:space-between;gap:14px;margin-bottom:14px}
.design-head h2{margin:0;font-size:24px}
.design-head .muted{font-size:12px;text-align:right;max-width:260px}
.step-tabs{
  display:grid;
  grid-template-columns:repeat(3,minmax(0,1fr));
  gap:6px;
  margin:0 0 18px;
  padding:5px;
  border:1px solid var(--line);
  border-radius:12px;
  background:#EFEBF5;
}
.step-tabs button{
  display:flex;
  align-items:center;
  gap:8px;
  min-height:50px;
  padding:7px 10px;
  border:0;
  border-radius:9px;
  background:transparent;
  color:#665E73;
  font-weight:500;
  text-align:left;
}
.step-tabs button:hover{background:#E7E0F0;color:var(--ink)}
.step-tabs button[aria-selected=true]{background:#fff;color:var(--ink);box-shadow:0 3px 10px rgba(41,36,56,.08);font-weight:600}
.step-tabs button[aria-selected=true] .step-index{background:var(--iris);color:#fff}
.step-index{display:grid;place-items:center;flex:0 0 22px;width:22px;height:22px;border-radius:7px;background:#DED6EA;color:#665E73;font-size:11px;font-weight:700}
.step-tabs small{display:block;margin-left:auto;color:var(--muted);font-size:10px;white-space:nowrap}
.step-panel{padding-top:2px}
.step-head{margin-bottom:10px}
.step-intro{color:var(--muted);font-size:13px;margin:0 0 16px}
.question-list{display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:14px;margin:14px 0 18px;align-items:start}
.question-card{
  display:flex;
  flex-direction:column;
  gap:8px;
  min-width:0;
  padding:16px;
  border:1px solid var(--line);
  border-radius:12px;
  background:linear-gradient(180deg,#fff 0%,#FDFCFF 100%);
  box-shadow:0 4px 14px rgba(41,36,56,.04);
}
.question-card[data-answered=true]{border-color:#CDEAE0;background:linear-gradient(180deg,#fff 0%,#F5FBF8 100%)}
.question-card.needs-review{border-color:#E8C98E;background:#FFFAF0}
.question-card-head{display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:11px;color:var(--muted)}
.question-index{display:grid;place-items:center;width:24px;height:24px;border-radius:7px;background:var(--iris-soft);color:var(--iris-dark);font-weight:700}
.question-state{margin-left:auto;padding:2px 8px;border-radius:999px;background:#F0EDF6;color:#6F687C;font-size:11px}
.question-card[data-answered=true] .question-state{background:var(--teal-soft);color:var(--teal)}
.question-text{margin:2px 0;font-size:15px;line-height:1.5;font-weight:600;color:var(--ink)}
.question-reason{margin:0;color:var(--muted);font-size:12px}
.question-options{display:flex;flex-wrap:wrap;gap:7px;margin:2px 0 0}
.option-chip{
  min-height:34px;
  padding:6px 11px;
  border:1px solid #D7D0E2;
  border-radius:999px;
  background:#fff;
  color:#544C62;
  font-size:13px;
  font-weight:500;
}
.option-chip:hover{border-color:#B8A4D6;background:#FAF7FE;color:var(--ink)}
.option-chip[aria-pressed=true]{border-color:var(--iris);background:var(--iris);color:#fff;box-shadow:0 4px 10px rgba(112,82,163,.22)}
.question-answer{margin:2px 0 0;padding:10px 12px;border:1px solid #CDEAE0;border-radius:8px;background:var(--teal-soft);color:#1F5F54;font-size:13px}
.question-answer b{display:block;font-size:10px;letter-spacing:.08em;text-transform:uppercase;color:var(--teal);margin-bottom:2px}
.question-actions{display:flex;flex-wrap:wrap;gap:6px;margin-top:auto}
.question-actions button{min-height:30px;padding:4px 9px;font-size:11px}
.answer-editor{margin-top:4px}
.answer-editor label{margin:0;font-size:11px}
.answer-editor input{margin-top:4px}
.feedback-box{margin-top:4px;padding:8px;border:1px dashed #D9C9EE;border-radius:8px;background:#FAF7FF}
.feedback-box textarea{margin-top:4px;min-height:56px;font-size:12px}
.feedback-box .hint{margin-top:4px}
.answer-history{margin-top:4px;font-size:12px}
.answer-history summary{cursor:pointer;color:var(--muted)}
.answer-history ol{margin:7px 0 0;padding-left:18px}
.answer-history li{margin:4px 0;overflow-wrap:anywhere}
.answer-history li.superseded{color:#9B93A6;text-decoration:line-through}
.answer-history .history-tag{display:inline-block;margin-left:5px;padding:0 5px;border-radius:4px;background:var(--warn-soft);color:var(--warn);font-size:10px;text-decoration:none}
.compose{margin-top:16px;padding:16px;border:1px solid var(--line);border-radius:12px;background:var(--surface-soft)}
.supplement-label{margin:0}
.compose-actions{margin:12px 0 0}
.compose-actions #submit-answers{min-height:42px;padding-inline:18px}
.directed-tools{margin:10px 0 0;font-size:12px;color:var(--muted)}
.directed-tools summary{cursor:pointer;color:#6B6279}
.directed-tools .form-row{margin-top:8px}
.history-panel{margin-top:16px;border:1px solid var(--line);border-radius:12px;background:var(--surface)}
.history-panel>summary{padding:12px 16px;cursor:pointer;font-weight:600;color:#4A4356}
.history-panel[open]>summary{border-bottom:1px solid var(--line)}
.chat-history{max-height:360px;overflow:auto;padding:12px 16px;background:#FDFCFF}
.chat-history.empty{min-height:100px;color:#8C8498}
.chat-turn{padding:8px 0;border-bottom:1px solid #EFEBF5}
.chat-turn:last-child{border-bottom:0}
.chat-turn .chat-role{display:inline-block;margin-right:8px;font-size:11px;font-weight:700;color:#6E6580}
.chat-turn.user .chat-role{color:var(--iris-dark)}
.chat-turn p{margin:3px 0;font-size:12px;white-space:pre-wrap;overflow-wrap:anywhere}
.chat-turn.corrected{padding-left:8px;border-left:3px solid #C98B36;background:#FFFBF3}
.chat-turn .turn-actions{display:flex;flex-wrap:wrap;gap:5px;margin-top:3px}
.chat-turn .turn-actions button{min-height:26px;padding:2px 7px;font-size:11px}

/* Matrix cards keep fields readable without an ultra-wide table. */
.matrix-head{display:none}
.matrix-rows{display:grid;gap:12px;margin:12px 0}
.matrix-row{
  display:grid;
  grid-template-columns:minmax(0,1fr) 150px 150px 34px;
  gap:10px;
  min-width:0;
  padding:14px;
  border:1px solid var(--line);
  border-radius:12px;
  background:var(--surface);
}
.matrix-row.needs-review{border-color:#E8C98E;background:#FFFAF0}
.matrix-row input,.matrix-row select,.matrix-row textarea{margin:0;font-size:13px}
.matrix-row .matrix-dimension{grid-column:1;font-weight:600}
.matrix-row .matrix-priority{grid-column:2}
.matrix-row .matrix-status{grid-column:3}
.matrix-row .remove-row{grid-column:4;min-height:36px;padding:4px 8px;font-size:15px}
.matrix-field{display:block;grid-column:1/-1;margin:0;font-size:11px;color:var(--muted)}
.matrix-field textarea{margin-top:4px}
.matrix-row.needs-review .matrix-status{border-color:#C98B36;background:var(--warn-soft)}
.matrix-actions{display:flex;align-items:end;gap:9px;flex-wrap:wrap;margin:14px 0}
.matrix-actions .inline-field{margin:0;min-width:140px}
.matrix-action-bar{position:sticky;bottom:0;z-index:8;display:flex;align-items:center;justify-content:space-between;gap:16px;padding:12px 16px;background:var(--surface);border:1px solid var(--line);border-radius:12px;box-shadow:0 -4px 16px rgba(40,30,65,.06)}
.matrix-action-bar .matrix-actions{margin:0;flex-shrink:0}
.matrix-action-bar p{margin:0;font-size:12px;overflow-wrap:anywhere}
.plan-requirements{padding-left:20px}.plan-requirements li{margin-block:10px}.basis-box h4{margin:20px 0 8px}.basis-box details{margin-top:12px}.basis-box summary{cursor:pointer;color:var(--iris-dark)}
#questions-guidance{padding:12px 16px;border-left:3px solid var(--iris);background:var(--iris-soft)}
@media(max-width:600px){.matrix-action-bar{flex-direction:column;align-items:stretch;gap:8px;padding:10px}.matrix-action-bar .matrix-actions{display:grid;grid-template-columns:1fr 1fr}.matrix-action-bar button{width:100%}}
.requirement-basis .basis-box{margin-top:10px;padding:12px 14px;border:1px solid var(--line);border-radius:10px;background:var(--surface-soft)}
.requirement-basis p,.requirement-basis li{font-size:12px;overflow-wrap:anywhere}
.advanced-editor{margin-top:16px;box-shadow:none;background:var(--surface-soft)}
.advanced-editor>summary{cursor:pointer;font-weight:600;color:#4A4356}
.questions-editor{margin-top:10px}
.question-edit{margin:8px 0;padding:10px;border:1px solid var(--line);border-radius:8px;background:#fff}
.question-edit label{margin:0;font-size:11px}
.question-edit textarea{min-height:38px;font-size:12px}
.generate-box{margin-top:0;padding:16px;border:1px solid #CDEAE0;border-radius:12px;background:var(--teal-soft)}
.gallery{display:grid;grid-template-columns:repeat(auto-fit,minmax(290px,1fr));gap:18px;margin:20px 0}
.design-card{overflow:hidden;border:1px solid var(--line);border-radius:12px;background:var(--surface);box-shadow:var(--shadow)}
.design-card img{display:block;width:100%;border-bottom:1px solid var(--line);cursor:zoom-in}
.design-card .content{padding:16px}
.design-card h2{margin-bottom:4px;font-size:18px}
.design-card p{font-size:12px}
.design-card .content>.tag{margin-top:2px}
.trace{overflow-wrap:anywhere;font-size:11px;color:var(--muted);margin:12px 0}
.spec-grid{display:grid;grid-template-columns:1fr 1fr;gap:20px}
.spec-grid h3{font-size:14px}
.spec-grid p{white-space:pre-wrap;color:#5C5369}
.comparison-grid{display:grid;grid-template-columns:1fr 1fr;gap:16px;margin:18px 0}
.comparison-grid figure{margin:0;min-width:0}
.comparison-grid img{display:block;width:100%;border:1px solid var(--line);cursor:zoom-in}
#selected-spec,#implementation{margin:20px 0}
.product-detail{margin:16px 0 0;box-shadow:none;background:var(--surface-soft)}
.product-detail h2{margin-bottom:4px}
.product-section li{font-size:12px;margin:4px 0;overflow-wrap:anywhere}
.product-flow{margin:10px 0;padding-left:12px;border-left:2px solid var(--line)}
.direct-design{margin-top:20px;box-shadow:none;background:var(--surface-soft)}
.direct-design summary{cursor:pointer;font-weight:600;color:#4A4356}
.direct-design[open] summary{margin-bottom:12px}
.task-strip{margin-top:16px}
.task-strip article{margin-top:8px;padding:11px 14px;border:1px solid var(--line);border-radius:9px;background:var(--surface)}
.task-strip p{font-size:12px}

/* Projects and shared extras */
#project-assets .empty{min-height:120px}
#capability-state p{font-size:12px;margin:4px 0}
table{width:100%;border-collapse:collapse;font-size:12px}
th,td{padding:9px;text-align:left;border-bottom:1px solid var(--line)}
dialog{width:min(96vw,1600px);max-height:95vh;padding:20px;border:1px solid var(--line);border-radius:12px;background:var(--surface)}
dialog::backdrop{background:rgba(30,24,42,.6)}
dialog img{display:block;width:100%;margin-top:12px}

@media(max-width:1280px){
  main{padding:0 24px}
  .collect-layout{grid-template-columns:minmax(0,1fr)}
  .collect-side{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}
  .collect-bottom{grid-template-columns:minmax(0,1fr)}
  .design-shell{grid-template-columns:210px minmax(0,1fr)}
  .matrix-row{grid-template-columns:minmax(0,1fr) 132px 132px 34px}
}
@media(max-width:1080px){
  .project-current{display:flex;margin-left:0}
  .project-current-label{display:none}
  .project-current strong{max-width:170px}
  .collect-side{grid-template-columns:1fr}
  .knowledge-grid{grid-template-columns:200px minmax(0,1fr)}
  .card-columns{grid-template-columns:1fr}
  .card-evidence{padding-left:0;border-left:0}
  .design-shell{grid-template-columns:1fr}
  .design-shell.has-session .session-management{display:inline-flex;margin-bottom:8px}
  .design-shell.has-session .design-main{grid-row:1}
  .design-shell.has-session .requirement-rail{grid-row:2}
  .requirement-rail{grid-template-columns:minmax(0,1fr) minmax(0,1fr);display:grid}
  .session-list{max-height:160px}
  .question-list{grid-template-columns:1fr}
  .split{grid-template-columns:1fr}
}
@media(max-width:760px){
  body{grid-template-columns:1fr}
  .sidebar{position:static;height:auto;padding:12px;gap:10px}
  .brand-word small,.nav-label,.aside-bottom{display:none}
  nav{grid-template-columns:repeat(5,minmax(0,1fr))}
  nav button{justify-content:center;text-align:center;font-size:11px;padding:6px 3px;min-height:38px;gap:4px}
  .nav-icon{display:none}
  main{padding:0 14px}
  .topbar{min-height:62px;gap:8px}
  .breadcrumb{display:none}
  .project-picker{font-size:0;gap:0;margin-left:auto}
  .project-picker select{width:180px;font-size:12px}
  .page-title{display:block}
  .page-title .pill{margin-top:8px}
  .next-step{display:block}
  .next-step .quiet{margin-top:8px}
  .form-row,.spec-grid,.comparison-grid,.step-tabs{grid-template-columns:1fr}
  .step-tabs small{display:none}
  .surface{padding:16px}
  .toolbar{display:grid;grid-template-columns:1fr}
  .discovery-grid{grid-template-columns:1fr 1fr}
  .requirement-rail{grid-template-columns:1fr}
  .matrix-row{grid-template-columns:minmax(0,1fr) minmax(0,1fr) 34px}
  .matrix-row .matrix-dimension{grid-column:1}
  .matrix-row .matrix-priority{grid-column:2}
  .matrix-row .matrix-status{grid-column:1/3}
  .matrix-row .remove-row{grid-column:3;grid-row:1}
  .question-list{grid-template-columns:1fr}
  .project-current{display:none}
}
@media(prefers-reduced-motion:reduce){
  *{scroll-behavior:auto!important;transition:none!important}
}
${componentLibraryCSS}
${extensionsCSS}
${revisionCSS}
${workbenchPolishCSS}
${workbenchSystemCSS}
${workspaceCSS}
${hostThemeCSS}
${acceptanceCSS}
#design-gallery{grid-template-columns:repeat(2,minmax(0,1fr));align-items:start}#design-gallery.single-candidate{grid-template-columns:minmax(0,1fr)}#design-gallery>.output-evidence,#design-gallery>button,#design-gallery>p{grid-column:1/-1}@media(max-width:1000px){#design-gallery{grid-template-columns:minmax(0,1fr)}}
.output-evidence{padding:16px;margin:16px 0;border:1px solid var(--border,#ded7eb);border-radius:10px;background:var(--surface,#faf9fc)}.output-evidence-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px 24px}.output-evidence p{margin:4px 0;overflow-wrap:anywhere}@media(max-width:800px){.output-evidence-grid{grid-template-columns:1fr}}
`
const baseWorkbenchScript=String.raw`
const $=id=>document.getElementById(id),token=document.querySelector('meta[name=studio-session]').content;
let project,projects=[],brief,set,spec,artifact,pageNo=1,card,currentSource,tasks=[],polling=false,contextEpoch=0,discoveryJobs=[],discoveryRepos=[],requirementSessions=[],requirementSession,requirementJobs=[],currentAskJob,products=[],productJobs=[],productDetail,briefPrepared,preparedSessionHash,matrixDirty=false,pendingRequirement,lastAsk,requirementLoading=false,discoveryLoading=false;
let designStep='questions',draftStore={},correctionNotice='',focusRequest='',lastQuestionSignature='',lastMatrixSignature='',lastEditorSignature='',answerSubmitting=false;
const names={ingest:'收集参考',knowledge:'知识库',components:'主题与组件',design:'需求与设计',projects:'项目',settings:'设置'};
const stages={queued:'等待执行',running:'模型执行中',completed:'已完成',partial:'部分完成',failed:'失败',cancelled:'已取消',interrupted:'执行中断',stale:'已过期（AI 结果未覆盖手动修改）',needs_input:'待补充字幕或配置',needs_review:'待你确认',accepted:'已入库',rejected:'已拒绝',imported:'已自动入库',reused:'复用已有知识',skipped:'未提炼出知识',conflict:'有冲突待复核'};
const modeNames={ui:'UI 设计',product:'产品方案',demo:'DEMO',drama:'短剧视频'};
const outcomeNames={imported:'已自动入库',reused:'复用已有知识',needs_review:'待复核（未自动入库）',partial:'部分入库 / 部分待复核',failed:'失败',skipped:'未提炼出知识',queued:'等待处理'};
const taskErrors={SOURCE_TIMEOUT:'来源读取超时，可以稍后重新执行。',SOURCE_FETCH_FAILED:'无法读取这个来源，请确认网址可公开访问后重试。',SOURCE_NOT_ALLOWED:'这个地址不属于可读取的公开HTTPS来源。',SOURCE_AUTH_REQUIRED:'来源需要登录或拒绝访问，请改用公开正文或导入文本。',SOURCE_FORMAT_UNSUPPORTED:'这个来源格式暂不支持，请导入Markdown或正文文本。',SOURCE_TOO_LARGE:'来源超过支持的大小，请导入需要的正文片段。',SOURCE_RATE_LIMITED:'来源暂时限制访问，请稍后重试。',SOURCE_REDIRECT_LIMIT:'来源跳转过多，未继续抓取。',AGENT_CANCELLED:'任务已取消。',DISPATCHER_SHOW_FAILED:'连续读取执行状态失败，请核查模型任务记录后重试。',PROJECT_READ_ONLY:'项目已归档或删除，不能继续生成新资产。',INVALID_DIRECTIONS:'请填写 1 到 8 个有效研究方向。',INVALID_DOMAIN:'请选择知识领域。',INVALID_SCOPE:'请选择知识保存范围。',INVALID_LIMIT:'每个方向数量必须在 1 到 10 之间。',DISCOVERY_RUNNING:'当前作用域已有发现任务在执行，请等待完成或先取消。',DISCOVERY_CANCELLED:'发现任务已取消，此前已入库的知识仍保留。',REQUIREMENTS_CHANGED:'需求矩阵已更新，请重新确认并依据当前矩阵准备生成。',REQUIREMENTS_REQUIRED:'请先准备并绑定确认后的需求矩阵。',REQUIREMENTS_UNCONFIRMED:'仍有必需需求未确认、待复核或缺少验收条件。',PRODUCT_DOCUMENT_INVALID:'模型返回的产品方案格式不完整，请重试。',PRODUCT_REQUIREMENT_UNKNOWN:'产品方案引用了矩阵中不存在的需求，请重试。',PRODUCT_REQUIREMENTS_UNCOVERED:'产品方案没有逐项覆盖确认需求和验收条件。',PROJECT_TASK_RUNNING:'当前项目已有任务在执行，请等待完成或先取消。',INVALID_TASK_STATE:'任务当前状态不允许这个操作。',INVALID_OUTPUT_KIND:'产品方案不能进入 UI 生成流程。'};

function node(tag,text,parent,cls){const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;parent?.append(e);return e}
function note(s){const box=$('notice');if(!box)return;box.textContent=s;box.hidden=!s}
function button(text,parent,fn,cls='secondary'){const e=node('button',text,parent,cls);e.type='button';e.onclick=run(fn);return e}
function shortText(text,size=60){const s=String(text||'').replace(/\s+/g,' ').trim();return s.length>size?s.slice(0,size)+'…':s}
function modeName(mode){return modeNames[mode]||mode||'需求'}
function activeRequirementJob(){const active=(requirementJobs||[]).filter(j=>['queued','running'].includes(j.status)).filter(j=>{const sid=requirementJobSession(j);return !requirementSession||(sid?sid===requirementSession.id:j.id===currentAskJob?.id)});if(active.length)return active[0];return currentAskJob&&['queued','running'].includes(currentAskJob.status)?currentAskJob:undefined}
function requirementJobSession(job){return job?.sessionId||job?.sessionRef?.id||job?.ref?.id||job?.session?.id||''}
function directionTag(parent,values){for(const value of values||[])node('span',value,parent,'direction-tag')}

function updateNextStep(){
  const title=$('design-next-title'),hint=$('design-next-hint'),action=$('design-next-action');
  if(!title)return;
  if(!project){title.textContent='先选择一个项目，再开始需求问答';hint.textContent='项目决定知识作用域与生成结果归属；到「项目」创建或选择。';action.textContent='去选择项目';action.dataset.jump='projects';return}
  if(!requirementSession){title.textContent='创建一个需求会话';hint.textContent='写下目标，AI 会结合项目与已采用知识分批提问；点选回答比写长段落更快。';action.textContent='创建会话';action.dataset.jump='design-questions';return}
  const working=activeRequirementJob()||(tasks||[]).find(t=>['queued','running'].includes(t.status)&&t.kind==='design');
  if(working){title.textContent=working.kind==='design'?'正在生成方案':'AI 正在整理需求';hint.textContent='可以离开页面，任务会继续执行；完成后回来查看。';action.textContent='查看进度';action.dataset.jump=working.kind==='design'?'output':'questions';return}
  if(!(requirementSession.turns||[]).length&&!(requirementSession.matrix||[]).length){title.textContent='让 AI 问你几个问题';hint.textContent='不用先写长段需求。点击开始，每题选择最接近的选项，也可以自己写一句。';action.textContent='让 AI 提问';action.dataset.jump='start-interview';return}
  const pending=pendingQuestions();
  if(pending.length){title.textContent='还有 '+pending.length+' 个问题待回答';hint.textContent='先提交本轮回答，再确认设计要求。';action.textContent='继续回答';action.dataset.jump='questions';return}
  if(matrixDirty){title.textContent='设计要求有未保存修改';hint.textContent='可以保存草稿，或确认后继续查看设计计划。';action.textContent='确认需求';action.dataset.jump='matrix';return}
  if(correctionNotice||hasPendingReview()){title.textContent='请复核修改后的要求';hint.textContent='回答已更新。检查受影响的要求，点击“确认并继续”。';action.textContent='确认需求';action.dataset.jump='matrix';return}
  if(briefPrepared&&!briefStale()){title.textContent='设计计划已就绪';hint.textContent='先看要做什么、参考哪些知识与组件，再点击生成。';action.textContent='查看设计计划';action.dataset.jump='output';return}
  title.textContent='请确认设计要求';hint.textContent='检查要求与完成标准，点击“确认并继续”会自动保存。';action.textContent='确认需求';action.dataset.jump='matrix';

}
function hasPendingReview(){return Boolean(requirementSession&&(requirementSession.matrix||[]).some(row=>row.needsReview))}
function setDesignStep(name,scroll=true){
  if(!['questions','matrix','output'].includes(name))name='questions';
  designStep=name;
  document.querySelectorAll('[data-step-panel]').forEach(e=>e.hidden=e.dataset.stepPanel!==name);
  document.querySelectorAll('[data-design-step]').forEach(e=>e.setAttribute('aria-selected',String(e.dataset.designStep===name)));
  if(scroll)document.querySelector('.step-tabs')?.scrollIntoView({block:'nearest'});
  updateNextStep();
}
function view(name){
  if(!names[name])name='ingest';
  document.querySelectorAll('[data-panel]').forEach(e=>e.hidden=e.dataset.panel!==name);
  document.querySelectorAll('[data-view]').forEach(e=>e.dataset.view===name?e.setAttribute('aria-current','page'):e.removeAttribute('aria-current'));
  $('location').textContent=names[name];
  history.replaceState(null,'','#'+name);
  if(name==='components')void window.loadDesignLibrary?.();
  if(name==='settings')void loadSettings().catch(e=>note(e.message));
  if(name==='knowledge')void browse().catch(e=>{if(e.code!=='CONTEXT_CHANGED')note(e.message)});
  if(name==='design'){setDesignStep(designStep,false);void refreshDrama().catch(e=>note(e.message))}
  updateNextStep();
}
document.querySelectorAll('[data-view]').forEach(e=>e.onclick=()=>view(e.dataset.view));
window.addEventListener('hashchange',()=>view(location.hash.slice(1)||'ingest'));
document.querySelectorAll('[data-design-step]').forEach(e=>e.onclick=()=>setDesignStep(e.dataset.designStep));
document.addEventListener('click',event=>{
  const jump=event.target.closest('[data-jump]');
  if(!jump)return;
  const target=jump.dataset.jump;
  if(target==='sessions'){$('requirement-browser').showModal();$('requirement-title').focus();return}
  if(target==='session-current'){$('requirement-browser').close();document.querySelector('.design-main').scrollIntoView({block:'start'});$('requirement-session-title').focus({preventScroll:true});return}
  if(target==='start-interview'){$('ask-questions').click();return}
  if(target==='design-questions'){view('design');setDesignStep('questions');if(!requirementSession){$('requirement-browser').showModal();$('requirement-title').focus()}return}
  if(target==='matrix'||target==='output'||target==='questions'){view('design');setDesignStep(target)}
  else if(names[target])view(target);
});

async function api(action,args={}){
  const epoch=contextEpoch,requestProject=project?.id;
  $('busy').textContent='正在处理…';
  try{
    const r=await fetch('/kb-app/api',{method:'POST',headers:{'content-type':'application/json','x-studio-session':token},body:JSON.stringify({action,args,project:requestProject})}),v=await r.json();
    if(epoch!==contextEpoch||requestProject!==project?.id){const error=Error('项目上下文已切换');error.code='CONTEXT_CHANGED';throw error}
    if(!v.ok){
      const messages={...taskErrors,EXACT_DUPLICATE:'这条知识与已有卡片重复，请查看对照后复用或放弃。',MODEL_JSON_INVALID:'模型没有返回可处理的结果，请重新执行。',PROJECT_CHANGED:'项目依据已变更，请重新准备设计简报。',REVISION_CONFLICT:'内容已有新版本，请重载后再保存。',PROJECT_CONTEXT_REQUIRED:'请先选择或创建项目。',PRIVATE_ADDRESS_DENIED:'不能读取内网或本机地址，请使用公开网页。',SOURCE_TOO_LARGE:'来源超过支持的大小，请导入需要的正文片段。',TASK_NOT_COMPLETED:'模型任务未完成，请查看下方执行记录并重试。'};
      const error=Error(v.error?.details?.message||messages[v.error?.code]||v.error?.code||'操作失败');
      error.code=v.error?.code;error.details=v.error?.details;throw error;
    }
    return v.data;
  }finally{$('busy').textContent=''}
}
function run(fn){return async e=>{e?.preventDefault();note('');try{await fn()}catch(e){if(e.code!=='CONTEXT_CHANGED')note(e.message)}}}
function taskLine(t,parent){
  const row=node('article',undefined,parent);
  node('b',({ingest:'参考提炼',design:'设计出图',implement:'交互实现',requirements:'需求对话',product:'产品方案',discovery:'GitHub 发现'}[t.kind]||'任务')+' · '+(stages[t.status]||t.status),row,t.status==='failed'?'status-failed':t.status==='completed'?'status-completed':'');
  node('p',taskErrors[t.error?.code||t.error]||t.message||t.id,row);
  if(t.taskId){const details=node('details',undefined,row);node('summary','模型执行记录',details);node('p','任务 '+t.taskId+(t.sessionId?' · 会话 '+t.sessionId:''),details,'muted')}
  if(['queued','running'].includes(t.status))button('取消',row,async()=>{const action=String(t.id).startsWith('reqjob-')?'studio.requirements.cancel':String(t.id).startsWith('productjob-')?'studio.product.cancel':'studio.cancel';await api(action,{id:t.id});await refresh()});
  if(['failed','cancelled','interrupted'].includes(t.status))button('重新执行',row,async()=>{await api('studio.retry',{id:t.id});await refresh()});
  return row;
}

async function refresh(){
  const s=await api('studio.state');
  if(!project&&s.selectedProject){project=(s.projects||[]).find(p=>p.id===s.selectedProject);if(project)return refresh()}
  projects=s.projects||[];tasks=s.tasks||[];
  const old=project?.id||s.selectedProject;
  project=projects.find(p=>p.id===old);
  $('project-select').replaceChildren(new Option('全局知识',''));
  projects.forEach(p=>$('project-select').add(new Option(p.positioning+(p.status==='active'?'':'（'+p.status+'）'),p.id)));
  $('project-select').value=project?.id||'';
  renderProject();
  $('source-jobs').replaceChildren();
  tasks.filter(t=>t.kind==='ingest').forEach(t=>{const r=taskLine(t,$('source-jobs'));if(t.snapshotId)button('查看原文与草稿',r,()=>showSource(t))});
  if(!tasks.some(t=>t.kind==='ingest'))node('p','还没有参考。贴入第一条链接开始。',$('source-jobs'),'muted');
  try{await refreshVideoKnowledge()}catch(e){if(e.code==='CONTEXT_CHANGED')throw e}
  $('design-tasks').replaceChildren();
  tasks.filter(t=>!['ingest','requirements','discovery','video-knowledge','video','drama','video-render'].includes(t.kind)).slice(0,4).forEach(t=>taskLine(t,$('design-tasks')));
  if(s.latestSet){set=s.latestSet;renderGallery()}
  if(s.latestSpec){spec=s.latestSpec;renderSpec()}
  if(s.latestArtifact){artifact=s.latestArtifact;renderImplementation(s.latestReport)}
  if(project){
    try{await refreshRequirements()}catch(e){if(e.code==='CONTEXT_CHANGED')throw e;$('requirements-status').textContent='需求服务暂不可用：'+e.message}
    try{await refreshDrama()}catch(e){if(e.code==='CONTEXT_CHANGED')throw e}
    try{await refreshProducts()}catch(e){if(e.code==='CONTEXT_CHANGED')throw e}
    try{await refreshRevisions()}catch(e){if(e.code==='CONTEXT_CHANGED')throw e;revisionStatus('修改服务暂不可用：'+e.message)}
  }else {clearRequirementWorkspace('选择项目后可创建需求会话。');await refreshRevisions()}
  try{await refreshDiscovery()}catch(e){if(e.code==='CONTEXT_CHANGED')throw e}
  updateNextStep();
  return s;
}
function renderProject(){
  $('current-project-name').textContent=project?project.positioning:'全局知识';
  window.syncComponentContext?.();
  void window.loadDesignLibrary?.();
  renderProjectDirectory();
  if(project){
    $('project-id').value=project.id;$('project-id').readOnly=true;$('positioning').value=project.positioning;$('audience').value=project.audience;$('entries').value=project.constraints.entries;$('width').value=project.constraints.minWidth;
    $('project-form-title').textContent='项目设置';$('project-status').textContent='已保存 · 版本 '+project.revision+' · '+project.status;
    $('project-assets').replaceChildren();node('h3',project.positioning,$('project-assets'));node('p','使用者：'+project.audience,$('project-assets'));node('p','已采用 '+(project.refs||[]).length+' 条固定版本知识，'+(project.assets||[]).length+' 项交付。',$('project-assets'));
    const adopted=node('details',undefined,$('project-assets'));node('summary','查看已采用的知识（'+(project.refs||[]).length+'）',adopted);
    (project.refs||[]).forEach((r,index)=>button('查看知识卡 '+(index+1)+' · v'+r.revision,adopted,async()=>{view('knowledge');await showCard(r)}))
  }else{
    $('project-form-title').textContent='创建项目';$('project-status').textContent='';$('project-assets').textContent='当前使用全局知识。生成设计前，请创建或选择项目。';
  }
}
function resetContext(){
  $('requirement-browser').close();document.querySelector('.design-shell').classList.remove('has-session');
  if(document.activeElement&&document.activeElement.closest&&document.activeElement.closest('#chat-form'))document.activeElement.blur();
  contextEpoch++;currentSource=card=brief=set=spec=artifact=null;discoveryJobs=[];discoveryRepos=[];requirementSessions=[];requirementSession=undefined;requirementJobs=[];currentAskJob=undefined;products=[];productJobs=[];productDetail=undefined;briefPrepared=undefined;preparedSessionHash=undefined;matrixDirty=false;pendingRequirement=undefined;lastAsk=undefined;answerSubmitting=false;pageNo=1;tasks=[];correctionNotice='';lastQuestionSignature='';lastMatrixSignature='';lastEditorSignature='';
  for(const id of ['source-title','source-meta','source-body','draft-list','card-detail','cards','basis','design-gallery','selected-spec','implementation','source-jobs','design-tasks','project-assets','discovery-jobs','discovery-repos','requirement-sessions','requirement-jobs','chat-history','question-list','matrix-rows','questions-editor','requirements-basis','requirements-generate','product-list','product-detail','drama-list','drama-detail','video-jobs'])$(id)?.replaceChildren();
  $('source-title').textContent='原文与提炼结果';$('source-body').classList.add('empty');$('source-body').textContent='选择一条参考，查看固定快照和知识草稿。';
  $('card-detail').classList.add('empty');$('card-detail').textContent='选择知识卡，查看结论、适用条件、证据和版本。';
  $('chat-history').classList.add('empty');$('chat-history').textContent='多轮问答会保留在这里；纠正以追加记录显示。';
  $('requirement-session-title').textContent='未选择会话';$('chat-call-state').textContent='';$('matrix-state').textContent='逐行确认后再生成';$('requirements-status').textContent='选择项目后创建需求会话';
  $('brief-actions').hidden=$('selected-spec').hidden=$('implementation').hidden=$('requirements-generate').hidden=$('product-detail').hidden=true;
  $('cancel-requirement').hidden=$('retry-requirement').hidden=true;$('correction-impact').hidden=true;
  for(const id of ['query','domain','scope-filter','source-filter','design-request','requirement-title','discovery-directions','discovery-query','chat-input'])$(id).value='';
  $('chat-reply').replaceChildren(new Option('不指定具体问题',''));$('chat-correct').replaceChildren(new Option('不纠正',''));$('chat-target-hint').textContent='';
  $('direct-design').open=false;$('source-form').reset();if(typeof studioSettings!=='undefined'&&studioSettings)$('source-scope').value=studioSettings.knowledge.defaultScope;$('source-type').onchange();$('discovery-form').reset();$('requirement-create').reset();$('chat-form').reset();
  $('card-total').textContent='0 张知识卡';$('page-label').textContent='第 1 页';$('image-dialog').close();$('full-image').removeAttribute('src');$('image-title').textContent='';
  $('answer-progress').textContent='已答 0 / 0';$('question-count').textContent='0 题';$('matrix-count').textContent='0 条';setDesignStep('questions',false);note('');
}
function syncCompose(){
  syncQuestionControls();
  const d=currentDrafts();
  if(document.activeElement!==$('chat-input'))$('chat-input').value=d.supplement||'';
  $('chat-target-hint').textContent=$('chat-correct').value?'将追加一条纠正记录，旧轮保留。':$('chat-reply').value?'正在针对所选问题补答。':'';
}
function currentDrafts(){
  const key=(project?.id||'global')+'::'+(requirementSession?.id||'none');
  if(!draftStore[key])draftStore[key]={answers:{},touched:{},editing:{},custom:{},feedback:{},feedbackOpen:{},corrects:{},supplement:''};
  return draftStore[key];
}
$('project-select').onchange=run(async()=>{
  const id=$('project-select').value;resetContext();await api('project.activate',{id});project=projects.find(p=>p.id===id);await refresh();if(location.hash==='#knowledge')await browse();
});
$('new-project').onclick=run(async()=>{resetContext();project=null;await api('project.activate',{id:null});$('project-form').reset();$('project-id').readOnly=false;$('project-form-title').textContent='创建项目';$('project-status').textContent='';$('project-select').value='';view('projects');$('project-editor').open=true;$('positioning').focus()});
$('project-form').onsubmit=run(async()=>{
  project=await api('project.save',{id:$('project-id').value,positioning:$('positioning').value,audience:$('audience').value,constraints:{...project?.constraints,platform:project?.constraints?.platform||'desktop',entries:Number($('entries').value),minWidth:Number($('width').value),hard:project?.constraints?.hard||[]},tokens:project?.tokens||{background:'#F4F2F8',surface:'#FFFFFF',text:'#292438',accent:'#7052A3',spacing:16,radius:12,font:'PingFang SC, system-ui, sans-serif',motion:100},expectedRevision:project?.revision});
  await refresh();$('project-editor').open=false;note('项目已保存，可以开始设计。');
});
['archive','restore','delete'].forEach(action=>$(action).onclick=run(async()=>{if(!project)throw Error('请先选择项目');if(action==='delete'&&!confirm('将当前项目移入回收站，保留全局知识和历史。继续？'))return;await api('project.lifecycle',{action,projectRef:project});await refresh()}));
$('video-transcript').oninput=()=>{$('video-transcript').dataset.sourceUrl=$('source-input').value.trim()};
$('source-input').addEventListener('input',()=>{const t=$('video-transcript');if(t.value&&t.dataset.sourceUrl&&t.dataset.sourceUrl!==$('source-input').value.trim()){t.value='';t.dataset.sourceUrl='';$('video-audio-authorized').checked=false;note('链接已改变，请为新视频补充对应字幕。')}});
$('source-type').onchange=()=>{const upload=$('source-type').value==='markdown';$('upload-label').hidden=!upload;$('source-value-label').hidden=upload;$('source-input').required=!upload;$('video-transcript-label').hidden=$('source-type').value!=='douyin';$('video-audio-label').hidden=$('source-type').value!=='douyin'};
$('source-form').onsubmit=run(async()=>{
  const type=$('source-type').value;let input;
  if(type==='douyin'){await api('studio.video.ingest',{url:$('source-input').value,transcript:$('video-transcript').value,audioAuthorized:$('video-audio-authorized').checked,domain:$('source-domain').value,scope:$('source-scope').value});$('video-transcript').value='';$('video-audio-authorized').checked=false;await refresh();setCollectTab('records');note('视频已提交提取，资源关联与入库状态会保留记录。');return}
  if(type==='markdown'){const f=$('source-file').files[0];if(!f)throw Error('请选择 Markdown 文件');input={type:'text',text:await f.text(),fileName:f.name,format:'markdown'}}
  else if(type==='text')input={type,text:$('source-input').value};
  else{const url=$('source-input').value.trim();input={type:/^https:\/\/github\.com\//.test(url)?'github':'webpage',url,includeSkills:true}}
  await api('studio.ingest',{input,domain:$('source-domain').value,scope:$('source-scope').value});
  await refresh();setCollectTab('records');note('参考已提交，正在解析并提炼；可离开本页后回来查看。');
});
async function showSource(t){
  setCollectTab('records');document.querySelector('.source-panel').open=true;
  currentSource=t;const v=await api('studio.source',{snapshotId:t.snapshotId});
  $('source-title').textContent=v.manifest.meta?.title||v.manifest.canonicalUrl||'导入的参考';
  $('source-meta').textContent=v.manifest.sourceType+' · '+v.text.split('\n').length+' 行 · 固定快照';
  $('source-body').classList.remove('empty');$('source-body').textContent=v.text.split('\n').map((l,i)=>(i+1)+'  '+l).join('\n');
  $('draft-list').replaceChildren();const drafts=await api('studio.drafts',{taskId:t.id});for(const d of drafts)renderDraft(d);
  if(!drafts.length)node('p',t.message||'草稿尚未生成；完成后可重新打开。',$('draft-list'),'hint');
}
function field(parent,title,value,rows){const l=node('label',title,parent),e=node(rows?'textarea':'input',undefined,l);if(rows)e.rows=rows;e.value=value||'';return e}
function cardFields(parent,data){return{title:field(parent,'知识标题',data.title),intent:field(parent,'何时使用',data.intent,2),claim:field(parent,'结论',data.claim||data.body,3),conditions:field(parent,'适用条件',data.conditions,2),counterexample:field(parent,'反例与失效条件',data.counterexample,2)}}
function values(fields){return Object.fromEntries(Object.entries(fields).map(([k,e])=>[k,e.value]))}
function renderDraft(d){
  const box=node('article',undefined,$('draft-list'),'surface draft-card');
  node('span',stages[d.status]||d.status,box,'tag');node('h2',d.title||'知识草稿',box);
  const f=cardFields(box,d);node('p','证据：'+(d.evidence||[]).map(e=>e.locator.kind+' '+e.locator.value+' · '+(e.quote||'')).join('；'),box,'hint');
  if(d.status==='needs_review'){
    const actions=node('div',undefined,box,'actions');
    button('确认入库',actions,async()=>{
      try{await api('studio.confirm',{ref:d,fields:values(f)})}
      catch(error){
        if(error.code==='EXACT_DUPLICATE'&&error.details?.opponent){
          const opponent=await api('studio.card',{ref:error.details.opponent}),compare=node('div',undefined,box,'surface');
          node('h3','已有知识对照',compare);node('p',opponent.card.title,compare);node('p',opponent.card.body,compare);node('p','当前草稿：'+f.claim.value+'；'+f.conditions.value,compare);
          button('查看并复用已有知识',compare,async()=>{await api('studio.reject',{ref:d});view('knowledge');await browse();await showCard(opponent.card);note('已保留并复用现有知识，未重复入库。')});
          button('放弃本次草稿',compare,async()=>{await api('studio.reject',{ref:d});await showSource(currentSource)});note(error.message);return;
        }
        throw error;
      }
      await refresh();await showSource(currentSource);note('知识已入库，可到知识库浏览、编辑和采用。');
    });
    button('保存草稿',actions,async()=>{await api('studio.draft.save',{ref:d,fields:values(f)});await showSource(currentSource)});
    button('拒绝草稿',actions,async()=>{await api('studio.reject',{ref:d});await showSource(currentSource)},'danger');
  }
}
async function browse(){
  const r=await api('studio.cards',{query:$('query').value,...($('domain').value?{domain:$('domain').value}:{}),...($('scope-filter').value?{scope:$('scope-filter').value}:{}),source:$('source-filter').value,page:pageNo});
  $('cards').replaceChildren();$('card-total').textContent=r.total+' 张知识卡';$('page-label').textContent='第 '+pageNo+' 页';$('prev-page').disabled=pageNo===1;$('next-page').disabled=pageNo*10>=r.total;
  if(!r.cards.length)node('p','没有匹配的知识。试试其他问法，或先添加参考。',$('cards'),'empty');
  r.cards.forEach(c=>{const row=node('article',undefined,$('cards'));node('span',({ui:'界面',product:'产品',tech:'技术',km:'知识',drama:'短剧'}[c.domain]||c.domain)+' · v'+c.revision,row,'tag');button(c.title,row,()=>showCard(c),'link');node('p',c.intent,row);node('small',(c.scope==='global'?'全局知识':'项目私有')+' · '+({active:'可用',archived:'已归档',deprecated:'已停用'}[c.status]||c.status),row)});
}
$('search-form').onsubmit=run(async()=>{pageNo=1;await browse()});
$('browse').onclick=run(async()=>{$('query').value='';pageNo=1;await browse()});
$('prev-page').onclick=run(async()=>{pageNo--;await browse()});
$('next-page').onclick=run(async()=>{pageNo++;await browse()});
async function showCard(ref){
  const data=await api('studio.card',{ref});card=data.card;const box=$('card-detail');box.classList.remove('empty');box.replaceChildren();
  node('h2',card.title,box);window.renderComponentKnowledge?.(card,box);node('p','固定版本 '+card.revision+' · '+({documented:'有原文依据',tested:'已测试',observed:'观察记录',inferred:'待核实推断'}[card.evidenceStrength]||card.evidenceStrength)+' · 置信度 '+card.confidence,box,'muted');
  const hist=node('label','查看历史版本',box),sel=node('select',undefined,hist);(data.history||[card]).forEach(c=>sel.add(new Option('版本 '+c.revision,c.contentHash)));sel.value=card.contentHash;sel.onchange=run(()=>showCard(data.history.find(c=>c.contentHash===sel.value)));
  const columns=node('div',undefined,box,'card-columns'),editor=node('div',undefined,columns),evidencePanel=node('div',undefined,columns,'card-evidence');
  const reading=node('div',undefined,editor,'knowledge-reading');
  for(const [title,text]of [['何时使用',card.intent],['结论',card.claim||card.body],['适用条件',card.conditions],['反例与边界',card.counterexample]]){node('h3',title,reading);node('p',text||'尚未补充',reading)}
  const a=node('div',undefined,editor,'actions'),edit=node('details',undefined,editor,'knowledge-edit');node('summary','编辑这条知识',edit);const f=cardFields(edit,card);
  button('保存新版本',edit,async()=>{const r=await api('studio.card.save',{ref:card,fields:values(f)});await showCard(r.card);await browse();note('已保存新版本；原版本及来源快照保留。')},'');
  button('用于当前项目',a,async()=>{if(!project)throw Error('请先选择项目');await api('studio.adopt',{ref:card});await refresh();note('已固定采用知识版本，可在设计依据中查看。')});
  node('h3','原文证据',evidencePanel);
  for(const s of data.sources||[]){
    node('p',(s.manifest.canonicalUrl||s.manifest.sourceType)+' · '+s.evidence.locator.kind+' '+s.evidence.locator.value,evidencePanel,'hint');
    const p=node('div',undefined,evidencePanel,'source-text'),loc=s.evidence.locator;let start=1,end=s.text.split('\n').length;if(loc.kind==='lines')[start,end]=loc.value.split('-').map(Number);
    s.text.split('\n').forEach((l,i)=>node(i+1>=start&&i+1<=end?'mark':'span',(i+1)+'  '+l+'\n',p));
    requestAnimationFrame(()=>{const mark=p.querySelector('mark');if(mark)p.scrollTop+=mark.getBoundingClientRect().top-p.getBoundingClientRect().top-p.clientHeight/3});
  }
  node('h3','被项目采用',editor);node('p',(data.usedBy||[]).map(p=>p.positioning).join('、')||'当前可见项目尚未采用',editor);
}
function renderImplementation(report){
  const box=$('implementation');box.hidden=false;box.replaceChildren();node('h2','交互页面与验收',box);node('p','工件版本 '+artifact.revision+' · 来源规范 '+artifact.specRef.id,box,'muted');
  button('对话修改此页面',box,()=>openRevision('artifact',artifact.id),'secondary');
  button('打开交互页面',box,async()=>{const r=await api('preview',{kind:'artifact',ref:artifact});window.open(r.url,'_blank','noopener,noreferrer')});
  if(report){
    const comparison=node('section',undefined,box);node('h3','设计图与实现截图对照',comparison);
    if(spec&&set&&report.specRef?.contentHash===spec.contentHash&&spec.designSetRef?.contentHash===set.contentHash){
      const pair=node('div',undefined,comparison,'comparison-grid'),design=node('figure',undefined,pair);node('figcaption','选定设计 · 默认状态',design);
      const image=node('img',undefined,design);image.src=assetURL(set,spec.candidateId,'default.png');image.alt='选定设计图';image.onclick=()=>openImage(image.src,'选定设计 · 默认状态');
      const actual=node('figure',undefined,pair);node('figcaption','实际实现 · 浏览器检查截图',actual);
      if(report.items.some(i=>(i.evidenceFiles||[]).length)){const shot=node('img',undefined,actual);shot.src='/kb-app/verification-image?'+new URLSearchParams({project:project.id,run:report.id,revision:report.revision,hash:report.contentHash,width:1440});shot.alt='实际实现截图';shot.onclick=()=>openImage(shot.src,'实际实现 · 浏览器检查截图');shot.onerror=()=>{shot.remove();node('p','截图缺失或内容已变化，请重新验收后查看。',actual,'hint')}}
      else node('p','此历史报告尚未固定截图哈希，请重新验收后查看。',actual,'hint');
    }else node('p','当前规范与此历史报告不匹配，请按当前规范生成或重新验收。',comparison,'hint');
    if(report.designComparison)node('p','选定源：'+report.designComparison.selectedSourceHash+'；实现源：'+report.designComparison.implementedSourceHash,comparison,'trace');
    node('h3',(report.compatibility?.applicable===false?'历史报告已失效 · ':'')+({passed:'已通过',failed:'未通过',needs_confirmation:'待确认'}[report.overall]||report.overall),box);
    const stageName=s=>({completed:'已完成',unavailable:'不可用',incomplete:'检查不完整'}[s]||'待确认');
    node('p','浏览器：'+stageName(report.stages.browser)+'；独立语义评审：'+stageName(report.stages.semantic),box);
    const table=node('table',undefined,box),head=node('tr',undefined,table);['检查项','结果','原因 / 实际值'].forEach(s=>node('th',s,head));
    for(const i of report.items){const r=node('tr',undefined,table);node('td',({overflow:'页面无横向溢出',table:'业务表格可见',navigation:'导航入口可达',empty:'筛选空态','filter-cycle':'筛选与重置',console:'页面运行无错误',accessibility:'表单与表格可访问性','design-visual-match':'设计图一致性','business-semantic':'业务语义','system-browser-coverage':'必需检查完整性','system-overflow':'页面无横向溢出','system-navigation':'导航入口可达','system-table':'业务表格可见','system-filter-cycle':'筛选与重置','system-a11y':'表单与表格可访问性','system-console':'页面运行无错误'}[i.id]||i.id)+(i.viewport?' · '+i.viewport.width+'×'+i.viewport.height:''),r);node('td',({pass:'通过',fail:'失败',unknown:'待确认'}[i.status]||i.status),r);node('td',i.reason||JSON.stringify(i.actual),r)}
    const f=field(box,'修订要求','',2);
    button('按要求修订并重新验收',box,async()=>{if(!f.value.trim())throw Error('请描述修订要求');await api('studio.implement',{specRef:spec,revisionRequest:f.value});await refresh()});
    button('重新验收当前页面',box,async()=>{await api('studio.verify',{artifactRef:artifact,specRef:spec});await refresh()});
  }
}
$('design-form').onsubmit=run(async()=>{
  if(!project){view('projects');throw Error('请先创建或选择项目，再描述设计任务。')}
  brief=await api('studio.brief',{request:$('design-request').value,count:Number($('variant-count').value)});
  $('basis').replaceChildren();node('h3','本次设计依据',$('basis'));node('p',brief.request,$('basis'));
  for(const k of brief.knowledge||[])node('p','采用：'+k.title+'（v'+k.ref.revision+'） · '+k.reason,$('basis'));
  for(const k of brief.notUsed||[])node('p','未采用：'+k.title+' · '+k.reason,$('basis'),'muted');
  for(const x of brief.gaps||[])node('p','待验证：'+x,$('basis'),'hint');
  $('brief-actions').hidden=false;
});
$('generate-design').onclick=run(async()=>{await api('studio.design',{briefRef:brief});await refresh();note('设计任务已开始。设计图和状态图生成后会出现在下方。')});
function assetURL(setRef,candidateId,file){return '/kb-app/asset?'+new URLSearchParams({project:project.id,set:setRef.id,revision:setRef.revision,hash:setRef.contentHash,candidate:candidateId,file})}
function renderGallery(){
  $('design-gallery').replaceChildren();if(!set)return;
  const stale=set.compatibility&&set.compatibility.applicable===false;
  if(stale)node('p','此设计包绑定的需求矩阵已更新，保留为历史版本；请依据当前矩阵重新准备并生成。',$('design-gallery'),'stale-warning');
  if(!stale&&(set.exploratory||[]).length)button('重新检查现有设计', $('design-gallery'),async()=>{set=await api('studio.design.recheck',{setRef:set});await refresh();renderGallery();note('已重新检查原设计与图片，没有调用模型重新出图。')},'secondary');
  renderEvidence(set.evidence,$('design-gallery'));
  const candidates=[...(set.eligible||[]),...(set.exploratory||[])];$('design-gallery').classList.toggle('single-candidate',candidates.length<2);
  if(!candidates.length){node('p','当前设计包没有可展示的候选方案。',$('design-gallery'),'muted');return}
  for(const c of candidates){
    const box=node('article',undefined,$('design-gallery'),'design-card'),files=(c.imageManifest?.files||[]).map(f=>f.name),pngs=files.filter(f=>/\.png$/i.test(f)),defaultFile=pngs.includes('default.png')?'default.png':(pngs[0]||'');
    if(defaultFile){const image=node('img',undefined,box);image.src=assetURL(set,c.id,defaultFile);image.alt=c.title+' · 业务页面设计图';image.onclick=()=>openImage(image.src,c.title+' · 业务页面设计图')}
    else node('p','此候选没有可渲染的图片文件。',box,'hint');
    const body=node('div',undefined,box,'content');if(set.outputKind)node('span',modeNames[set.outputKind]||set.outputKind,body,'tag');if(set.requirementsRef)node('span','需求矩阵 v'+set.requirementsRef.revision,body,'tag');
    if(pngs.length>1){
      const stateLabel=node('label','预览文件',body),stateSelect=node('select',undefined,stateLabel);stateSelect.setAttribute('aria-label','预览文件');
      for(const file of pngs){const label=file==='default.png'?'默认页面':file==='empty.png'?'筛选空态':file==='selected.png'?'行选中状态':c.imageManifest.files.find(f=>f.name===file)?.stateName||file.replace(/\.png$/i,'');stateSelect.add(new Option(label,file))}
      stateSelect.onchange=()=>{const image=box.querySelector('img');if(image){image.src=assetURL(set,c.id,stateSelect.value);image.alt=c.title+' · '+stateSelect.selectedOptions[0].text}};
    }
    node('h2',c.title,body);node('p',c.rationale,body);button('对话修改此设计',body,()=>openRevision('variants',set.id,c.id),'secondary');
    if(set.requirementsRef&&Array.isArray(set.requirementMatrix)){const confirmed=set.requirementMatrix.filter(r=>r.status==='confirmed'&&!r.needsReview);node('p','绑定确认需求 '+confirmed.length+' 条：'+confirmed.map(r=>r.id).join('、'),body,'hint')}
    const trace=node('details',undefined,body,'trace');node('summary','图源、视口与依据',trace);node('p','设计源 SHA-256：'+c.htmlHash,trace);node('p','图源 SHA-256：'+c.imageManifest?.sourceHash,trace);node('p','检查视口：'+(set.viewports||[c.imageManifest?.viewport]).map(v=>v.width+'×'+v.height).join('、'),trace);
    for(const file of files)node('p',file+' · '+(c.imageManifest.files.find(f=>f.name===file)?.hash||''),trace);
    node('p','采用知识：'+(c.knowledgeRefs||[]).map(k=>k.id+' · v'+k.revision+' · '+k.contentHash).join('；'),trace);
    if(set.scenarioHash)node('p','实际场景内容：'+set.scenarioHash+'；对照状态：'+(set.comparisonStatus==='comparable'?'同数据、构图差异已检查':'修订后需重新核查对照'),trace);
    if(c.imageManifest?.stateCoverage)node('p','必要状态图：'+(c.imageManifest.stateCoverage.complete?'已按确认步骤到达并留图':'存在未到达状态，请查看验收差距'),body,'hint');
    if(c.imageManifest?.knowledgeRefs)node('p','图包知识：'+c.imageManifest.knowledgeRefs.map(k=>k.id+' · v'+k.revision).join('；'),trace);
    node('p','取舍：'+c.tradeoff,body,'muted');node('p',c.eligibility==='eligible'?'最低规则通过 · 等待视觉核查':'待核查 / 不可选定',body,c.eligibility==='eligible'?'status-completed':'status-failed');
    for(const gap of c.acceptanceGaps||[])node('p',(gap.requirementId?'['+gap.requirementId+'] ':'')+(gap.reason==='state_evidence_required'?'缺少与当前验收步骤对应的状态图，请重新生成此方案。':gap.reason==='confirmed_acceptance_contract_required'?'缺少已确认的行为验收契约，请回到需求矩阵补充步骤和结果。':gap.status==='fail'?'验收断言未通过，请检查实际动作与结果。':'此项尚无法自动验证，请核对验收方式。')+(gap.acceptance?' 原验收：'+gap.acceptance:''),body,'stale-warning');
    if((c.acceptanceGaps||[]).some(g=>g.reason==='confirmed_acceptance_contract_required'))button('核对验收步骤',body,()=>setDesignStep('matrix'),'secondary');
    const actions=node('div',undefined,body,'actions');
    for(const file of pngs){const a=node('a',(file==='default.png'?'默认图':c.imageManifest.files.find(f=>f.name===file)?.stateName||file.replace(/\.png$/i,''))+' PNG',actions);a.href=assetURL(set,c.id,file);a.download=c.id+'-'+file}
    if(files.includes('design.html')){const a=node('a','HTML 设计源',actions);a.href=assetURL(set,c.id,'design.html');a.download=c.id+'.html'}
    if(pngs.length)button('放大查看',actions,()=>openImage(assetURL(set,c.id,defaultFile),c.title));
    if(set.outputKind==='demo')button('打开交互预览',actions,async()=>{const r=await api('preview',{kind:'variants',ref:set,candidateId:c.id});window.open(r.url,'_blank','noopener,noreferrer')});
    const modeLabel=node('label','选择记录类型',body),mode=node('select',undefined,modeLabel);mode.add(new Option('工程回放（不代表真人认可）','engineering'));mode.add(new Option('真人主动选图（自行声明）','human'));
    if(c.eligibility==='eligible'&&!stale)button('选定此图并签发规范',body,async()=>{const why=prompt('请说明选择理由（按所选记录类型保存）');if(!why?.trim())return;$('selected-spec').hidden=true;$('implementation').hidden=true;const r=await api('studio.select',{setRef:set,candidateId:c.id,why,selectionMode:mode.value});spec=r.spec;await refresh();renderSpec()},'');
    else if(c.eligibility==='eligible')node('p','需求变化后不能继续用旧设计签发规范。',body,'hint');
  }
}
function openImage(src,title){$('image-title').textContent=title;$('full-image').src=src;$('image-dialog').showModal()}
$('close-image').onclick=()=>$('image-dialog').close();
function renderSpec(){
  const box=$('selected-spec');box.hidden=false;box.replaceChildren();node('h2','已选设计与详细规范',box);node('p','规范 '+spec.id+' · v'+spec.revision+' · 已绑定选图与知识版本。',box,'muted');
  if(spec.requirementsRef)node('p','绑定需求矩阵 '+spec.requirementsRef.id+' · v'+spec.requirementsRef.revision+' · '+(modeNames[spec.outputKind]||spec.outputKind||'')+(spec.compatibility?.applicable===false?' · 需求已变化，此规范不能继续签发':''),box,spec.compatibility?.applicable===false?'stale-warning':'hint');
  node('p','设计源：'+spec.designSourceHash,box,'trace');
  const decision=project?.decisions?.find(d=>d.specRef?.contentHash===spec.contentHash);node('p','选择记录：'+({engineering:'工程回放（不代表真人认可）',human:'真人主动选择（自行声明）'}[decision?.selectionMode]||'历史记录未声明（不算真人认可）'),box,'muted');
  const g=node('div',undefined,box,'spec-grid');
  for(const [k,v] of Object.entries(spec.readableSections||{})){const e=node('div',undefined,g);node('h3',({layout:'布局',hierarchy:'层级',components:'组件',states:'状态',motion:'动效',responsive:'响应式'}[k]||k),e);node('p',typeof v==='string'?v:JSON.stringify(v),e)}
  if(spec.compatibility?.applicable===false)node('p','需求已变化，此规范不能继续用于生成；请依据当前矩阵重新准备和生成。',box,'stale-warning');
  else button('按选定设计生成交互页面',box,async()=>{await api('studio.implement',{specRef:spec});await refresh();note('已开始真实生成，完成后自动登记页面与验收结果。')},'');
}
function capabilityText(value){if(value===undefined||value===null)return '';if(typeof value==='string')return value;if(typeof value==='number'||typeof value==='boolean')return String(value);if(typeof value==='object')return String(value.version||value.name||value.tag||value.id||JSON.stringify(value));return String(value)}
async function capability(){try{const r=await api('studio.capabilities');$('capability-state').replaceChildren();const version=capabilityText(r.version||r.dsh),error=capabilityText(r.error?.message||r.error?.code||r.error);node('p','DSH：'+(r.available?(version||'已连接'):(error||'未就绪')),$('capability-state'));node('p','默认模型：'+capabilityText(r.default_model||'opencode-go/deepseek-v4.1-flash'),$('capability-state'));node('p','独立评审：'+(r.isolationVerified?'隔离探针已验证':'尚未完成隔离探针'),$('capability-state'))}catch(e){$('capability-state').textContent='模型调用不可用：'+e.message}}
$('probe-isolation').onclick=run(async()=>{await api('studio.probe');await capability();note('隔离探针已完成，查看能力结果。')});
async function refreshDiscovery(){
  if(discoveryLoading)return;discoveryLoading=true;
  try{const result=await api('studio.discovery.list');discoveryJobs=Array.isArray(result?.jobs)?result.jobs:[];discoveryRepos=Array.isArray(result?.repositories)?result.repositories:[];renderDiscovery()}
  catch(error){if(error.code==='CONTEXT_CHANGED'||['UNKNOWN_ACTION','INVALID_ACTION'].includes(error.code))return;if(document.querySelector('[data-panel=ingest]')?.hidden===false&&!$('notice').textContent)note('发现记录暂时不可用：'+error.message)}
  finally{discoveryLoading=false}
}
function discoveryPhase(job){
  const active=['queued','running'].includes(job.status),finished=['completed','partial'].includes(job.status),results=Array.isArray(job.results)?job.results:[],counts=(Number(job.imported)||0)+(Number(job.reused)||0)+(Number(job.needsReview)||0),searched=Boolean((job.searchQueries||[]).length||results.length||finished),extracted=Boolean(results.some(r=>r.extractionTaskId||['imported','reused','needs_review','partial','failed','skipped'].includes(r.status))||finished||counts),ingested=Boolean(counts||finished);
  return [['搜索',searched,active&&!searched],['来源快照与提炼',extracted,active&&searched&&!extracted],['自动入库 / 待复核',ingested,active&&extracted&&!ingested]];
}
function renderDiscovery(){
  const box=$('discovery-jobs');if(!box)return;box.replaceChildren();const jobs=discoveryJobs||[];
  if(!jobs.length)node('p','还没有自动发现任务。填写方向后开始；已有任务、失败原因和多方向仓库也会在这里显示。',box,'muted');
  for(const job of jobs){
    const card=node('article',undefined,box,'discovery-job');node('b','GitHub 发现 · '+(stages[job.status]||job.status),card,['failed','partial'].includes(job.status)?'status-failed':job.status==='completed'?'status-completed':'');
    node('p',job.message||'等待执行。',card);
    const strip=node('div',undefined,card,'step-strip');for(const [label,done,running] of discoveryPhase(job))node('span',label,strip,'step'+(done?' done':running?' active':''));
    const input=job.input||{};node('p','方向：'+(input.directions||[]).join('、')+(input.query?' · 检索式：'+input.query:' · 检索式由 AI 生成')+(input.scope?' · '+(input.scope==='global'?'全局知识':'项目私有'):''),card,'hint');
    if((job.searchQueries||[]).length){const plan=node('p','实际检索：'+job.searchQueries.map(q=>q.query).join('；'),card,'hint');plan.classList.add('discovery-url')}
    node('p','自动入库 '+(job.imported||0)+' · 复用 '+(job.reused||0)+' · 待复核 '+(job.needsReview||0),card,'hint');
    for(const result of job.results||[]){
      const row=node('article',undefined,card,'discovery-result'),head=node('div',undefined,row);node('b',result.name||result.repoKey,head);
      const link=node('a',' 打开仓库',head);link.href=result.url||'#';link.target='_blank';link.rel='noopener noreferrer';directionTag(head,result.directions);
      node('p',(outcomeNames[result.status]||result.status)+' · '+(result.reason||'处理中'),row,['failed','needs_review','partial'].includes(result.status)?'status-failed':'hint');
      if(result.status==='needs_review')node('p','未自动入库：证据不足、低置信度或疑似冲突，需到来源与草稿中复核。',row,'stale-warning');
      const resultActions=node('div',undefined,row,'actions');
      for(const [index,ref] of (result.cardRefs||[]).entries())button('查看知识卡 '+(index+1),resultActions,async()=>{view('knowledge');await browse();await showCard(ref)});
      if(result.extractionTaskId)button('查看来源与待复核草稿',resultActions,async()=>{const task=await api('studio.task',{id:result.extractionTaskId});if(!task?.snapshotId)throw Error(task?.message||'这个仓库尚未固定来源快照，暂时无法查看原文与草稿。');view('ingest');await showSource(task)});
      if(result.url)node('p',result.url,row,'discovery-url muted');
    }
    const actions=node('div',undefined,card,'actions');
    if(['queued','running'].includes(job.status))button('取消发现',actions,async()=>{await api('studio.discovery.cancel',{id:job.id});note('发现任务已取消；此前已入库的知识保留。');await refreshDiscovery()});
    if(['failed','partial','cancelled','interrupted'].includes(job.status))button('按原方向重试',actions,async()=>{await api('studio.discovery.retry',{id:job.id});note('已按原方向重新开始发现。');await refreshDiscovery()});
    if(job.previousJobId)node('span','重试自 '+job.previousJobId,actions,'muted');
  }
  const repos=discoveryRepos||[],repoBox=$('discovery-repos');
  if(repoBox){
    repoBox.replaceChildren();
    if(repos.length){
      node('h3','已发现仓库与方向标签',repoBox);const grid=node('div',undefined,repoBox,'discovery-repos');
      for(const repo of repos){const card=node('article',undefined,grid,'repo-card'),head=node('div',undefined,card);node('b',repo.name||repo.repoKey,head);directionTag(head,repo.directions);node('p',(repo.scope==='global'?'全局知识':'项目私有')+' · '+(stages[repo.status]||repo.status),card,'hint');const link=node('a','打开仓库',card);link.href=repo.url;link.target='_blank';link.rel='noopener noreferrer';for(const [index,ref] of (repo.cardRefs||[]).entries())button('查看知识卡 '+(index+1),card,async()=>{view('knowledge');await browse();await showCard(ref)})}
    }
  }
}
async function submitDiscovery(){
  const raw=$('discovery-directions').value,directions=raw.split(/[\n,，;；]+/).map(s=>s.trim()).filter(Boolean).filter((v,i,a)=>a.indexOf(v)===i);
  if(!directions.length)throw Error('请至少填写一个研究方向。');if(directions.length>8)throw Error('最多填写 8 个研究方向。');
  const scope=$('discovery-scope').value;if(scope==='project'&&!project)throw Error('项目私有发现需要先选择项目。');
  const args={directions,domain:$('discovery-domain').value,scope,limit:Number($('discovery-limit').value)},query=$('discovery-query').value.trim();if(query)args.query=query;
  await api('studio.discovery.start',args);note('已开始按方向发现 GitHub 仓库；搜索、快照、提炼和入库进度会显示在这里。');await refreshDiscovery();
}
$('discovery-form').onsubmit=run(submitDiscovery);
function clearRequirementWorkspace(message){
  document.querySelector('.design-shell').classList.remove('has-session');
  requirementSessions=[];requirementSession=undefined;requirementJobs=[];currentAskJob=undefined;products=[];productJobs=[];productDetail=undefined;briefPrepared=undefined;preparedSessionHash=undefined;matrixDirty=false;pendingRequirement=undefined;lastAsk=undefined;lastQuestionSignature='';lastMatrixSignature='';lastEditorSignature='';
  for(const id of ['requirement-sessions','requirement-jobs','chat-history','question-list','matrix-rows','questions-editor','requirements-basis','requirements-generate','product-list','product-detail','drama-list','drama-detail'])$(id)?.replaceChildren();
  if($('chat-history')){$('chat-history').classList.add('empty');$('chat-history').textContent='多轮问答会保留在这里；纠正以追加记录显示。'}
  $('requirements-generate').hidden=true;$('product-detail').hidden=true;$('requirement-session-title').textContent='未选择会话';$('chat-call-state').textContent='';$('matrix-state').textContent='逐行确认后再生成';$('requirements-status').textContent=message||'选择项目后创建需求会话';$('cancel-requirement').hidden=true;$('retry-requirement').hidden=true;$('correction-impact').hidden=true;
  $('answer-progress').textContent='已答 0 / 0';$('question-count').textContent='0 题';$('matrix-count').textContent='0 条';$('history-count').textContent='0 轮';$('chat-input').value='';$('chat-reply').replaceChildren(new Option('不指定具体问题',''));$('chat-correct').replaceChildren(new Option('不纠正',''));
  const pending=document.getElementById('load-pending-requirements');if(pending)pending.remove();updateNextStep();
}
async function refreshRequirements(){
  if(!project){clearRequirementWorkspace('选择项目后可创建需求会话。');return}
  const data=await api('studio.requirements.list');requirementSessions=Array.isArray(data?.sessions)?data.sessions:[];requirementJobs=Array.isArray(data?.jobs)?data.jobs:[];
  if(currentAskJob){const latest=requirementJobs.find(j=>j.id===currentAskJob.id);if(latest)currentAskJob=latest}
  renderRequirementSessions();renderRequirementJobs();$('session-count').textContent=String(requirementSessions.length);
  let id=requirementSession?.id;
  if(!id||!requirementSessions.some(s=>s.id===id)){const remembered=savedRequirementId();id=requirementSessions.some(s=>s.id===remembered)?remembered:(requirementSessions[0]?.id||'')}
  if(id){rememberRequirement(id);await loadRequirement(id)}
  else{document.querySelector('.design-shell').classList.remove('has-session');requirementSession=undefined;renderRequirementSessions();$('requirement-session-title').textContent='未选择会话';$('chat-history').classList.add('empty');$('chat-history').textContent='新建需求会话后，AI 会结合项目与知识分批追问。';$('requirements-status').textContent='尚未创建需求会话';$('matrix-rows').replaceChildren();$('questions-editor').replaceChildren();$('question-list').replaceChildren();$('answer-progress').textContent='已答 0 / 0';renderGeneration();syncCompose();updateNextStep()}
}
async function loadRequirement(id){$('requirement-browser').close();const data=await api('studio.requirements.get',{id});if(!data?.session)return;const changedSession=requirementSession?.id!==data.session.id;if(changedSession){briefPrepared=undefined;preparedSessionHash=undefined;$('requirements-save-status').textContent='检查要求后，点击确认并继续。';$('questions-guidance').hidden=true}applyRequirement(data.session,Array.isArray(data.jobs)?data.jobs:[]);if(data.brief){briefPrepared=data.brief;preparedSessionHash=currentRequirementHash(data.session)}renderBasis();renderGeneration();updateNextStep()}
function applyRequirement(session,jobs){
  if(!session)return;
  if(requirementSession?.id===session.id&&Number(session.revision)<Math.max(Number(requirementSession.revision)||0,Number(pendingRequirement?.revision)||0))return;
  if(requirementSession&&requirementSession.id!==session.id)correctionNotice='';
  if(requirementSession?.id===session.id){
    const drafts=currentDrafts();
    for(const old of requirementSession.questions||[]){const next=(session.questions||[]).find(q=>q.id===old.id);
      if(!next||next.status==='superseded'||old.text!==next.text||JSON.stringify(old.options||[])!==JSON.stringify(next.options||[])){
        for(const field of ['answers','touched','corrects','editing','custom'])delete drafts[field][old.id];
      }
    }
  }
  const unchanged=Boolean(requirementSession&&requirementSession.id===session.id&&currentRequirementHash(requirementSession)===currentRequirementHash(session));
  const changed=Boolean(requirementSession&&!unchanged);
  if(matrixDirty&&changed){pendingRequirement=session;if(jobs.length)requirementJobs=jobs;renderRequirementSession(session,true);showPendingRequirement();return}
  pendingRequirement=undefined;const pending=document.getElementById('load-pending-requirements');if(pending)pending.remove();
  requirementSession=session;if(jobs.length)requirementJobs=jobs;renderRequirementSession(session,unchanged);syncCompose();
  if(briefPrepared&&preparedSessionHash&&preparedSessionHash!==currentRequirementHash(session)){renderBasis();renderGeneration()}
  updateNextStep();
}
function currentRequirementHash(session){return session&&(session.contentHash||String(session.revision||''))||''}
function renderRequirementSession(session,skipEditable){
  document.querySelector('.design-shell').classList.add('has-session');
  $('requirement-session-title').textContent=modeName(session.mode)+' · '+(session.title||session.id);
  $('requirements-status').textContent='版本 '+(session.revision??'?')+' · '+(session.turns||[]).length+' 轮对话 · '+(session.matrix||[]).length+' 条需求';
  renderChat(session);renderQuestionList(session,false);renderRequirementJobs();
  if(!skipEditable&&!matrixDirty){renderMatrix(session);renderQuestionEditor(session);$('matrix-state').textContent='已加载当前版本'}
  else if(matrixDirty){$('matrix-state').textContent='有未保存修改，轮询不会覆盖'}
  updateQuestionProgress();renderCorrectionImpact();renderGeneration();
}
function renderRequirementSessions(){
  const box=$('requirement-sessions');box.replaceChildren();
  if(!requirementSessions.length){node('p','还没有需求会话。',$('requirement-sessions'),'muted');return}
  for(const session of requirementSessions){
    const row=node('article',undefined,box,'session-item'+(requirementSession?.id===session.id?' active':''));
    node('span',modeName(session.mode),row,'tag');button(session.title||session.id,row,async()=>{
      if(requirementSession?.id===session.id){await loadRequirement(session.id);return}
      if(matrixDirty&&!confirm('当前矩阵有未保存修改，切换会话会丢失。继续？'))return;
      matrixDirty=false;pendingRequirement=undefined;rememberRequirement(session.id);await loadRequirement(session.id);
    },'link');
    node('small','v'+(session.revision??'?')+' · '+(session.turns||[]).length+' 轮 · '+(session.matrix||[]).length+' 条',row);
  }
}
function renderChat(session){
  const box=$('chat-history');box.replaceChildren();const turns=session.turns||[];$('history-count').textContent=turns.length+' 轮';
  if(!turns.length){box.classList.add('empty');box.textContent='多轮问答会保留在这里；纠正以追加记录显示。';return}
  box.classList.remove('empty');
  for(const turn of turns){
    const corrected=Boolean(turn.correctsTurnId),superseded=Boolean(turn.supersededBy);
    const row=node('article',undefined,box,'chat-turn '+(turn.role==='user'?'user':'assistant')+(corrected||superseded?' corrected':''));
    const meta=node('div',undefined,row);node('span',turn.role==='user'?'你':'AI 提问',meta,'chat-role');
    if(corrected)node('span','纠正前轮',meta,'tag');
    if(superseded)node('span','已被后续修正',meta,'tag');
    if(turn.replyTo){const question=(session.questions||[]).find(q=>q.id===turn.replyTo);node('span','针对问题 '+shortText(question?.text||turn.replyTo,22),meta,'tag')}
    node('p',turn.text||'',row);
    const actions=node('div',undefined,row,'turn-actions');button('纠正此轮',actions,()=>startCorrection(turn));
    if(turn.role==='assistant'){const question=(session.questions||[]).find(q=>q.sourceTurnId===turn.id);if(question)button('补答此问题',actions,()=>startReply(question))}
    if(turn.execution?.taskId)node('span','执行 '+turn.execution.taskId,actions,'muted');
  }
}
function questionSavedAnswer(q){
  if(!q||q.answerStale||q.status==='superseded')return '';
  const turns=requirementSession?.turns||[];
  if(turns.some(t=>t.id===q.sourceTurnId&&t.supersededBy))return '';
  if(typeof q.answer==='string'&&q.answer.trim()&&!turns.some(t=>t.id===q.answerTurnId&&t.supersededBy))return q.answer;
  for(const turn of [...turns].reverse()){
    if(turn.role!=='user'||turn.supersededBy)continue;
    const answer=(turn.answers||[]).find(a=>a.questionId===q.id);
    if(answer)return String(answer.value||'');
    if(turn.replyTo===q.id)return String(turn.text||'');
  }
  return '';
}
function questionAnswerTurnId(q){
  if(!q||!questionSavedAnswer(q))return '';
  if(q.answerTurnId)return q.answerTurnId;
  const turn=[...(requirementSession?.turns||[])].reverse().find(t=>t.role==='user'&&!t.supersededBy&&(t.replyTo===q.id||(t.answers||[]).some(a=>a.questionId===q.id)));
  return turn?.id||'';
}
function questionHistory(q){
  if(Array.isArray(q.answerHistory)&&q.answerHistory.length)return q.answerHistory.map(item=>typeof item==='string'?{value:item,superseded:true}:{...item,value:item.value??item.answer??item.text??'',superseded:true});
  return (requirementSession?.turns||[]).filter(t=>t.role==='user'&&(t.replyTo===q.id||(t.answers||[]).some(a=>a.questionId===q.id))).map(t=>({value:(t.answers||[]).find(a=>a.questionId===q.id)?.value||t.text,turnId:t.id,superseded:Boolean(q.answerStale||t.supersededBy||t.id!==questionAnswerTurnId(q))}));
}
function questionValue(q){
  const d=currentDrafts();
  if(Object.hasOwn(d.answers,q.id))return d.answers[q.id]||'';
  return questionSavedAnswer(q);
}
function updateQuestionProgress(){
  const questions=(requirementSession?.questions||[]).filter(q=>q.status!=='superseded');
  const answered=questions.filter(q=>questionValue(q).trim()).length;
  if($('answer-progress'))$('answer-progress').textContent='已答 '+answered+' / '+questions.length;
  if($('question-count'))$('question-count').textContent=questions.length+' 题';
  if($('matrix-count'))$('matrix-count').textContent=(requirementSession?.matrix||[]).length+' 条';
  updateNextStep();
}
function questionCopy(value){return String(value||'').replace(/turn-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi,'相关历史回答')}
function renderQuestionList(session,force){
  const box=$('question-list');if(!box)return;
  const questions=(session?.questions||[]).filter(q=>q.status!=='superseded');
  const signature=JSON.stringify({session:session?.id,questions:questions.map(q=>[q.id,q.status,q.text,q.options||[],q.answer,q.answerTurnId,q.answerStale,q.version,q.answerHistory||[]]),turns:(session?.turns||[]).map(t=>[t.id,t.role,t.replyTo,t.text,t.supersededBy])});
  updateQuestionProgress();
  if(!force&&box._signature===signature&&box.childElementCount){syncQuestionSelects(session);syncCompose();return}
  const active=document.activeElement,focusKey=focusRequest||active?.dataset?.focusKey||'',selectionStart=active&&'selectionStart'in active?active.selectionStart:null,selectionEnd=active&&'selectionEnd'in active?active.selectionEnd:null;
  const historyOpen=Boolean($('answered-questions')?.open);
  focusRequest='';box._signature=signature;box.replaceChildren();
  const d=currentDrafts();
  syncQuestionSelects(session);
  if(!questions.length){
    node('p',session?'点击“让 AI 提问”开始，不必先写一大段需求；已有目标也可以在下方补充。':'创建需求会话后，问题会显示在这里。',box,'empty');
    syncCompose();return;
  }
  const open=questions.filter(q=>q.status!=='answered'&&!(questionValue(q).trim()));
  const answered=questions.filter(q=>q.status==='answered'||Boolean(questionValue(q).trim()));
  const ordered=[...open,...answered.filter(q=>!open.includes(q))];
  const savedQuestions=ordered.filter(q=>q.status==='answered'&&!q.answerStale&&!d.touched[q.id]&&!d.editing[q.id]&&!d.feedbackOpen[q.id]);
  let answeredBox;
  if(savedQuestions.length){const details=node('details',undefined,undefined,'answered-questions');details.id='answered-questions';details.open=historyOpen;node('summary','已回答 '+savedQuestions.length+' 题 · 查看或修改',details);answeredBox=node('div',undefined,details,'question-list');box.append(details)}
  ordered.forEach((q,index)=>{
    const value=questionValue(q),saved=questionSavedAnswer(q),history=questionHistory(q),editing=Boolean(d.editing[q.id]||d.custom[q.id]||!(q.options||[]).length);
    const card=node('article',undefined,savedQuestions.includes(q)?answeredBox:box,'question-card'+(value.trim()?'':' open')+(q.answerStale?' needs-review':''));
    card.dataset.questionId=q.id;card.dataset.answered=String(Boolean(value.trim())||q.status==='answered');
    const head=node('div',undefined,card,'question-card-head');node('span',String(index+1).padStart(2,'0'),head,'question-index');node('span',q.answerStale?'需重新回答':q.status==='answered'?'已答问题':value.trim()?'本轮已选':'待回答',head,'question-state');
    if(q.sourceTurnId)node('span','来自上一轮',head);
    node('p',questionCopy(q.text),card,'question-text');if(q.answerStale)node('p','问题已修订，原答案已作废，请重新选择。',card,'stale-warning');if(q.reason)node('p',questionCopy(q.reason),card,'question-reason');
    const options=node('div',undefined,card,'question-options');
    (q.options||[]).forEach((option,optionIndex)=>{
      const chip=node('button',option,options,'option-chip');chip.type='button';chip.setAttribute('aria-pressed',String(value===option));chip.dataset.focusKey=q.id+':option:'+optionIndex;
      chip.onclick=()=>chooseAnswerOption(q,option,q.id+':option:'+optionIndex);
    });
    if(value&&!editing){const current=node('p',undefined,card,'question-answer');node('b','当前答案',current);node('span',value,current)}
    const actions=node('div',undefined,card,'question-actions');
    if(value&&!editing)button('修改回答',actions,()=>modifyAnswer(q),'secondary');
    if((q.options||[]).length&&!editing){const custom=node('button','自己写一句',actions,'quiet');custom.type='button';custom.setAttribute('aria-expanded','false');custom.dataset.focusKey=q.id+':custom';custom.onclick=()=>openCustom(q)}
    button('反馈此问题',actions,()=>toggleFeedback(q),'quiet');
    if(editing){
      const wrap=node('div',undefined,card,'answer-editor'),label=node('label',q.options?.length?'自己写一句':'回答',wrap);
      const input=node('input',undefined,label);input.type='text';input.value=Object.hasOwn(d.answers,q.id)?d.answers[q.id]:value;input.placeholder='一句话回答（可以不填）';input.dataset.answerInput=q.id;input.dataset.focusKey=q.id+':input';
      input.oninput=()=>setAnswerText(q,input.value);
      if(q.options?.length)button('收起自填',wrap,()=>{d.custom[q.id]=false;d.editing[q.id]=false;renderQuestionList(requirementSession,true);syncCompose()},'quiet');
    }
    if(d.corrects[q.id])node('p','提交修改后，这条答案会替换旧答案；相关需求将标记待复核。',card,'stale-warning');
    if(d.feedbackOpen[q.id]){
      const fb=node('div',undefined,card,'feedback-box');const label=node('label','反馈此问题',fb);const area=node('textarea',undefined,label);area.rows=2;area.value=d.feedback[q.id]||'';area.placeholder='说明问题本身需要调整的地方';area.dataset.feedbackInput=q.id;area.dataset.focusKey=q.id+':feedback-input';
      area.oninput=()=>{d.feedback[q.id]=area.value};
      node('p','反馈会随本轮提交一起发送，不计入答案数量。',fb,'hint');
    }
    if(history.length){const details=node('details',undefined,card,'answer-history');node('summary','回答历史 · '+history.length+' 次',details);const list=node('ol',undefined,details);history.forEach(item=>{const li=node('li',item.value,list);if(item.superseded){li.classList.add('superseded');node('span','已作废',li,'history-tag')}else if(item.turnId&&item.turnId===questionAnswerTurnId(q))node('span','当前有效',li,'tag')})}
  });
  if(answeredBox){box.append(answeredBox.parentElement);if(savedQuestions.length===questions.length){const ready=node('div',undefined,box,'question-complete');node('strong','本轮问题已回答',ready);node('p','可进入确认需求；需要改答案时展开上方记录。',ready);button('去确认需求',ready,()=>setDesignStep('matrix'))}}
  const target=focusKey?[...box.querySelectorAll('[data-focus-key]')].find(e=>e.dataset.focusKey===focusKey):null;
  if(target){target.focus();try{if(selectionStart!==null&&selectionStart!==undefined)target.setSelectionRange(selectionStart,selectionEnd)}catch{}}
  syncCompose();
}
function syncQuestionSelects(session){
  const reply=$('chat-reply'),correct=$('chat-correct');if(!reply||!correct)return;
  const open=(session?.questions||[]).filter(q=>q.status==='open'),replyValue=reply.value,correctValue=correct.value;
  reply.replaceChildren(new Option('不指定具体问题',''));for(const q of open)reply.add(new Option(shortText(q.text,36),q.id));reply.value=open.some(q=>q.id===replyValue)?replyValue:'';
  correct.replaceChildren(new Option('不纠正',''));for(const turn of session?.turns||[])correct.add(new Option((turn.role==='user'?'你的回答：':'AI 提问：')+shortText(turn.text,34),turn.id));correct.value=(session?.turns||[]).some(t=>t.id===correctValue)?correctValue:'';
}
function chooseAnswerOption(q,value,key){
  const d=currentDrafts(),saved=questionSavedAnswer(q);d.answers[q.id]=value;d.touched[q.id]=true;d.editing[q.id]=false;d.custom[q.id]=false;
  if(saved&&value!==saved)d.corrects[q.id]=questionAnswerTurnId(q);else delete d.corrects[q.id];
  focusRequest=key;renderQuestionList(requirementSession,true);updateQuestionProgress();syncCompose();
}
function setAnswerText(q,value){
  const d=currentDrafts(),saved=questionSavedAnswer(q);d.answers[q.id]=value;d.touched[q.id]=true;
  if(saved&&value.trim()&&value!==saved)d.corrects[q.id]=questionAnswerTurnId(q);else delete d.corrects[q.id];
  const element=[...$('question-list').querySelectorAll('.question-card')].find(card=>card.dataset.questionId===q.id);
  if(element){element.dataset.answered=String(Boolean(value.trim()));const state=element.querySelector('.question-state');if(state)state.textContent=value.trim()?'本轮已填':q.answerStale?'需重新回答':'待回答'}
  updateQuestionProgress();updateNextStep();
}
function openCustom(q){
  const d=currentDrafts();d.custom[q.id]=true;d.editing[q.id]=true;if(!Object.hasOwn(d.answers,q.id))d.answers[q.id]=questionSavedAnswer(q);
  focusRequest=q.id+':input';renderQuestionList(requirementSession,true);syncCompose();
}
function modifyAnswer(q){
  const d=currentDrafts();d.custom[q.id]=true;d.editing[q.id]=true;d.touched[q.id]=true;d.answers[q.id]=questionSavedAnswer(q);
  focusRequest=q.id+':input';renderQuestionList(requirementSession,true);syncCompose();
}
function toggleFeedback(q){
  const d=currentDrafts();d.feedbackOpen[q.id]=!d.feedbackOpen[q.id];focusRequest=d.feedbackOpen[q.id]?q.id+':feedback-input':'';renderQuestionList(requirementSession,true);syncCompose();
}
function startReply(question){if(!question)return;$('chat-reply').value=question.id;$('chat-target-hint').textContent='正在针对问题补答：'+shortText(question.text,80);$('chat-input').focus()}
function startCorrection(turn){if(!turn)return;$('chat-correct').value=turn.id;$('chat-target-hint').textContent='将追加一条纠正记录，旧轮保留：'+shortText(turn.text,80);if(turn.role==='user'){$('chat-input').value=turn.text||'';currentDrafts().supplement=turn.text||''}$('chat-input').focus()}
function renderCorrectionImpact(){
  const box=$('correction-impact');if(!box)return;box.replaceChildren();
  if(!correctionNotice&&!hasPendingReview()){box.hidden=true;return}
  box.hidden=false;
  const count=(requirementSession?.matrix||[]).filter(row=>row.needsReview).length;
  node('span',correctionNotice||('有 '+count+' 条需求因答案修正待复核；确认前不会自动生成。'),box);
  button('去核对需求',box,()=>setDesignStep('matrix'),'quiet');
}
function matrixRowId(){return 'row-'+((crypto.randomUUID&&crypto.randomUUID())||String(Date.now())+Math.random().toString(36).slice(2))}
function markMatrixDirty(){$('matrix-state').textContent='有未保存修改';$('requirements-save-status').textContent='有未保存修改，请保存草稿或确认并继续。';matrixDirty=true;renderGeneration();updateNextStep()}
function matrixRowElement(row){
  const element=node('article',undefined,undefined,'matrix-row'+(row.needsReview?' needs-review':'')),data={...row,id:row.id||matrixRowId()};
  element._matrixData=data;element.dataset.rowId=data.id;
  const dimension=node('input',undefined,element);dimension.className='matrix-dimension';dimension.value=data.dimension||'';dimension.placeholder='维度';dimension.oninput=()=>{data.dimension=dimension.value;markMatrixDirty()};
  const priority=node('select',undefined,element);priority.className='matrix-priority';for(const value of ['must','should','could'])priority.add(new Option({must:'必需',should:'建议',could:'可选'}[value],value));priority.value=data.priority||'should';priority.onchange=()=>{data.priority=priority.value;markMatrixDirty()};
  const status=node('select',undefined,element);status.className='matrix-status';for(const value of ['proposed','confirmed','unknown'])status.add(new Option({proposed:'待确认',confirmed:'已确认',unknown:'待澄清'}[value],value));status.value=data.status||'proposed';status.onchange=()=>{data.status=status.value;if(status.value==='confirmed')data.needsReview=false;markMatrixDirty();element.classList.remove('needs-review')};
  const remove=node('button','×',element,'danger remove-row');remove.type='button';remove.title='删除此行';remove.setAttribute('aria-label','删除需求 '+data.id);remove.onclick=()=>{element.remove();markMatrixDirty();if($('matrix-count'))$('matrix-count').textContent=String(element.parentElement?.querySelectorAll('.matrix-row').length||0)};
  const requirementLabel=node('label','需求描述',element,'matrix-field'),requirement=node('textarea',undefined,requirementLabel);requirement.className='matrix-requirement';requirement.rows=2;requirement.value=data.requirement||'';requirement.placeholder='可执行的需求';requirement.oninput=()=>{data.requirement=requirement.value;element._invalidateAcceptance?.();markMatrixDirty()};
  const acceptanceLabel=node('label','怎样算完成',element,'matrix-field'),acceptance=node('textarea',undefined,acceptanceLabel);acceptance.className='matrix-acceptance';acceptance.rows=2;acceptance.value=data.acceptance||'';acceptance.placeholder='可观察的验收条件';acceptance.oninput=()=>{data.acceptance=acceptance.value;element._invalidateAcceptance?.();markMatrixDirty()};
  for(const [field,label]of [[dimension,'维度'],[requirement,'需求'],[priority,'优先级'],[status,'状态'],[acceptance,'验收条件']])field.setAttribute('aria-label',label+' '+data.id);
  acceptanceEditor(data,element);
  const fields=[...element.children].filter(child=>child!==status),overview=node('div',undefined,undefined,'matrix-overview');
  const title=node('strong',data.requirement||'待补充要求',overview),done=node('p','完成标准：'+(data.acceptance||'待补充'),overview,'muted');
  element.prepend(overview);const editor=node('details',undefined,element,'matrix-details');node('summary','编辑内容与验收步骤',editor);const inputs=node('div',undefined,editor,'matrix-editor-grid');fields.forEach(child=>inputs.append(child));
  requirement.addEventListener('input',()=>title.textContent=requirement.value||'待补充要求');acceptance.addEventListener('input',()=>done.textContent='完成标准：'+(acceptance.value||'待补充'));
  if(data.needsReview)node('p','待复核：这条需求受到答案修正影响，请重新确认。',element,'stale-warning');
  return element;
}
function renderMatrix(session){
  const box=$('matrix-rows');if(!box)return;const rows=session?.matrix||[];
  const signature=JSON.stringify(rows);
  if(box._signature===signature&&box.childElementCount)return;
  box._signature=signature;box.replaceChildren();
  if(!rows.length)node('p','还没有需求行，可以新增或等待 AI 提问后生成。',box,'muted');
  for(const row of rows)box.append(matrixRowElement(row));
  if($('matrix-count'))$('matrix-count').textContent=rows.length+' 条';
}
function renderQuestionEditor(session){
  const box=$('questions-editor');if(!box)return;const questions=session?.questions||[];
  const signature=JSON.stringify(questions.map(q=>[q.id,q.text,q.options,q.status]));
  if(box._signature===signature&&box.childElementCount)return;
  box._signature=signature;box.replaceChildren();
  if(!questions.length){node('p','当前会话没有问题。',$('questions-editor'),'muted');return}
  for(const question of questions){
    const card=node('article',undefined,box,'question-edit');card._questionData={...question};
    const textLabel=node('label','问题文本',card),text=node('textarea',undefined,textLabel);text.className='q-text';text.rows=2;text.value=question.text||'';text.oninput=()=>{card._questionData.text=text.value;markMatrixDirty()};
    const optionLabel=node('label','选项（每行一个，可留空）',card),options=node('textarea',undefined,optionLabel);options.className='q-options';options.rows=2;options.value=(question.options||[]).join('\n');options.oninput=()=>{card._questionData.options=options.value.split(/\r?\n/).map(s=>s.trim()).filter(Boolean);markMatrixDirty()};
    node('span','状态：'+(stages[question.status]||question.status||'open'),card,'tag');
  }
}
function collectMatrix(){return [...$('matrix-rows').querySelectorAll('.matrix-row')].map(element=>{const data=element._matrixData||{};return {...data,id:data.id||element.dataset.rowId,dimension:element.querySelector('.matrix-dimension').value,requirement:element.querySelector('.matrix-requirement').value,priority:element.querySelector('.matrix-priority').value,status:element.querySelector('.matrix-status').value,acceptance:element.querySelector('.matrix-acceptance').value,origin:data.origin||'manual',locked:data.locked!==false}})}
function collectQuestions(){return [...$('questions-editor').querySelectorAll('.question-edit')].map(element=>{const data=element._questionData||{},options=element.querySelector('.q-options').value.split(/\r?\n/).map(s=>s.trim()).filter(Boolean);return {...data,text:element.querySelector('.q-text').value,options}})}
function requirementRef(){return {id:requirementSession.id,revision:requirementSession.revision,contentHash:requirementSession.contentHash}}
async function saveRequirements(){
  const status=$('requirements-save-status'),button=$('save-requirements');
  status.textContent='正在保存矩阵与问题…';button.disabled=true;
  try{
    if(!requirementSession)throw Error('请先选择需求会话。');if(!$('matrix-rows').querySelectorAll('.matrix-row').length)throw Error('需求矩阵至少保留一行。');
    const result=await api('studio.requirements.save',{ref:requirementRef(),matrix:collectMatrix(),questions:collectQuestions()});
    matrixDirty=false;pendingRequirement=undefined;const next=result?.session||result;
    if(next?.id){applyRequirement(next,requirementJobs);renderQuestionList(next,true);if(!(next.matrix||[]).some(row=>row.needsReview)){correctionNotice='';renderCorrectionImpact();updateNextStep()}}else await loadRequirement(requirementSession.id);
    status.textContent='已保存设计要求（版本 '+requirementSession.revision+'）。';note('需求矩阵与问题已保存；手动内容会保留，AI 不会静默覆盖。');try{await refresh()}catch(error){status.textContent+=' 页面刷新未完成：'+error.message+'，请刷新查看。'}
  }catch(error){status.textContent='保存失败：'+error.message+'。当前编辑仍保留，请修正后重试。';throw error}
  finally{button.disabled=false}
}

function messageForAnswers(answers){
  return '本轮回答：\n'+answers.map(answer=>{const q=(requirementSession?.questions||[]).find(item=>item.id===answer.questionId);return '问题：'+(q?.text||answer.questionId)+'\n回答：'+answer.value}).join('\n\n');
}
function buildSubmitMessage(){
  const d=currentDrafts(),parts=[];
  if(d.supplement.trim())parts.push(d.supplement.trim());
  for(const [id,value] of Object.entries(d.feedback)){if(!value||!value.trim())continue;const q=(requirementSession?.questions||[]).find(item=>item.id===id);parts.push('对问题「'+(q?.text||id)+'」的反馈：'+value.trim())}
  return parts.join('\n\n');
}
function submitDraft(){
  const d=currentDrafts(),answers=[],corrections=[],feedbackIds=[];
  for(const q of (requirementSession?.questions||[]).filter(q=>q.status!=='superseded')){
    const value=(Object.hasOwn(d.answers,q.id)?d.answers[q.id]:questionSavedAnswer(q)||'').trim();
    if(!value)continue;
    if(d.touched[q.id]){if(value===questionSavedAnswer(q)&&!d.corrects[q.id]){delete d.touched[q.id];delete d.answers[q.id];continue;}const previous=questionAnswerTurnId(q);answers.push({questionId:q.id,value,...(previous&&!q.answerStale?{replacesAnswerTurnId:previous}:{})});if(d.corrects[q.id])corrections.push({questionId:q.id,turnId:d.corrects[q.id]})}
    if(d.feedback[q.id]?.trim())feedbackIds.push(q.id);
  }
  for(const [id,value] of Object.entries(d.feedback))if(value?.trim()&&!feedbackIds.includes(id))feedbackIds.push(id);
  return {answers,corrections,feedbackIds,message:buildSubmitMessage()};
}
async function askRequirement(input){
  if(!requirementSession)throw Error('请先选择或创建需求会话。');
  const answers=Array.isArray(input?.answers)?input.answers:[],message=String(input?.message||'').trim();
  if(!answers.length&&!message)throw Error('请先点选答案、自己写一句，或填写补充。');
  const ref=requirementRef(),payload={ref};
  if(answers.length)payload.answers=answers;
  if(message)payload.message=message;
  const replyTo=input?.replyTo||(answers.length===1&&!questionSavedAnswer((requirementSession.questions||[]).find(q=>q.id===answers[0].questionId))?answers[0].questionId:'');
  if(replyTo)payload.replyTo=replyTo;
  const correctsTurnId=input?.correctsTurnId||'';
  if(correctsTurnId)payload.correctsTurnId=correctsTurnId;
  lastAsk=payload;
  setCallState('正在调用 AI（会结合历史、项目与知识）…');
  let result;
  try{result=await api('studio.requirements.ask',payload)}
  catch(error){
    if(error.code==='INVALID_MESSAGE'&&answers.length){result=await api('studio.requirements.ask',{...payload,message:messageForAnswers(answers)})}
    else throw error;
  }
  if(result?.session)applyRequirement(result.session,requirementJobs);
  currentAskJob=result?.job;if(currentAskJob){requirementJobs=[currentAskJob,...requirementJobs.filter(j=>j.id!==currentAskJob.id)]}renderRequirementJobs();
  const d=currentDrafts(),corrected=Boolean(correctsTurnId||input?.corrections?.length);
  for(const answer of answers){delete d.answers[answer.questionId];delete d.touched[answer.questionId];delete d.editing[answer.questionId];delete d.custom[answer.questionId];delete d.corrects[answer.questionId];delete d.feedback[answer.questionId];delete d.feedbackOpen[answer.questionId]}
  if(input?.feedbackIds)for(const id of input.feedbackIds){delete d.feedback[id];delete d.feedbackOpen[id]}
  d.supplement='';$('chat-input').value='';$('chat-reply').value='';$('chat-correct').value='';$('chat-target-hint').textContent='';
  if(corrected){correctionNotice='已提交答案修正：受影响的需求已标记待复核，请逐项确认后再生成。';note('修改已提交；相关需求待复核，不会自动确认。')}
  else note(answers.length?'本轮回答已提交；AI 正在结合历史重算。':'补充已发送；AI 正在结合历史重算。');
  renderQuestionList(requirementSession,true);updateQuestionProgress();renderCorrectionImpact();updateNextStep();
  await refreshRequirements();
}
async function submitAnswers(){
  if(answerSubmitting)return;
  const draft=submitDraft();
  if(!draft.answers.length&&!draft.message){note('先点选一个选项或自己写一句，再提交。');const first=$('question-list').querySelector('.question-card');first?.scrollIntoView({block:'center'});return}
  answerSubmitting=true;
  try{await askRequirement({answers:draft.answers,message:draft.message,corrections:draft.corrections,feedbackIds:draft.feedbackIds,replyTo:$('chat-reply').value||undefined,correctsTurnId:$('chat-correct').value||undefined})}
  finally{answerSubmitting=false;syncQuestionControls()}
}
async function retryRequirement(){
  const source=lastAsk;
  if(!source)throw Error('没有可重问的内容。');
  await askRequirement(source);
}
async function cancelRequirement(){
  const job=activeRequirementJob();if(!job)throw Error('当前没有正在执行的需求任务。');
  await api('studio.requirements.cancel',{id:job.id});setCallState('本轮已取消，已保留此前的用户轮与矩阵。');currentAskJob=job;await refreshRequirements();note('已取消本轮需求对话；旧记录与手动矩阵保留。');
}
function renderRequirementJobs(){
  const box=$('requirement-jobs');if(!box)return;box.replaceChildren();const session=requirementSession;
  const jobs=(requirementJobs||[]).filter(job=>{const sid=requirementJobSession(job);return session?(sid?sid===session.id:job.id===currentAskJob?.id):true});
  if(currentAskJob&&!jobs.some(j=>j.id===currentAskJob.id))jobs.unshift(currentAskJob);
  if(!jobs.length){$('cancel-requirement').hidden=true;$('retry-requirement').hidden=true;if(!session)setCallState('');return}
  for(const job of jobs){
    const row=node('article',undefined,box);node('b',(job.kind==='requirements'?'需求对话':job.kind||'任务')+' · '+(stages[job.status]||job.status),row,job.status==='failed'?'status-failed':job.status==='completed'?'status-completed':'');
    node('p',job.message||taskErrors[job.error?.code]||job.error?.code||job.id,row);
    if(['queued','running'].includes(job.status))button('取消本轮',row,async()=>{await api('studio.requirements.cancel',{id:job.id});await refreshRequirements()});
  }
  const active=jobs.some(j=>['queued','running'].includes(j.status)),failed=Boolean(jobs[0]&&['failed','cancelled','interrupted','stale'].includes(jobs[0].status));
  if(!active&&/^(补充已发送；|本轮回答已提交；)/.test($('notice').textContent))note(failed?'本轮分析未完成，请查看任务原因后重试。':'AI 已整理本轮回答；可以继续回答新问题，或核对需求矩阵。');
  $('cancel-requirement').hidden=!active;$('retry-requirement').hidden=!failed;setCallState(active?'AI 正在结合历史与知识提问…':failed?'本轮失败，可查看原因后重问。':'已完成，可继续补充或纠正。');
}
function showPendingRequirement(){
  $('matrix-state').textContent='有未保存修改；AI 新结果已加载但未覆盖输入';
  let button=document.getElementById('load-pending-requirements');
  if(!button){button=node('button','加载新 AI 结果',$('matrix-state').parentNode,'secondary');button.id='load-pending-requirements';button.type='button';button.onclick=()=>{if(!pendingRequirement)return;matrixDirty=false;requirementSession=pendingRequirement;pendingRequirement=undefined;button.remove();renderRequirementSession(requirementSession,false);note('已加载新的 AI 提问与矩阵建议。')}}
}
function briefStale(){return Boolean(briefPrepared&&preparedSessionHash&&requirementSession&&preparedSessionHash!==currentRequirementHash(requirementSession))}
async function prepareRequirements(){
  if(!requirementSession)throw Error('请先选择需求会话。');if(matrixDirty)throw Error('设计要求有未保存修改，请点击确认并继续。');if(pendingQuestions().length)throw Error('还有问题未回答，请先提交本轮回答。');
  const count=Math.max(1,Math.min(4,Number($('requirement-variant-count').value)||2)),outputKind=$('requirement-output-kind').value||requirementSession.mode;
  if(['ui','demo'].includes(outputKind))await window.requireDesignLibrary?.(count);
  const result=await api('studio.requirements.brief',{ref:requirementRef(),count,outputKind});
  briefPrepared=result;preparedSessionHash=currentRequirementHash(requirementSession);renderBasis();renderGeneration();updateNextStep();note('设计计划已更新，请查看要做的内容和参考。');
}
function renderBasis(){
  const box=$('requirements-basis');box.replaceChildren();if(!briefPrepared)return;
  const boxed=node('div',undefined,box,'basis-box');node('h3','本次设计计划',boxed);
  node('p','这里说明将做什么、参考什么。核对后点击下方生成按钮；查看计划不会启动生成。',boxed,'hint');
  if(briefStale())node('p','设计要求已修改，这份计划需要更新。请返回确认需求。',boxed,'stale-warning');
  node('p','输出类型：'+modeName(briefPrepared.outputKind),boxed);if(['ui','demo'].includes(briefPrepared.outputKind))node('p','本批生成 '+briefPrepared.count+' 套方案（每批最多 4 套，可分批继续生成）。',boxed);button('调整输出与数量',boxed,()=>{setDesignStep('matrix');$('requirement-advanced-actions').open=true;$('requirement-output-kind').focus()},'secondary');
  const rows=(briefPrepared.requirementMatrix||[]).filter(r=>r.status==='confirmed'&&!r.needsReview);
  node('h4','已确认的设计要求',boxed);node('p','已确认需求：'+rows.length+' / '+(briefPrepared.requirementMatrix||[]).length,boxed);
  const list=node('ul',undefined,boxed,'plan-requirements');
  const addRow=(row,parent)=>{const item=node('li',undefined,parent);node('strong',row.requirement,item);if(row.acceptance)node('p','完成标准：'+row.acceptance,item,'hint')};
  for(const row of rows.slice(0,4))addRow(row,list);
  if(rows.length>4){const more=node('details',undefined,boxed);node('summary','查看其余 '+(rows.length-4)+' 项要求',more);const rest=node('ul',undefined,more,'plan-requirements');for(const row of rows.slice(4))addRow(row,rest)}
  node('h4','参考知识与组件',boxed);
  const knowledge=briefPrepared.knowledge||[];
  if(knowledge.length){node('p','已选用 '+knowledge.length+' 条参考，帮助确定布局、组件和交互。',boxed);const refs=node('ul',undefined,boxed);for(const item of knowledge.slice(0,5))node('li',item.title||'未命名参考',refs);if(knowledge.length>5){const more=node('details',undefined,boxed);node('summary','查看全部 '+knowledge.length+' 条参考',more);const all=node('ul',undefined,more);for(const item of knowledge)node('li',item.title||'未命名参考',all)}}
  else node('p','尚未选用知识或组件；可以先到知识库或组件图谱为当前项目选用参考。',boxed,'hint');
  for(const warning of briefPrepared.requirementWarnings||[])node('p','需要留意：'+warning,boxed,'stale-warning');
  for(const item of briefPrepared.unconfirmedRequirements||[])node('p','尚未确定：'+(item.requirement||''),boxed,'hint');
  if((briefPrepared.gaps||[]).length){const checks=node('details',undefined,boxed);node('summary','生成后还需要检查什么',checks);for(const gap of briefPrepared.gaps)node('p',gap,checks,'hint')}
  const trace=node('details',undefined,boxed,'plan-trace');node('summary','查看来源记录（版本与追溯）',trace);
  node('p','需求记录：'+(briefPrepared.requirementsRef?.id||'')+' · v'+(briefPrepared.requirementsRef?.revision??'?'),trace);
  for(const item of knowledge)node('p',(item.title||item.ref?.id)+' · v'+(item.ref?.revision??'?')+' · '+(item.reason||''),trace,'hint');
  for(const item of briefPrepared.notUsed||[])node('p','未采用：'+(item.title||item.ref?.id)+' · '+(item.reason||''),trace,'hint');
  button('返回修改要求',boxed,()=>setDesignStep('matrix'),'secondary');
}

function renderGeneration(){
  const box=$('requirements-generate');if(!box)return;box.replaceChildren();$('output-guide').hidden=Boolean(briefPrepared&&!briefStale());
  const outputKind=briefPrepared?.outputKind||requirementSession?.mode;
  $('product-results').hidden=outputKind!=='product';$('drama-results').hidden=outputKind!=='drama';$('direct-design').hidden=outputKind==='product'||outputKind==='drama';
  if(!briefPrepared){box.hidden=true;return}
  if(matrixDirty||pendingQuestions().length){box.hidden=false;node('p',pendingQuestions().length?'还有问题未回答，请先完成本轮问答。':'设计要求有未保存修改，请先确认。',box,'stale-warning');button(pendingQuestions().length?'继续回答':'确认需求',box,()=>setDesignStep(pendingQuestions().length?'questions':'matrix'),'secondary');return}
  box.hidden=false;
  if(briefStale()){node('p','需求已变化：旧简报、旧设计包和旧产品方案都标记为过期。请重新准备并生成。',box,'stale-warning');return}
  const kind=briefPrepared.outputKind;
  if(!['ui','demo','product','drama'].includes(kind)){node('p','未知输出类型：'+kind,box,'stale-warning');return}
  node('span','按上方计划生成；完成后可查看和比较方案。',box,'muted');
  button('生成'+modeName(kind),box,async()=>{if(briefStale())throw Error('简报已过期，请重新准备。');if(kind==='drama')await api('studio.drama.start',{briefRef:briefPrepared});else if(kind==='product')await api('studio.product.start',{briefRef:briefPrepared});else await api('studio.design',{briefRef:briefPrepared});await refresh();note(kind==='drama'?'短剧创作已开始，完成后请审阅剧本与分镜，再制作视频。':kind==='product'?'产品方案生成已开始，完成后可阅读与下载 Markdown。':'设计生成已开始，完成后可查看实际图片与交互预览。')},'');
}
async function refreshProducts(){if(!project)return;const result=await api('studio.product.list');products=Array.isArray(result?.products)?result.products:[];productJobs=Array.isArray(result?.jobs)?result.jobs:[];renderProducts()}
function renderProducts(){
  $('product-results').hidden=!(products?.length||productJobs?.length||requirementSession?.mode==='product');
  const box=$('product-list');if(!box)return;box.replaceChildren();const productsList=products||[],jobs=productJobs||[];
  if(!productsList.length&&!jobs.length)node('p','产品方案会显示在这里，可阅读中文全文并下载 Markdown。',box,'muted');
  for(const product of productsList){const row=node('article',undefined,box);node('span',modeName(product.outputKind||'product'),row,'tag');node('b',product.document?.title||product.id,row);node('p','v'+(product.revision??'?')+' · 需求矩阵 '+(product.requirementsRef?.id||'—')+' · v'+(product.requirementsRef?.revision??'?'),row,'hint');if(product.compatibility?.applicable===false)node('p','需求已变化，此产品方案为历史版本，不能作为当前结果。',row,'stale-warning');button('阅读产品方案',row,async()=>{const detail=await api('studio.product.get',{id:product.id});renderProductDetail(detail.product,detail.compatibility)})}
  for(const job of jobs){const row=node('article',undefined,box);node('b','产品方案 · '+(stages[job.status]||job.status),row,job.status==='failed'?'status-failed':job.status==='completed'?'status-completed':'');node('p',job.message||job.error?.code||job.id,row);renderProductReview(job.consistencyReview,row);if(['queued','running'].includes(job.status))button('取消',row,async()=>{await api('studio.product.cancel',{id:job.id});await refresh()});if(['failed','cancelled','interrupted','stale'].includes(job.status))button('重新生成',row,async()=>{await api('studio.retry',{id:job.id});await refresh()})}
}
function renderProductDetail(product,compatibility){
  productDetail=product;const box=$('product-detail');box.hidden=false;box.replaceChildren();if(!product)return;
  const d=product.document||{};node('h2',d.title||product.id,box);node('p','版本 '+(product.revision??'?')+' · 需求矩阵 '+(product.requirementsRef?.id||'—')+' · v'+(product.requirementsRef?.revision??'?')+' · 方案 '+product.id,box,'muted');
  if(compatibility?.applicable===false)node('p','需求矩阵已更新，此方案为历史版本；请看当前版本或重新准备生成。',box,'stale-warning');
  const actions=node('div',undefined,box,'actions');button('下载 Markdown',actions,()=>{const blob=new Blob([product.markdown||''],{type:'text/markdown;charset=utf-8'}),url=URL.createObjectURL(blob),anchor=document.createElement('a');anchor.href=url;anchor.download=(d.title||product.id)+'.md';document.body.append(anchor);anchor.click();anchor.remove();setTimeout(()=>URL.revokeObjectURL(url),1000)},'');
  button('对话修改此方案',actions,()=>openRevision('product',product.id),'secondary');
  renderEvidence(product.evidence,box);renderProductBody(product,box);
  node('p','固定引用：'+(product.requirementsRef?.contentHash||'—'),box,'trace');if(product.briefRef)node('p','简报：'+product.briefRef.id+' · '+(product.briefRef.contentHash||''),box,'trace');
}
function renderEvidence(summary,parent){
 if(!summary)return;const panel=node('section',undefined,parent,'output-evidence');panel.setAttribute('aria-label','验收证据');node('h3','验收证据',panel);const grid=node('div',undefined,panel,'output-evidence-grid');for(const label of summary.labels||[])node('p',label,grid);node('p','各项按所记录的版本分别判断；任务完成后仍需核对成果内容。',panel,'hint');
}
function renderProductReview(review,box){
 if(!review)return;const details=node('details',undefined,box,'product-consistency-review');node('summary',review.passed?'独立需求一致性审查通过（待用户验收）':'独立需求一致性审查未通过（待复核）',details);
 for(const item of review.items||[]){const row=node('section',undefined,details,'product-section');node('b','['+item.requirementId+'] '+({supported:'方案支持',contradicted:'与需求矛盾',unknown:'证据不足'}[item.status]||item.status),row);node('p',item.reason||'',row);if(item.originalAcceptance)node('p','原确认验收：'+item.originalAcceptance,row);if(item.evidence)node('blockquote',item.evidence,row)}
 node('p','独立审查任务：'+review.taskId+' · 方案 hash：'+review.documentHash,details,'trace');
}
function renderProductBody(product,box){
  const d=product.document||{};
  if((product.requirementsSnapshot||[]).length){const section=node('section',undefined,box,'product-original-acceptance');node('h3','原始确认需求与验收（只读）',section);for(const r of product.requirementsSnapshot){node('p','['+r.id+'] '+r.requirement,section);node('p','原确认验收：'+r.acceptance,section)}}
  renderProductReview(product.consistencyReview,box);
  if(d.overview)node('p',d.overview,box);
  if((d.personas||[]).length){const section=node('section',undefined,box,'product-section');node('h3','用户与目标',section);const personaList=node('ul',undefined,section);for(const p of d.personas)node('li',p.name+'：'+p.goal,personaList)}
  for(const flow of d.flows||[]){const section=node('section',undefined,box,'product-flow');node('h3','流程：'+flow.name,section);(flow.steps||[]).forEach((step,index)=>node('p',(index+1)+'. '+step,section));node('p','需求：'+(flow.requirementIds||[]).join('、'),section,'hint')}
  for(const sectionData of d.sections||[]){const section=node('section',undefined,box,'product-section');node('h3',sectionData.title,section);node('p',sectionData.body,section);node('p','需求：'+(sectionData.requirementIds||[]).join('、'),section,'hint')}
  if((d.acceptance||[]).length){const section=node('section',undefined,box,'product-section');node('h3','逐项验收（方案建议）',section);const list=node('ul',undefined,section);for(const item of d.acceptance)node('li','['+item.requirementId+'] '+item.scenario+' → '+item.expected,list)}
  if((d.outOfScope||[]).length){const section=node('section',undefined,box,'product-section');node('h3','不在范围',section);const list=node('ul',undefined,section);for(const item of d.outOfScope)node('li',item,list)}
  if((d.risks||[]).length){const section=node('section',undefined,box,'product-section');node('h3','风险与待验证',section);const list=node('ul',undefined,section);for(const item of d.risks)node('li',item,list)}
}
function syncQuestionControls(){const b=$('ask-questions');if(!b)return;const active=Boolean(activeRequirementJob())||answerSubmitting;b.disabled=!requirementSession||!project||active;for(const id of ['submit-answers','send-chat'])if($(id))$(id).disabled=!requirementSession||!project||active;b.textContent=active?'AI 正在提问…':(requirementSession?.turns||[]).length?'再问一轮':'让 AI 提问'}
function setCallState(text){const e=$('chat-call-state');if(e)e.textContent=text||'';syncQuestionControls()}
$('ask-questions').onclick=run(async()=>{
  if(!requirementSession)throw Error('请先新建一个需求会话。');
  if(activeRequirementJob()||answerSubmitting)return;
  if(Object.values(currentDrafts().touched).some(Boolean))throw Error('本轮还有未提交的选择，请先提交回答，或清除选择后再追问。');
  answerSubmitting=true;syncQuestionControls();
  try{await askRequirement({message:'请根据本会话目标、当前项目和已选知识，分批向我提问以确定我需要的设计。每题给出可直接点选的选项，每批最多3题。已回答的内容以当前有效答案为准，不要重复问；遇到冲突明确指出并请我选择。'})}finally{answerSubmitting=false;syncQuestionControls()}
});
function requirementStoreKey(){return 'studio.requirements.'+(project?.id||'global')}
function savedRequirementId(){try{return localStorage.getItem(requirementStoreKey())||''}catch{return ''}}
function rememberRequirement(id){try{if(id)localStorage.setItem(requirementStoreKey(),id);else localStorage.removeItem(requirementStoreKey())}catch{}}

$('requirement-create').onsubmit=run(async()=>{
  if(!project){view('projects');throw Error('请先创建或选择项目，再创建需求会话。')}
  const title=$('requirement-title').value.trim();if(!title)throw Error('请填写会话标题。');
  const result=await api('studio.requirements.create',{title,mode:$('requirement-mode').value}),session=result?.session||result;
  if(session?.id){rememberRequirement(session.id);matrixDirty=false;pendingRequirement=undefined;await loadRequirement(session.id);await refreshRequirements()}
  note('需求会话已创建。点击“让 AI 提问”即可开始，补充说明可选。');
});
$('chat-form').onsubmit=run(submitAnswers);
$('submit-answers').onclick=run(submitAnswers);
$('chat-input').oninput=()=>{currentDrafts().supplement=$('chat-input').value;updateNextStep()};
$('cancel-requirement').onclick=run(cancelRequirement);
$('retry-requirement').onclick=run(retryRequirement);
$('chat-reply').onchange=()=>{$('chat-target-hint').textContent=$('chat-reply').value?'正在补答所选问题，发送后会关联这道题。':'未指定针对的问题。'};
$('chat-correct').onchange=()=>{const turn=(requirementSession?.turns||[]).find(t=>t.id===$('chat-correct').value);if(turn){$('chat-target-hint').textContent='将追加纠正记录，旧轮保留：'+shortText(turn.text,80);if(turn.role==='user'){$('chat-input').value=turn.text||'';currentDrafts().supplement=turn.text||''}}else $('chat-target-hint').textContent=''};
$('add-matrix-row').onclick=run(async()=>{if(!requirementSession)throw Error('请先选择需求会话。');$('matrix-rows').append(matrixRowElement({id:matrixRowId(),priority:'should',status:'proposed',acceptance:'',sourceTurnIds:[],origin:'manual',locked:true}));markMatrixDirty()});
function markAllRequirementsConfirmed(){
  if(!requirementSession)throw Error('请先选择需求会话。');const rows=[...$('matrix-rows').querySelectorAll('.matrix-row')];if(!rows.length)throw Error('需求至少保留一项。');
  const incomplete=rows.find(row=>!row.querySelector('.matrix-requirement').value.trim()||!row.querySelector('.matrix-acceptance').value.trim());if(incomplete){incomplete.querySelector('.matrix-details').open=true;incomplete.querySelector(!incomplete.querySelector('.matrix-requirement').value.trim()?'.matrix-requirement':'.matrix-acceptance').focus();throw Error('请先补全每项要求和完成标准，再确认。')}
  for(const row of rows){const data=row._matrixData||{};data.status='confirmed';data.needsReview=false;row.querySelector('.matrix-status').value='confirmed';row.classList.remove('needs-review');row.querySelector('.stale-warning')?.remove()}
  $('matrix-state').textContent='已标记，尚未保存';matrixDirty=true;updateNextStep();
}
function pendingQuestions(){return (requirementSession?.questions||[]).filter(q=>q.status==='open'||q.answerStale&&q.status!=='superseded')}
async function confirmRequirementsAndContinue(){
  const action=$('confirm-requirements-continue'),status=$('requirements-save-status');action.disabled=true;
  try{
    if(activeRequirementJob())throw Error('AI 还在整理你的回答，请等本轮完成后再确认。');
    const pending=pendingQuestions();
    if(pending.length){const message='还有 '+pending.length+' 个问题需要回答。请先提交本轮回答，再确认设计要求。';$('questions-guidance').textContent=message;$('questions-guidance').hidden=false;status.textContent=message;setDesignStep('questions');$('questions-guidance').scrollIntoView({block:'center'});return}
    markAllRequirementsConfirmed();await saveRequirements();await prepareRequirements();$('generation-plan').open=true;setDesignStep('output');
  }catch(error){status.textContent='未能继续：'+error.message+' 当前编辑会保留。';throw error}
  finally{action.disabled=false}
}
$('confirm-all-requirements').onclick=run(async()=>{markAllRequirementsConfirmed();$('requirements-save-status').textContent='已全部标记；点击保存草稿或确认并继续后才会保存。'});
$('confirm-requirements-continue').onclick=run(confirmRequirementsAndContinue);
$('save-requirements').onclick=run(saveRequirements);
$('prepare-requirements').onclick=run(async()=>{await prepareRequirements();$('generation-plan').open=true;setDesignStep('output')});
function invalidateOutputPlan(){briefPrepared=undefined;preparedSessionHash=undefined;renderBasis();renderGeneration();updateNextStep()}
$('requirement-output-kind').onchange=invalidateOutputPlan;
$('requirement-variant-count').onchange=invalidateOutputPlan;
$('open-design-choices').onclick=()=>window.openDesignLibrary?.('plan');

${acceptanceUIScript}
${extensionsScript}
${revisionScript}
${workbenchPolishScript}
${workspaceScript}
view(location.hash.slice(1)||location.pathname.split('/').pop());
refresh().then(async()=>{if(location.hash==='#knowledge')await browse();return capability()}).catch(e=>{if(e.code!=='CONTEXT_CHANGED')note(e.message)});
setInterval(async()=>{
  const activeTask=tasks.some(t=>['queued','running'].includes(t.status)),activeReq=requirementJobs.some(j=>['queued','running'].includes(j.status))||Boolean(currentAskJob&&['queued','running'].includes(currentAskJob.status)),activeDiscovery=discoveryJobs.some(j=>['queued','running'].includes(j.status)),activeProduct=productJobs.some(j=>['queued','running'].includes(j.status));
  if(polling||!(activeTask||activeReq||activeDiscovery||activeProduct))return;
  polling=true;
  try{const was=currentSource;await refresh();if(was){const t=tasks.find(t=>t.id===was.id);if(t&&t.status!==was.status)await showSource(t)}}catch(e){if(e.code!=='CONTEXT_CHANGED')note(e.message)}finally{polling=false}
},1800);
${componentLibraryScript}
`;

export {hostThemeScript}

export const workbenchScript=baseWorkbenchScript+hostThemeScript
