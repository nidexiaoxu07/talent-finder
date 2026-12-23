(function () {
  'use strict';

  const DRAFT_KEY = 'tf_mbti_draft_v1';
  const RESULT_KEY = 'tf_mbti_v1';
  const state = { data: null, answers: [], index: 0, view: 'intro', advanceTimer: null };

  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));

  function toast(msg) { TF.toast(msg); }

  function loadDraft() {
    const d = TF.storage.get(DRAFT_KEY);
    if (!d || !Array.isArray(d.answers) || d.answers.length !== 24) return null;
    const answered = d.answers.filter((v) => typeof v === 'number').length;
    if (!answered) return null;
    return { ...d, answered };
  }

  function saveDraft() {
    TF.storage.set(DRAFT_KEY, { answers: state.answers, index: state.index, savedAt: Date.now() });
  }

  function clearDraft() { TF.storage.remove(DRAFT_KEY); }

  function updateSavedBox() {
    const box = $('#savedBox');
    if (!box) return;
    const saved = TF.getMBTI();
    const draft = loadDraft();
    let html = '';
    if (saved) {
      const info = TF.mbtiTypeInfo(saved.code);
      html += `<button class="btn btn-lime" type="button" id="viewSavedBtn">查看上次结果 · ${TF.escapeHTML(saved.code)}${info ? ' · ' + TF.escapeHTML(info.nickname) : ''}</button>`;
      html += ` <button class="btn btn-ghost" type="button" id="retakeBtn">重新测</button>`;
    } else if (draft) {
      html += `<button class="btn btn-lime" type="button" id="resumeBtn">继续上次测试（已完成 ${draft.answered} / 24）</button>`;
      html += ` <button class="btn btn-ghost" type="button" id="restartBtn">重新开始</button>`;
    }
    box.innerHTML = html;
    const viewSaved = $('#viewSavedBtn');
    if (viewSaved) viewSaved.addEventListener('click', () => renderResult(saved));
    const retake = $('#retakeBtn');
    if (retake) retake.addEventListener('click', () => startNew());
    const resume = $('#resumeBtn');
    if (resume) resume.addEventListener('click', () => {
      state.answers = draft.answers.slice();
      state.index = Math.min(draft.index || 0, 23);
      showQuiz();
    });
    const restart = $('#restartBtn');
    if (restart) restart.addEventListener('click', () => startNew());
  }

  function showView(name) {
    state.view = name;
    $('#intro').hidden = name !== 'intro';
    $('#quiz').hidden = name !== 'quiz';
    $('#result').hidden = name !== 'result';
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function startNew() {
    TF.storage.remove(RESULT_KEY);
    clearDraft();
    state.answers = new Array(state.data.questions.length).fill(null);
    state.index = 0;
    showQuiz();
  }

  function showQuiz() {
    showView('quiz');
    renderQuestion();
  }

  function renderQuestion() {
    const q = state.data.questions[state.index];
    const total = state.data.questions.length;
    $('#progressText').textContent = `${state.index + 1} / ${total}`;
    $('#progressBar').style.width = `${((state.index + 1) / total) * 100}%`;
    $('#qKicker').textContent = `QUESTION ${String(state.index + 1).padStart(2, '0')} · ${q.dim}`;
    $('#qTitle').textContent = q.text;
    const list = $('#scaleList');
    list.innerHTML = state.data.scale.map((item) => {
      const selected = state.answers[state.index] === item.value;
      return `<button class="scale-option${selected ? ' is-selected' : ''}" type="button" data-value="${item.value}">
        <span class="scale-dot" aria-hidden="true"></span>
        <span><b>${item.value}</b> · ${TF.escapeHTML(item.label)}</span>
      </button>`;
    }).join('');
    $$('#scaleList .scale-option').forEach((btn) => {
      btn.addEventListener('click', () => choose(Number(btn.dataset.value)));
    });
    $('#backBtn').disabled = state.index === 0;
    $('#nextBtn').disabled = typeof state.answers[state.index] !== 'number';
    $('#nextBtn').textContent = state.index === total - 1 ? '看结果 →' : '下一题 →';
  }

  function choose(value) {
    state.answers[state.index] = value;
    saveDraft();
    $$('#scaleList .scale-option').forEach((btn) => {
      btn.classList.toggle('is-selected', Number(btn.dataset.value) === value);
    });
    $('#nextBtn').disabled = false;
    clearTimeout(state.advanceTimer);
    state.advanceTimer = setTimeout(() => {
      if (state.index < state.data.questions.length - 1) {
        state.index += 1;
        renderQuestion();
      } else {
        finish();
      }
    }, 220);
  }

  function next() {
    if (typeof state.answers[state.index] !== 'number') { toast('先选一个更像你的选项'); return; }
    clearTimeout(state.advanceTimer);
    if (state.index < state.data.questions.length - 1) {
      state.index += 1;
      renderQuestion();
    } else {
      finish();
    }
  }

  function back() {
    if (state.index === 0) return;
    clearTimeout(state.advanceTimer);
    state.index -= 1;
    renderQuestion();
  }

  function neutral() {
    choose(3);
  }

  function score() {
    const dims = state.data.dimensions;
    const pct = {};
    const codeLetters = [];
    const clarityParts = [];
    dims.forEach((dim) => {
      let leftScore = 0, rightScore = 0, count = 0;
      state.data.questions.forEach((q, i) => {
        if (q.dim !== dim.key) return;
        const value = Number(state.answers[i]) || 3;
        const signed = value - 3;
        count += 1;
        if (q.pole === dim.left) leftScore += signed;
        else rightScore += signed;
      });
      // Signed scoring: agreeing with the left pole moves toward left;
      // agreeing with the right pole moves toward right. Disagreeing with
      // both poles stays near the middle instead of being counted as support
      // for the opposite pole.
      const span = Math.max(1, count * 2);
      const leftPct = TF.clamp(Math.round(50 + ((leftScore - rightScore) / span) * 50), 0, 100);
      const rightPct = 100 - leftPct;
      pct[dim.left] = leftPct;
      pct[dim.right] = rightPct;
      codeLetters.push(leftPct >= 50 ? dim.left : dim.right);
      clarityParts.push(Math.abs(leftPct - 50) * 2);
    });
    const code = codeLetters.join('');
    const clarity = Math.round(clarityParts.reduce((a, b) => a + b, 0) / clarityParts.length);
    return { version: 1, code, pct, clarity, answers: state.answers.slice(), savedAt: Date.now() };
  }

  function finish() {
    const unanswered = state.answers.filter((v) => typeof v !== 'number').length;
    if (unanswered > 0) {
      toast(`还有 ${unanswered} 题没选，可以先按“中间”补上`);
      const first = state.answers.findIndex((v) => typeof v !== 'number');
      if (first >= 0) { state.index = first; renderQuestion(); }
      return;
    }
    const result = score();
    TF.storage.set(RESULT_KEY, result);
    clearDraft();
    renderResult(result);
  }

  function dimBar(dim, pct) {
    const leftPct = typeof pct[dim.left] === 'number' ? pct[dim.left] : 50;
    const rightPct = typeof pct[dim.right] === 'number' ? pct[dim.right] : 50;
    const dominant = leftPct >= 50 ? dim.leftName : dim.rightName;
    return `<div class="dim-item">
      <div class="dim-head"><b>${dim.leftName} ${dim.left}</b><span>${leftPct}%</span></div>
      <div class="progress-line"><i style="width:${leftPct}%;background:${leftPct >= 50 ? 'var(--ink)' : 'var(--line-strong)'}"></i></div>
      <div class="dim-foot"><span>${dim.rightName} ${dim.right} ${rightPct}%</span><span>偏 ${dominant}</span></div>
    </div>`;
  }

  function clarityLabel(value) {
    if (value >= 70) return '清晰度较高：四组偏好之间差别比较明显。';
    if (value >= 40) return '清晰度中等：方向已经出现，但有些维度比较接近。';
    return '清晰度偏低：你在几组偏好之间比较平衡，建议把结果当作参考，不要当成固定标签。';
  }

  function renderResult(result) {
    const data = state.data;
    const info = data.types[result.code] || data.types.INTJ;
    const progress = TF.getProgress();
    const missing = progress.missing || [];
    $('#result').innerHTML = `
      <div class="result-hero" style="background:var(--pink-soft);box-shadow:8px 8px 0 var(--pink)">
        <div>
          <div class="kicker">YOUR MBTI STYLE</div>
          <h1>${TF.escapeHTML(info.nickname)}</h1>
          <p><strong>${TF.escapeHTML(result.code)}</strong> · ${TF.escapeHTML(info.tagline)}</p>
          <p class="mt-8">${TF.escapeHTML(info.summary)}</p>
          <div class="flex mt-16">
            <span class="pill">清晰度 ${result.clarity} / 100</span>
            <span class="pill pill-pink">${result.clarity >= 70 ? '方向清晰' : result.clarity >= 40 ? '中等清晰' : '边界型'}</span>
          </div>
        </div>
        <div class="result-code">${TF.escapeHTML(result.code)}<small>MBTI STYLE</small></div>
      </div>

      <div class="result-section">
        <div class="spread"><h2>四维偏好</h2><span class="small muted">${clarityLabel(result.clarity)}</span></div>
        <div class="dim-grid">${data.dimensions.map((dim) => dimBar(dim, result.pct)).join('')}</div>
      </div>

      <div class="result-section result-columns">
        <div class="card">
          <h2>你的工作风格</h2>
          <p>${TF.escapeHTML(info.workStyle)}</p>
          <p class="mt-8">${TF.escapeHTML(info.environment)}</p>
        </div>
        <div class="card">
          <h2>沟通方式</h2>
          <p>${TF.escapeHTML(info.communication)}</p>
        </div>
      </div>

      <div class="result-section result-columns">
        <div class="card">
          <h2>优势</h2>
          <ul>${info.strengths.map((x) => `<li>${TF.escapeHTML(x)}</li>`).join('')}</ul>
        </div>
        <div class="card">
          <h2>容易卡住的地方</h2>
          <ul>${info.blindSpots.map((x) => `<li>${TF.escapeHTML(x)}</li>`).join('')}</ul>
        </div>
      </div>

      <div class="result-section card">
        <h2>压力下可能会怎样</h2>
        <p>${TF.escapeHTML(info.stress)}</p>
      </div>

      <div class="result-section card">
        <h2>职业方向提示</h2>
        <p class="muted small">这是根据工作风格给的宽方向，不是职业排名。真正的个性化推荐要三套全测后再算。</p>
        <div class="flex mt-12">${info.careerHints.map((x) => `<span class="pill pill-pink">${TF.escapeHTML(x)}</span>`).join('')}</div>
      </div>

      <div class="result-section lock-card">
        <div>
          <h3>${progress.allDone ? '三套都完成了' : '职业推荐还差：' + (missing.join('、') || '三套全测')}</h3>
          <p>${progress.allDone ? '现在可以生成你的个性化职业匹配报告。' : '单测只给方向提示；补完天赋和职业兴趣后，才会把兴趣、天赋、人格和现实条件放在一起算。'}</p>
        </div>
        <div class="flex">
          <a class="btn btn-primary" href="${progress.allDone ? 'career.html' : 'index.html#modules'}">${progress.allDone ? '生成职业报告 →' : '去补测试 →'}</a>
          <a class="btn btn-ghost" href="jobs.html">先看职业库</a>
        </div>
      </div>

      <div class="flex mt-16">
        <button class="btn btn-primary" type="button" id="retakeResult">重新测一次</button>
        <a class="btn btn-ghost" href="index.html">返回首页</a>
        <a class="btn btn-ghost" href="career.html">去做职业兴趣</a>
      </div>
    `;
    showView('result');
    const retake = $('#retakeResult');
    if (retake) retake.addEventListener('click', () => startNew());
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function bind() {
    $('#startBtn').addEventListener('click', () => startNew());
    $('#backBtn').addEventListener('click', back);
    $('#nextBtn').addEventListener('click', next);
    $('#neutralBtn').addEventListener('click', neutral);
    $('#quitBtn').addEventListener('click', () => {
      if (confirm('退出后当前进度会保存，下次可以继续。确定退出？')) location.href = 'index.html';
    });
  }

  async function init() {
    try {
      const res = await fetch('data/mbti.json', { cache: 'force-cache' });
      if (!res.ok) throw new Error('MBTI 题库加载失败');
      state.data = await res.json();
      window.TF_MBTI_DATA = state.data;
      bind();
      updateSavedBox();
      const params = new URLSearchParams(location.search);
      if (params.get('retake') === '1') {
        TF.storage.remove(RESULT_KEY);
        clearDraft();
        startNew();
        return;
      }
      if (params.get('result') === '1') {
        const saved = TF.getMBTI();
        if (saved) { renderResult(saved); return; }
      }
      const saved = TF.getMBTI();
      if (saved && !params.get('result')) {
        // Keep the intro, but make the saved result easy to reopen.
        updateSavedBox();
      }
    } catch (err) {
      $('#intro').innerHTML = `<div class="card"><h2>题库加载失败</h2><p class="muted">${TF.escapeHTML(err.message || '请刷新重试')}。如果你是在本地直接打开文件，请用网页链接访问，或启动一个本地服务器。</p><a class="btn btn-primary" href="index.html">返回首页</a></div>`;
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();