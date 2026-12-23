(function () {
  'use strict';

  const DRAFT_KEY = 'tf_career_draft_v1';
  const RESULT_KEY = 'tf_career_v1';
  const state = {
    data: null, questions: [], answers: [], index: 0, view: 'intro',
    advanceTimer: null, jobs: null, cities: [], showAll: false
  };

  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));

  function toast(msg) { TF.toast(msg); }

  function buildQuestions() {
    state.questions = [
      ...state.data.questions.map((q) => ({ ...q, kind: 'interest' })),
      ...state.data.conditions.map((c) => ({
        kind: 'condition', id: c.id, title: c.title, text: c.question, options: c.options
      }))
    ];
  }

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
    const saved = TF.getCareer();
    const draft = loadDraft();
    let html = '';
    if (saved) {
      const top = TF.RIASEC_KEYS.slice().sort((a, b) => (saved.riasec[b] || 0) - (saved.riasec[a] || 0)).slice(0, 3);
      html += `<button class="btn btn-lime" type="button" id="viewSavedBtn">查看上次结果 · ${top.map((k) => TF.RIASEC_LABELS[k]).join(' / ')}</button>`;
      html += ` <button class="btn btn-ghost" type="button" id="retakeBtn">重新测</button>`;
    } else if (draft) {
      html += `<button class="btn btn-lime" type="button" id="resumeBtn">继续上次测试（已完成 ${draft.answered} / 24）</button>`;
      html += ` <button class="btn btn-ghost" type="button" id="restartBtn">重新开始</button>`;
    }
    box.innerHTML = html;
    const viewSaved = $('#viewSavedBtn');
    if (viewSaved) viewSaved.addEventListener('click', () => renderSaved());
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
    state.answers = new Array(24).fill(null);
    state.index = 0;
    showQuiz();
  }

  function showQuiz() {
    showView('quiz');
    renderQuestion();
  }

  function renderQuestion() {
    const q = state.questions[state.index];
    const total = 24;
    $('#progressText').textContent = `${state.index + 1} / ${total}`;
    $('#progressBar').style.width = `${((state.index + 1) / total) * 100}%`;
    if (q.kind === 'interest') {
      $('#qKicker').textContent = `RIASEC · ${q.type} · ${String(state.index + 1).padStart(2, '0')}`;
      $('#qHint').textContent = '凭第一反应选。没有正确答案，选“更像平时的你”的那个。';
    } else {
      $('#qKicker').textContent = `现实条件 · ${q.title}`;
      $('#qHint').textContent = '选最接近你当前情况的一项。没有“应该选”的答案，真实一点更有用。';
    }
    $('#qTitle').textContent = q.text;
    const options = q.kind === 'interest'
      ? state.data.scale.map((x) => ({ value: x.value, label: `${x.value} · ${x.label}`, desc: '' }))
      : q.options.map((x) => ({ value: x.value, label: x.label, desc: x.desc || '' }));
    const current = state.answers[state.index];
    $('#scaleList').innerHTML = options.map((item) => `
      <button class="scale-option${current === item.value ? ' is-selected' : ''}" type="button" data-value="${item.value}">
        <span class="scale-dot" aria-hidden="true"></span>
        <span><b>${TF.escapeHTML(item.label)}</b>${item.desc ? `<span class="option-sub">${TF.escapeHTML(item.desc)}</span>` : ''}</span>
      </button>
    `).join('');
    $$('#scaleList .scale-option').forEach((btn) => {
      btn.addEventListener('click', () => choose(Number(btn.dataset.value)));
    });
    $('#backBtn').disabled = state.index === 0;
    $('#nextBtn').disabled = typeof current !== 'number';
    $('#nextBtn').textContent = state.index === total - 1 ? '看结果 →' : '下一题 →';
    $('#neutralBtn').hidden = q.kind !== 'interest';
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
      if (state.index < 23) {
        state.index += 1;
        renderQuestion();
      } else {
        finish();
      }
    }, 230);
  }

  function next() {
    if (typeof state.answers[state.index] !== 'number') { toast('先选一个更接近你的选项'); return; }
    clearTimeout(state.advanceTimer);
    if (state.index < 23) {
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

  function score() {
    const riasec = {};
    TF.RIASEC_KEYS.forEach((key) => {
      let sum = 0;
      state.data.questions.forEach((q, i) => {
        if (q.type === key) sum += Number(state.answers[i]) || 3;
      });
      // 3 questions × 1–5 -> 0–100
      riasec[key] = Math.round(((sum - 3) / 12) * 100);
    });
    const conditions = {};
    state.data.conditions.forEach((c, i) => {
      conditions[c.id] = Number(state.answers[18 + i]) || 3;
    });
    const sorted = TF.RIASEC_KEYS.map((k) => riasec[k]).sort((a, b) => b - a);
    const clarity = Math.round(Math.max(0, Math.min(100, (sorted[0] - sorted[2]) * 1.6 + (sorted[0] - sorted[1]) * 0.8)));
    return {
      version: 1,
      riasec,
      conditions,
      clarity,
      answers: {
        interest: state.answers.slice(0, 18),
        conditions: state.answers.slice(18)
      },
      savedAt: Date.now()
    };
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
    renderSaved();
  }

  function renderSaved() {
    const saved = TF.getCareer();
    if (!saved) { showView('intro'); updateSavedBox(); return; }
    const p = TF.getProgress();
    if (p.allDone) renderReport();
    else renderInterestResult(saved);
  }

  function riasecBar(key, value) {
    const meta = state.data.riasec.find((x) => x.key === key);
    return `<div class="dim-item">
      <div class="dim-head"><b>${meta ? meta.name : key} · ${meta ? meta.short : ''}</b><span>${value}</span></div>
      <div class="progress-line"><i style="width:${value}%;background:${meta ? meta.color : 'var(--ink)'}"></i></div>
      <div class="dim-foot"><span>${meta ? meta.desc : ''}</span></div>
    </div>`;
  }

  function interestTasks(topKeys) {
    const map = {
      R: ['动手制作、拆装和调试', '到现场处理具体问题', '操作设备、工具或机械'],
      I: ['研究原因、做实验、找规律', '分析数据、读资料、写结论', '解决需要长时间思考的复杂问题'],
      A: ['写、画、拍摄、剪辑或表演', '做有审美和风格的东西', '想新点子、做原创内容'],
      S: ['帮助别人解决具体困难', '教学、培训、照护或咨询', '和人建立长期信任关系'],
      E: ['说服别人、推动项目', '组织资源、带头做事', '把想法变成生意或成果'],
      C: ['整理资料、数据和流程', '按规则核对、保证准确', '把混乱的信息变得有条理']
    };
    return topKeys.flatMap((k) => map[k] || []).slice(0, 6);
  }

  function interestEnvironments(bottomKeys) {
    const map = {
      R: '长期坐办公室、只处理文件',
      I: '节奏很快、不需要深入思考的重复工作',
      A: '高度标准化、没有表达空间的工作',
      S: '几乎不和人打交道的工作',
      E: '完全没有自主权、不能推动事情的工作',
      C: '规则混乱、随时变化、没人核对的工作'
    };
    return bottomKeys.map((k) => map[k]).filter(Boolean).slice(0, 3);
  }

  function renderInterestResult(result) {
    const top = TF.RIASEC_KEYS.slice().sort((a, b) => (result.riasec[b] || 0) - (result.riasec[a] || 0));
    const top3 = top.slice(0, 3);
    const bottom2 = top.slice(-2);
    const progress = TF.getProgress();
    const missing = progress.missing || [];
    $('#result').innerHTML = `
      <div class="result-hero" style="background:var(--green-soft);box-shadow:8px 8px 0 var(--green)">
        <div>
          <div class="kicker">YOUR INTEREST PROFILE</div>
          <h1>${top3.map((k) => TF.RIASEC_LABELS[k]).join(' · ')}</h1>
          <p>你的兴趣主线更靠近这三类任务。单测只说明“你愿意靠近什么”，不代表你已经具备对应能力。</p>
          <div class="flex mt-16">
            <span class="pill">兴趣清晰度 ${result.clarity} / 100</span>
            <span class="pill pill-green">${result.clarity >= 60 ? '主线比较清楚' : '多方向并存'}</span>
          </div>
        </div>
        <div class="result-code" style="font-size:clamp(38px,7vw,68px)">${top3.map((k) => k).join(' · ')}<small>RIASEC</small></div>
      </div>

      <div class="result-section">
        <h2>六型兴趣分布</h2>
        <div class="dim-grid">${TF.RIASEC_KEYS.map((k) => riasecBar(k, result.riasec[k] || 0)).join('')}</div>
      </div>

      <div class="result-section result-columns">
        <div class="card">
          <h2>你可能喜欢的任务</h2>
          <ul>${interestTasks(top3).map((x) => `<li>${TF.escapeHTML(x)}</li>`).join('')}</ul>
        </div>
        <div class="card">
          <h2>可能不太合拍的环境</h2>
          <ul>${interestEnvironments(bottom2).map((x) => `<li>${TF.escapeHTML(x)}</li>`).join('')}</ul>
        </div>
      </div>

      <div class="result-section card">
        <h2>你的六个现实条件</h2>
        <div class="flex">
          <span class="pill">学历投入：${['', '3 个月内', '3–12 个月', '1–2 年', '2 年以上'][result.conditions.edu] || '未填'}</span>
          <span class="pill">经验：${['', '几乎没有', '做过一些', '有相关经验', '比较丰富'][result.conditions.exp] || '未填'}</span>
          <span class="pill">环境：${['', '办公室', '户外/现场', '室内外混合', '都可以'][result.conditions.env] || '未填'}</span>
          <span class="pill">社交：${result.conditions.social} / 5</span>
          <span class="pill">体力：${result.conditions.physical} / 5</span>
          <span class="pill">稳定/成长：${result.conditions.change} / 5</span>
        </div>
      </div>

      <div class="result-section lock-card">
        <div>
          <h3>${progress.allDone ? '三套都完成了' : '职业推荐还差：' + (missing.join('、') || '三套全测')}</h3>
          <p>${progress.allDone ? '现在可以生成你的个性化职业匹配报告。' : '单测只给兴趣画像；补完天赋和 MBTI 后，才会把兴趣、天赋、人格和现实条件放在一起算。'}</p>
        </div>
        <div class="flex">
          <a class="btn btn-primary" href="${progress.allDone ? 'career.html' : 'index.html#modules'}">${progress.allDone ? '生成职业报告 →' : '去补测试 →'}</a>
          <a class="btn btn-ghost" href="jobs.html">先看职业库</a>
        </div>
      </div>

      <div class="flex mt-16">
        <button class="btn btn-primary" type="button" id="retakeResult">重新测一次</button>
        <a class="btn btn-ghost" href="index.html">返回首页</a>
        <a class="btn btn-ghost" href="talent.html">去做天赋测试</a>
        <a class="btn btn-ghost" href="mbti.html">去做 MBTI</a>
      </div>
    `;
    showView('result');
    const retake = $('#retakeResult');
    if (retake) retake.addEventListener('click', () => startNew());
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function jobRow(item, index) {
    const job = item.job;
    return `<a class="job-row" href="${TF.jobHref(job)}">
      <div class="job-main">
        <b>${index ? `<span class="mono muted" style="font-size:12px">#${index}</span> ` : ''}${TF.escapeHTML(job.name)}</b>
        <span>${TF.escapeHTML(job.majorName)}${job.minorName ? ' · ' + TF.escapeHTML(job.minorName) : ''} · ${TF.escapeHTML(item.cluster)}</span>
        <div class="job-tags mt-8">${item.reasons.map((r) => `<span class="pill pill-green">${TF.escapeHTML(r)}</span>`).join('')}${item.risk === '高' ? '<span class="pill pill-orange">风险偏高</span>' : ''}</div>
      </div>
      <div class="job-tags">${(job.tags || []).filter((t) => t !== '新职业' && t !== '平台/自由职业补充').slice(0, 3).map((t) => `<span class="pill">${TF.escapeHTML(t)}</span>`).join('')}<span class="pill ${job.status === 'new' ? 'pill-blue' : ''}">${TF.statusLabel(job.status)}</span></div>
      <div class="job-score"><b>${item.score}</b><span>匹配分</span></div>
    </a>`;
  }

  function renderReport() {
    const profile = TF.buildProfile();
    if (!profile) { renderSaved(); return; }
    const progress = TF.getProgress();
    const confidence = TF.confidenceOf(progress);
    $('#result').innerHTML = `<div class="card"><div class="kicker">CAREER REPORT</div><h1 style="font-family:'Songti SC','Noto Serif SC',serif;font-size:clamp(32px,5vw,54px);margin:10px 0">正在计算你的职业匹配…</h1><p class="muted">先把兴趣、天赋、人格和现实条件放在一起，再从职业库里筛掉衰退和已取消职业。</p></div>`;
    showView('result');
    Promise.all([TF.loadJobs(), TF.loadMeta()]).then(([jobs, meta]) => {
      state.jobs = jobs;
      const match = TF.computeMatch(profile, jobs, 30);
      const top = match.top;
      const top10 = top.slice(0, 10);
      const rest = top.slice(10);
      const topJob = top[0];
      const topClusters = match.topClusters;
      const topRiasec = TF.RIASEC_KEYS.slice().sort((a, b) => (profile.riasec[b] || 0) - (profile.riasec[a] || 0)).slice(0, 3);
      const topTalent = TF.TALENT_KEYS.slice().sort((a, b) => (profile.talent[b] || 0) - (profile.talent[a] || 0)).slice(0, 2);

      $('#result').innerHTML = `
        <div class="result-hero" style="background:var(--lime);box-shadow:8px 8px 0 var(--orange)">
          <div>
            <div class="kicker">YOUR CAREER MATCH</div>
            <h1>你的职业匹配报告</h1>
            <p>${topClusters.map((c) => c.name).join(' · ')}。下面是按“兴趣 35% + 天赋 30% + 人格/工作风格 15% + 能力门槛 10% + 环境/价值观 10%”算出的方向，不是招聘结论。</p>
            <div class="flex mt-16">
              <span class="pill">${confidence.label}</span>
              <span class="pill pill-green">${match.total} 个可推荐职业</span>
              <span class="pill">MBTI ${TF.escapeHTML(profile.mbti.code)}</span>
              <span class="pill">不展示薪资</span>
              ${match.blocked ? `<span class="pill pill-muted">${match.blocked} 个因学历投入差距暂不推荐</span>` : ''}
            </div>
          </div>
          <div class="result-code" style="font-size:clamp(32px,5vw,54px)">TOP ${top.length}<small>CAREER MATCH</small></div>
        </div>

        <div class="result-section grid-3">
          <div class="card"><div class="pill pill-blue">兴趣</div><h3 style="margin:8px 0 4px">${topRiasec.map((k) => TF.RIASEC_LABELS[k]).join(' / ')}</h3><p class="small muted">你更愿意靠近的任务类型。</p></div>
          <div class="card"><div class="pill pill-pink">天赋</div><h3 style="margin:8px 0 4px">${topTalent.map((k) => TF.TALENT_LABELS[k]).join(' / ')}</h3><p class="small muted">你更容易进入状态、做完更有能量的方向。</p></div>
          <div class="card"><div class="pill pill-green">人格</div><h3 style="margin:8px 0 4px">${TF.escapeHTML(profile.mbti.code)} · ${TF.escapeHTML((TF.mbtiTypeInfo(profile.mbti.code) || {}).nickname || '')}</h3><p class="small muted">你的工作方式、沟通和压力反应。</p></div>
        </div>

        <div class="result-section card">
          <h2>三套结果怎么合</h2>
          <div class="grid-3">
            <div><b>兴趣 35%</b><p class="small muted">你愿不愿意长期靠近这类任务。喜欢不等于擅长，但完全没兴趣很难坚持。</p></div>
            <div><b>天赋 30%</b><p class="small muted">你做什么更容易进入状态、做完还有能量。它决定同样的努力，哪里回报更快。</p></div>
            <div><b>人格 15%</b><p class="small muted">你怎么沟通、怎么决策、在什么环境里更舒服。它影响工作方式，不决定能力高低。</p></div>
          </div>
          <p class="small muted mt-12">现实条件占 20%：学历/证书投入、经验、环境、社交、体力、稳定偏好。学历/证书投入与你差距过大的职业不会进入 Top 30，但仍可在职业库查看。</p>
        </div>

        <div class="result-section">
          <div class="section-head"><div><div class="kicker">TOP CLUSTERS</div><h2>最适合先看的 3 个职业族群</h2></div><p>族群分是前 3 个职业的平均匹配分，用来看方向，不是让你只选一个。</p></div>
          <div class="grid-3">
            ${topClusters.map((cluster, ci) => `<div class="card">
              <div class="spread"><span class="pill pill-lime">0${ci + 1}</span><span class="mono">${cluster.score}</span></div>
              <h3 style="margin:10px 0 8px;font-family:'Songti SC','Noto Serif SC',serif;font-size:24px">${TF.escapeHTML(cluster.name)}</h3>
              ${cluster.items.map((item) => `<a class="list-row" href="${TF.jobHref(item.job)}"><span><b>${TF.escapeHTML(item.job.name)}</b><span>${item.reasons[0] || ''}</span></span><span class="mono">${item.score}</span></a>`).join('')}
            </div>`).join('')}
          </div>
        </div>

        <div class="result-section">
          <div class="section-head"><div><div class="kicker">TOP 30</div><h2>个性化职业列表</h2></div><p>分数是相对匹配度，不是成功概率。点进详情看工作内容、入门路径和风险。</p></div>
          <div class="job-list">${top10.map((item, i) => jobRow(item, i + 1)).join('')}</div>
          ${rest.length ? `<details class="mt-12"><summary class="btn btn-ghost" style="display:inline-flex">展开第 11–${top.length} 名 ↓</summary><div class="job-list mt-12">${rest.map((item, i) => jobRow(item, i + 11)).join('')}</div></details>` : ''}
        </div>

        <div class="result-section grid-2">
          <div class="card">
            <div class="pill pill-orange">7 天</div>
            <h2 style="margin-top:8px">先做一次低成本验证</h2>
            <p>从 Top 3 里选 1 个职业，找 3 条真实招聘信息或 2 位从业者的公开描述，写下“每天实际在做什么”。再做一个 2 小时就能完成的小任务：一段代码、一张图、一次访谈、一次跟做都算。</p>
          </div>
          <div class="card">
            <div class="pill pill-green">30 天</div>
            <h2 style="margin-top:8px">做出一个能拿出手的东西</h2>
            <p>围绕同一个方向，完成一个小作品、入门证书或 3 次从业者访谈。记录做完之后的能量感：是“还想继续”，还是“只是看起来不错”。再决定要不要加码。</p>
          </div>
        </div>

        ${match.caution.length ? `<div class="result-section card"><div class="pill pill-orange">谨慎方向</div><h2 style="margin-top:8px">兴趣匹配，但现实门槛或行业风险要留意</h2><div class="job-list mt-12">${match.caution.map((item) => jobRow(item, 0)).join('')}</div><p class="small muted mt-8">这些方向不是不能选，而是需要先补门槛、看清行业变化，或者先做小规模验证。</p></div>` : ''}

        <div class="result-section card" id="citySection">
          <div class="spread"><div><div class="pill pill-blue">城市视角</div><h2 style="margin-top:8px">默认按全国看，不绑定你的位置</h2></div><span class="small muted">不展示薪资</span></div>
          <p class="small muted">职业匹配分不依赖城市。选择城市后，只影响“重点产业”和“本地招聘渠道”的提示；没有选择时，按全国数据看。</p>
          <div class="filters mt-12" style="grid-template-columns:1fr">
            <div class="field"><label for="citySelect">按城市看（可选）</label><select class="select" id="citySelect"><option value="">全国（默认）</option></select></div>
          </div>
          <div id="cityInfo" class="mt-12"><div class="note">当前按全国看。全国用户都可以使用；不会读取你的定位，也不会默认某个城市。</div></div>
        </div>

        <div class="result-section flex">
          <a class="btn btn-primary" href="jobs.html">打开全部职业库 →</a>
          <button class="btn btn-ghost" type="button" id="retakeReport">重新测职业兴趣</button>
          <a class="btn btn-ghost" href="index.html">返回首页</a>
        </div>
      `;
      showView('result');
      const retake = $('#retakeReport');
      if (retake) retake.addEventListener('click', () => startNew());
      loadCities().then(() => {
        const select = $('#citySelect');
        if (!select) return;
        state.cities.forEach((city) => {
          const opt = document.createElement('option');
          opt.value = city.name;
          opt.textContent = `${city.province} · ${city.name}（${city.tier}）`;
          select.appendChild(opt);
        });
        select.addEventListener('change', () => renderCityInfo(select.value));
      });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }).catch((err) => {
      $('#result').innerHTML = `<div class="card"><h2>职业数据加载失败</h2><p class="muted">${TF.escapeHTML(err.message || '请刷新重试')}</p><a class="btn btn-primary" href="index.html">返回首页</a></div>`;
    });
  }

  let citiesPromise = null;
  function loadCities() {
    if (state.cities.length) return Promise.resolve(state.cities);
    if (citiesPromise) return citiesPromise;
    citiesPromise = fetch('data/cities.json', { cache: 'force-cache' })
      .then((res) => res.ok ? res.json() : [])
      .then((rows) => { state.cities = rows || []; return state.cities; })
      .catch(() => []);
    return citiesPromise;
  }

  function renderCityInfo(name) {
    const box = $('#cityInfo');
    if (!box) return;
    if (!name) {
      box.innerHTML = '<div class="note">当前按全国看。全国用户都可以使用；不会读取你的定位，也不会默认某个城市。</div>';
      return;
    }
    const city = state.cities.find((x) => x.name === name);
    if (!city) {
      box.innerHTML = '<div class="note">这个城市暂未收录精细产业标签。可以先用全国数据看职业方向，再到本地招聘平台核对岗位。</div>';
      return;
    }
    box.innerHTML = `<div class="card" style="box-shadow:none">
      <div class="spread"><b>${TF.escapeHTML(city.province)} · ${TF.escapeHTML(city.name)}</b><span class="pill">${TF.escapeHTML(city.tier)}</span></div>
      <div class="flex mt-8">${city.industries.map((x) => `<span class="pill pill-blue">${TF.escapeHTML(x)}</span>`).join('')}</div>
      <p class="small muted mt-8">常见渠道：${city.channels.map((x) => TF.escapeHTML(x)).join('、')}。具体岗位和要求以当地招聘信息为准；这里不展示薪资。</p>
    </div>`;
  }

  function bind() {
    $('#startBtn').addEventListener('click', () => startNew());
    $('#backBtn').addEventListener('click', back);
    $('#nextBtn').addEventListener('click', next);
    $('#neutralBtn').addEventListener('click', () => choose(3));
    $('#quitBtn').addEventListener('click', () => {
      if (confirm('退出后当前进度会保存，下次可以继续。确定退出？')) location.href = 'index.html';
    });
  }

  async function init() {
    try {
      const res = await fetch('data/career.json', { cache: 'force-cache' });
      if (!res.ok) throw new Error('职业兴趣题库加载失败');
      state.data = await res.json();
      buildQuestions();
      bind();
      updateSavedBox();
      const params = new URLSearchParams(location.search);
      if (params.get('retake') === '1') {
        TF.storage.remove(RESULT_KEY);
        clearDraft();
        startNew();
        return;
      }
      const saved = TF.getCareer();
      if (saved) {
        renderSaved();
        return;
      }
    } catch (err) {
      $('#intro').innerHTML = `<div class="card"><h2>题库加载失败</h2><p class="muted">${TF.escapeHTML(err.message || '请刷新重试')}。如果你是在本地直接打开文件，请用网页链接访问，或启动一个本地服务器。</p><a class="btn btn-primary" href="index.html">返回首页</a></div>`;
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();