(function () {
  "use strict";
  const app = document.getElementById("app");
  const dataNode = document.getElementById("lesson-data");
  const base = window.__AIPM_BASE_PATH__ || "";
  const escapeHtml = (value) => String(value ?? "").replace(/[&<>\"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" })[char]);
  const formatMs = (ms) => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, "0")}`;
  const phaseNames = { overview: "概览", recall: "闭卷回忆", practice: "练习", detective: "行为侦探", pm_case: "PM 案例", review: "复盘说明" };

  if (!dataNode) {
    app.innerHTML = `<main id="main-content" class="paper-grid home"><section class="shell card home-card"><p class="eyebrow">AIPM · public review preview</p><h1 class="display">把“我看过了”变成可核验的判断。</h1><p class="prose home-copy">围绕课程证据回答、诊断和迁移。当前公开链接用于人工审阅，原始课程视频、答案库、评分服务与学习记录均未发布。</p><a class="lesson-link" href="${base}/lessons/2-1/"><span class="eyebrow">Lesson 2-1 · 内容候选版</span><strong>大模型是如何训练出来的 →</strong><span class="prose">查看课程目标、10 个练习位、模型行为侦探、PM Case 与时间戳证据。</span></a><div class="notice"><strong>公开审阅版：</strong>可以填写并在当前浏览器保存草稿，但不提供服务端评分、原视频播放或跨设备同步。</div></section></main>`;
    return;
  }

  const lesson = JSON.parse(dataNode.textContent);
  const storageKey = `aipm:pages-preview:${lesson.id}:v${lesson.packageRevision}`;
  let draft = loadDraft();
  let activePhase = new URLSearchParams(location.search).get("phase") || "overview";
  if (!phaseNames[activePhase]) activePhase = "overview";

  function loadDraft() {
    try { return JSON.parse(localStorage.getItem(storageKey)) || { answers: {}, confidence: {}, saved: {} }; }
    catch { return { answers: {}, confidence: {}, saved: {} }; }
  }
  function persist() { localStorage.setItem(storageKey, JSON.stringify(draft)); updateCount(); }
  function selectedCount() { return Object.values(draft.saved || {}).filter(Boolean).length; }
  function exerciseInput(exercise) {
    const answer = draft.answers[exercise.id];
    if (exercise.kind === "single_choice") return `<div class="answers">${exercise.choices.map((choice) => `<label class="choice"><input type="radio" name="${escapeHtml(exercise.id)}" value="${escapeHtml(choice.id)}" ${answer === choice.id ? "checked" : ""}><span>${escapeHtml(choice.label)}</span></label>`).join("")}</div>`;
    if (exercise.kind === "multiple_choice" || exercise.kind === "ordered") {
      const values = Array.isArray(answer) ? answer : [];
      return `<div class="answers">${exercise.choices.map((choice) => `<label class="choice"><input type="checkbox" name="${escapeHtml(exercise.id)}" value="${escapeHtml(choice.id)}" ${values.includes(choice.id) ? "checked" : ""}><span>${escapeHtml(choice.label)}</span></label>`).join("")}</div>`;
    }
    if (exercise.kind === "behavior_detective") return detectiveInput(exercise);
    return `<label class="field">你的回答<textarea data-answer="${escapeHtml(exercise.id)}" maxlength="10000" placeholder="写清判断、约束、证据、取舍、验证与兜底。">${escapeHtml(typeof answer === "string" ? answer : "")}</textarea></label>`;
  }
  function detectiveInput(exercise) {
    const value = draft.answers[exercise.id] && typeof draft.answers[exercise.id] === "object" ? draft.answers[exercise.id] : {};
    const hypotheses = (exercise.detective?.actions || []).filter((action) => action.kind === "choose_hypothesis");
    const tests = (exercise.detective?.actions || []).filter((action) => action.kind === "run_test");
    const field = (key, label, placeholder = "") => `<label class="field">${label}<textarea data-detective="${key}" data-exercise="${escapeHtml(exercise.id)}" placeholder="${escapeHtml(placeholder)}">${escapeHtml(value[key] || "")}</textarea></label>`;
    return `<div class="answers">${field("observation", "1. 只写可复现的观察", "测试条件、样本与行为差异，不先写原因。")}<label class="field">2. 主要原因假设<select data-detective="mainHypothesis" data-exercise="${escapeHtml(exercise.id)}"><option value="">请选择一个待验证假设</option>${hypotheses.map((item) => `<option value="${escapeHtml(item.hypothesisValue)}" ${value.mainHypothesis === item.hypothesisValue ? "selected" : ""}>${escapeHtml(item.label)}</option>`).join("")}</select></label><div class="mini-fields">${field("alternativeOne", "3. 替代解释一")}${field("alternativeTwo", "4. 替代解释二")}</div><label class="field">5. 验证实验<select data-detective="selectedTest" data-exercise="${escapeHtml(exercise.id)}"><option value="">选择控制测试</option>${tests.map((item) => `<option value="${escapeHtml(item.label)}" ${value.selectedTest === item.label ? "selected" : ""}>${escapeHtml(item.label)}</option>`).join("")}</select></label>${field("testRationale", "6. 测试变量、预期结果与可证伪条件")}${field("productControls", "7. 产品控制")}${field("humanFallback", "8. 人工兜底与触发条件")}</div>`;
  }
  function exerciseCard(exercise) {
    const evidenceButtons = exercise.evidenceIds.map((id) => `<button class="text-button" type="button" data-evidence="${escapeHtml(id)}" data-exercise="${escapeHtml(exercise.id)}">查看 ${escapeHtml(formatEvidenceLabel(id))}</button>`).join("");
    return `<article class="card exercise" id="exercise-${escapeHtml(exercise.id)}"><div class="exercise-head"><span class="stamp">${escapeHtml(phaseNames[exercise.phase])}</span><span>约 ${escapeHtml(exercise.estimatedMinutes)} 分钟 · ${escapeHtml(exercise.kind)}</span></div><h2 class="display">${escapeHtml(exercise.prompt)}</h2>${exercise.context ? `<p class="context">${escapeHtml(exercise.context)}</p>` : ""}${exerciseInput(exercise)}${exercise.evaluationGuide?.length ? `<details class="rubric"><summary>开放题量规预览（无答案、无分数）</summary><ul>${exercise.evaluationGuide.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ul></details>` : ""}<p class="field">作答置信度（1—5）</p><div class="confidence" data-confidence="${escapeHtml(exercise.id)}">${[1,2,3,4,5].map((level) => `<button type="button" class="${draft.confidence[exercise.id] === level ? "selected" : ""}" data-level="${level}">${level}</button>`).join("")}</div><div class="actions"><button type="button" class="primary-button" data-save="${escapeHtml(exercise.id)}">保存本机审阅草稿</button>${evidenceButtons}</div><div class="saved" data-saved="${escapeHtml(exercise.id)}" ${draft.saved[exercise.id] ? "" : "hidden"}>草稿已保存在当前浏览器；没有生成分数，也没有上传答案。</div></article>`;
  }
  function formatEvidenceLabel(id) { const evidence = lesson.evidence.find((item) => item.id === id); return evidence ? `${formatMs(evidence.startMs)}–${formatMs(evidence.endMs)} 课程证据` : "课程证据"; }
  function panel(phase) {
    if (phase === "overview") return `<section class="phase-panel ${activePhase === phase ? "active" : ""}" data-panel="overview"><div class="card hero"><p class="eyebrow">Lesson ${escapeHtml(lesson.id)} · public editorial workbench</p><h1 class="display">${escapeHtml(lesson.subtitle)}</h1><p class="prose">课程答案回答“这节课如何表述”；现实注记回答“这个表述的边界在哪里”。公开审阅版不下发答案库，也不伪造服务端评分。</p><div class="outcomes">${lesson.outcomes.map((outcome, index) => `<div class="outcome"><span class="eyebrow">Outcome ${String(index + 1).padStart(2, "0")}</span><p>${escapeHtml(outcome)}</p></div>`).join("")}</div><button class="primary-button" type="button" data-next="recall" style="margin-top:1.5rem">开始检查题目</button></div></section>`;
    if (phase === "review") return `<section class="phase-panel ${activePhase === phase ? "active" : ""}" data-panel="review"><div class="card hero"><p class="eyebrow">Parallel review</p><h1 class="display">平行变体与能力边界</h1><div class="capability"><strong>此公开版本不会判断对错。</strong>平行变体在本机完整版中由首轮错误触发；这里仅供你校对变体是否真正测量同一能力，而非记住原题答案。</div>${lesson.variants.map((item) => `<div class="variant"><p class="eyebrow">${escapeHtml(item.variantOf)} → unseen variant</p><p class="prose">${escapeHtml(item.prompt)}</p></div>`).join("")}<p class="footer-note">完整学习闭环仍需本机 Next.js 服务、SQLite、服务端评分适配器与原始 MP4。公开审阅版刻意不包含这些资产。</p></div></section>`;
    const items = lesson.exercises.filter((exercise) => exercise.phase === phase);
    return `<section class="phase-panel ${activePhase === phase ? "active" : ""}" data-panel="${phase}"><div class="capability">公开审阅模式：可填写并保存本机草稿；评分、错题锁定、申诉和跨设备记录未配置。</div><div class="stack">${items.map(exerciseCard).join("")}</div></section>`;
  }
  function render() {
    app.innerHTML = `<main id="main-content" class="paper-grid"><header class="topbar"><div class="shell topbar-inner"><div><p class="eyebrow">AIPM Practice Lab · public review preview</p><div class="topbar-title">${escapeHtml(lesson.title)}</div></div><div><span id="saved-count">${selectedCount()}/${lesson.exercises.length} 已保存</span> · <button id="reset" class="link-button" type="button">删除草稿</button></div></div></header><div class="shell workspace"><aside class="sidebar"><p class="eyebrow">Session route</p><nav class="phase-nav" aria-label="练习阶段">${Object.entries(phaseNames).map(([id, label], index) => `<button type="button" class="phase-button ${activePhase === id ? "active" : ""}" data-phase="${id}"><span>0${index + 1}</span><span>${label}</span></button>`).join("")}</nav><div class="review-box"><strong>${escapeHtml(lesson.reviewLabel)}</strong><br>${escapeHtml(lesson.reviewNotice)}<br><br><strong>公开部署边界：</strong>原视频、答案、评分 Prompt、API Key 和学习数据库均未上传。</div></aside><div class="content">${Object.keys(phaseNames).map(panel).join("")}</div></div><dialog id="evidence-dialog"></dialog></main>`;
    bind();
    openFromQuery();
  }
  function bind() {
    document.querySelectorAll("[data-phase], [data-next]").forEach((button) => button.addEventListener("click", () => switchPhase(button.dataset.phase || button.dataset.next)));
    document.querySelectorAll("[data-answer]").forEach((field) => field.addEventListener("input", () => { draft.answers[field.dataset.answer] = field.value; persist(); }));
    document.querySelectorAll("input[type=radio]").forEach((field) => field.addEventListener("change", () => { draft.answers[field.name] = field.value; persist(); }));
    document.querySelectorAll("input[type=checkbox]").forEach((field) => field.addEventListener("change", () => { draft.answers[field.name] = [...document.querySelectorAll(`input[name="${CSS.escape(field.name)}"]:checked`)].map((item) => item.value); persist(); }));
    document.querySelectorAll("[data-detective]").forEach((field) => field.addEventListener("input", () => { const id = field.dataset.exercise; draft.answers[id] = { ...(draft.answers[id] || {}), [field.dataset.detective]: field.value }; persist(); }));
    document.querySelectorAll("[data-confidence]").forEach((group) => group.querySelectorAll("button").forEach((button) => button.addEventListener("click", () => { draft.confidence[group.dataset.confidence] = Number(button.dataset.level); group.querySelectorAll("button").forEach((item) => item.classList.toggle("selected", item === button)); persist(); })));
    document.querySelectorAll("[data-save]").forEach((button) => button.addEventListener("click", () => { draft.saved[button.dataset.save] = true; persist(); document.querySelector(`[data-saved="${CSS.escape(button.dataset.save)}"]`).hidden = false; }));
    document.querySelectorAll("[data-evidence]").forEach((button) => button.addEventListener("click", () => openEvidence(button.dataset.exercise, button.dataset.evidence, button)));
    document.getElementById("reset").addEventListener("click", () => { if (confirm("删除当前浏览器中本课程的公开审阅草稿？")) { localStorage.removeItem(storageKey); draft = { answers: {}, confidence: {}, saved: {} }; render(); } });
  }
  function switchPhase(phase) {
    activePhase = phase;
    document.querySelectorAll("[data-panel]").forEach((node) => node.classList.toggle("active", node.dataset.panel === phase));
    document.querySelectorAll("[data-phase]").forEach((node) => node.classList.toggle("active", node.dataset.phase === phase));
    const url = new URL(location.href); url.searchParams.set("phase", phase); url.searchParams.delete("exercise"); url.searchParams.delete("evidence"); url.searchParams.delete("time"); history.replaceState({}, "", url);
    scrollTo({ top: 0, behavior: "smooth" });
  }
  function updateCount() { const count = document.getElementById("saved-count"); if (count) count.textContent = `${selectedCount()}/${lesson.exercises.length} 已保存`; }
  function openEvidence(exerciseId, evidenceId, trigger) {
    const evidence = lesson.evidence.find((item) => item.id === evidenceId);
    if (!evidence) return;
    const dialog = document.getElementById("evidence-dialog");
    dialog.innerHTML = `<div class="dialog-head"><div><p class="eyebrow">Evidence desk · public preview</p><h2 class="display">${escapeHtml(evidence.title)}</h2></div><button class="secondary-button" type="button" data-close>返回练习</button></div><div class="dialog-grid"><section class="dialog-section"><div class="media-unavailable"><div><strong>原始课程视频未上传到 GitHub</strong><br>本机完整版可从 ${formatMs(Math.max(0, evidence.startMs - 5000))} 自动回看并同步逐字稿。此处保留时间戳和关键帧供内容校对。</div></div><div class="time-range"><span>课程证据区间</span><span>${formatMs(evidence.startMs)}—${formatMs(evidence.endMs)}</span></div>${evidence.imageUrl ? `<img class="keyframe" src="${base}${escapeHtml(evidence.imageUrl)}" alt="${escapeHtml(evidence.visualLabel)}">` : ""}<p class="quote">“${escapeHtml(evidence.quote)}”</p><p class="prose">${escapeHtml(evidence.reviewLabel)}</p></section><section class="dialog-section"><p class="eyebrow">Timestamped transcript excerpt</p><div class="transcript">${evidence.transcript.map((cue) => `<div class="cue"><time>${formatMs(cue.startMs)}</time>${escapeHtml(cue.text)}</div>`).join("")}</div><div class="notice"><strong>证据边界：</strong>该时间段证明课程如何表述，不自动证明现实世界中的普遍真理。复杂 PM 决策仍按开放量规评估。</div></section></div>`;
    const close = () => { dialog.close(); const url = new URL(location.href); url.searchParams.delete("exercise"); url.searchParams.delete("evidence"); url.searchParams.delete("time"); history.replaceState({}, "", url); trigger?.focus(); };
    dialog.querySelector("[data-close]").addEventListener("click", close);
    dialog.addEventListener("cancel", (event) => { event.preventDefault(); close(); }, { once: true });
    const url = new URL(location.href); url.searchParams.set("exercise", exerciseId); url.searchParams.set("evidence", evidenceId); url.searchParams.set("time", String(Math.max(0, evidence.startMs - 5000) / 1000)); history.replaceState({}, "", url);
    dialog.showModal();
  }
  function openFromQuery() {
    const query = new URLSearchParams(location.search);
    const exerciseId = query.get("exercise"); const evidenceId = query.get("evidence");
    if (!exerciseId || !evidenceId) return;
    const exercise = lesson.exercises.find((item) => item.id === exerciseId);
    if (!exercise?.evidenceIds.includes(evidenceId)) return;
    switchPhase(exercise.phase);
    const trigger = document.querySelector(`[data-exercise="${CSS.escape(exerciseId)}"][data-evidence="${CSS.escape(evidenceId)}"]`);
    openEvidence(exerciseId, evidenceId, trigger);
  }
  render();
})();
