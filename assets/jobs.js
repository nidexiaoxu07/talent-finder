(function () {
  'use strict';

  const state = {
    jobs: [], filtered: [], page: 1, perPage: 20,
    profile: null, scoreMap: new Map(), query: '', major: '', status: '', tag: ''
  };

  const $ = (sel) => document.querySelector(sel);

  function debounce(fn, wait = 220) {
    let timer;
    return (...args) => { clearTimeout(timer); timer = setTimeout(() => fn(...args), wait); };
  }

  function readParams() {
    const params = new URLSearchParams(location.search);
    state.query = params.get('q') || '';
    state.major = params.get('major') || '';
    state.status = params.get('status') || '';
    state.tag = params.get('tag') || '';
    if (params.get('filter') === 'new') state.tag = '新职业';
    $('#q').value = state.query;
    $('#major').value = state.major;
    $('#status').value = state.status;
    $('#tag').value = state.tag;
  }

  function apply(resetPage = true) {
    if (resetPage) state.page = 1;
    state.filtered = TF.sortJobs(TF.searchJobs(state.jobs, state.query, {
      major: state.major, status: state.status, tag: state.tag
    }));
    state.scoreMap = new Map();
    if (state.profile && state.filtered.length) {
      // Score only the current filtered set, but keep the original list for
      // statuses that are deliberately excluded from recommendations.
      try {
        const match = TF.computeMatch(state.profile, state.filtered, state.filtered.length);
        match.top.forEach((item) => state.scoreMap.set(item.job.id, item));
      } catch (e) { /* Jobs still render without scores. */ }
    }
    render();
  }

  function render() {
    const total = state.filtered.length;
    const pages = Math.max(1, Math.ceil(total / state.perPage));
    state.page = Math.min(state.page, pages);
    const start = (state.page - 1) * state.perPage;
    const rows = state.filtered.slice(start, start + state.perPage);
    const list = $('#jobList');
    $('#empty').hidden = total !== 0;
    $('#resultMeta').textContent = total
      ? `共 ${total.toLocaleString('zh-CN')} 条 · 第 ${state.page} / ${pages} 页${state.profile ? ' · 已按你的三套结果计算匹配分' : ' · 三套全测后显示匹配分'}`
      : '没有匹配结果';

    list.innerHTML = rows.map((job) => {
      const score = state.scoreMap.get(job.id);
      const excluded = job.status === 'declining' || job.status === 'obsolete';
      const scoreText = excluded ? '不推荐' : score ? score.score : (state.profile ? '—' : '全测后');
      const scoreLabel = excluded ? '行业风险' : '匹配分';
      return `<a class="job-row" href="${TF.jobHref(job)}">
        <div class="job-main">
          <b>${TF.escapeHTML(job.name)}</b>
          <span>${TF.escapeHTML(job.majorName)}${job.minorName ? ' · ' + TF.escapeHTML(job.minorName) : ''}</span>
          <div class="job-tags mt-8">
            ${(job.tags || []).filter((t) => t !== '新职业' && t !== '平台/自由职业补充').slice(0, 3).map((t) => `<span class="pill">${TF.escapeHTML(t)}</span>`).join('')}
            ${job.featured ? '<span class="pill pill-lime">精细画像</span>' : ''}
          </div>
        </div>
        <div class="job-tags">
          <span class="pill ${job.status === 'new' ? 'pill-blue' : job.status === 'declining' ? 'pill-orange' : ''}">${TF.statusLabel(job.status)}</span>
          <span class="pill">需求 ${job.demand}</span>
          <span class="pill">自动化 ${job.automation}</span>
        </div>
        <div class="job-score"><b>${scoreText}</b><span>${scoreLabel}</span></div>
      </a>`;
    }).join('');

    renderPagination(pages);
  }

  function renderPagination(pages) {
    const box = $('#pagination');
    if (pages <= 1) { box.innerHTML = ''; return; }
    const current = state.page;
    const nums = [];
    const add = (n) => { if (n >= 1 && n <= pages && !nums.includes(n)) nums.push(n); };
    add(1);
    for (let i = current - 2; i <= current + 2; i++) add(i);
    add(pages);
    nums.sort((a, b) => a - b);
    const bits = [];
    let prev = 0;
    nums.forEach((n) => {
      if (prev && n - prev > 1) bits.push('<span>…</span>');
      bits.push(`<button class="btn btn-sm ${n === current ? 'btn-primary' : 'btn-ghost'}" type="button" data-page="${n}">${n}</button>`);
      prev = n;
    });
    box.innerHTML = `<button class="btn btn-sm btn-ghost" type="button" data-page="${current - 1}" ${current === 1 ? 'disabled' : ''}>← 上一页</button>${bits.join('')}<button class="btn btn-sm btn-ghost" type="button" data-page="${current + 1}" ${current === pages ? 'disabled' : ''}>下一页 →</button>`;
    box.querySelectorAll('button[data-page]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const page = Number(btn.dataset.page);
        if (page >= 1 && page <= pages && page !== state.page) {
          state.page = page;
          render();
          window.scrollTo({ top: $('#listTitle').offsetTop - 20, behavior: 'smooth' });
        }
      });
    });
  }

  function bind() {
    const applyDebounced = debounce(() => {
      state.query = $('#q').value.trim();
      state.major = $('#major').value;
      state.status = $('#status').value;
      state.tag = $('#tag').value;
      apply();
    }, 220);
    $('#q').addEventListener('input', applyDebounced);
    ['#major', '#status', '#tag'].forEach((sel) => {
      $(sel).addEventListener('change', () => {
        state.major = $('#major').value;
        state.status = $('#status').value;
        state.tag = $('#tag').value;
        apply();
      });
    });
    $('#resetBtn').addEventListener('click', () => {
      $('#q').value = '';
      $('#major').value = '';
      $('#status').value = '';
      $('#tag').value = '';
      state.query = ''; state.major = ''; state.status = ''; state.tag = '';
      apply();
    });
  }

  async function init() {
    readParams();
    bind();
    state.profile = TF.buildProfile();
    try {
      const [jobs, meta] = await Promise.all([TF.loadJobs(), TF.loadMeta()]);
      state.jobs = jobs;
      if (meta && meta.total) $('#libraryCount').textContent = meta.total.toLocaleString('zh-CN') + '+ 条';
      apply();
    } catch (err) {
      $('#resultMeta').textContent = '职业库加载失败';
      $('#jobList').innerHTML = `<div class="card"><h3>职业库加载失败</h3><p class="muted">${TF.escapeHTML(err.message || '请刷新重试')}</p><button class="btn btn-primary" type="button" onclick="location.reload()">重新加载</button></div>`;
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();