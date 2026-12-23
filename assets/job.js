(function () {
  'use strict';

  const state = { jobs: [], job: null, detail: null, profile: null, cities: [] };
  const $ = (sel) => document.querySelector(sel);

  function skillsFor(job) {
    const text = `${job.name} ${(job.tags || []).join(' ')} ${job.majorName || ''}`;
    const rules = [
      [/软件|程序|数据|人工智能|算法|网络|云|数字|智能|电子|通信/, ['需求分析', '工具/软件使用', '逻辑与数据', '沟通协作']],
      [/医|药|护理|康复|口腔|卫生|养老|照护|健康/, ['基础照护', '沟通共情', '规范记录', '应急处理']],
      [/教师|教育|培训|教练|研学|课程/, ['课程设计', '表达讲解', '沟通反馈', '活动组织']],
      [/设计|创意|传媒|内容|摄影|剪辑|动画|游戏|插画|主播|直播/, ['审美判断', '内容/作品输出', '工具使用', '客户沟通']],
      [/销售|市场|运营|电商|商务|经纪|管理|采购|贸易|金融|保险/, ['客户沟通', '需求判断', '推进跟进', '数据复盘']],
      [/会计|财务|审计|行政|人事|法务|文秘|客服|审核|质检/, ['文档处理', '流程执行', '细致核对', '沟通协作']],
      [/焊工|钳工|车工|铣工|铸工|锻工|装配|维修|安装|操作工|司机|施工|电工|管道|机械|制造|加工|车间/, ['工具使用', '安全规范', '实操调试', '故障判断']],
      [/农|林|牧|渔|种植|养殖|园艺|兽医|地质|测绘|采矿|水利|环境|气象|物流|配送|快递|外卖/, ['现场作业', '设备/工具使用', '安全规范', '沟通协作']]
    ];
    const out = [];
    rules.forEach(([re, arr]) => { if (re.test(text)) out.push(...arr); });
    if (!out.length) out.push('学习能力', '沟通协作', '执行跟进', '复盘改进');
    return Array.from(new Set(out)).slice(0, 6);
  }

  function certsFor(job) {
    const name = job.name;
    if (/教师|幼儿园|小学|中学|职业学校/.test(name)) return ['教师资格证（视岗位）', '普通话等级（视岗位）'];
    if (/护士|护理/.test(name)) return ['护士执业资格（视岗位）', '相关职业技能等级证书'];
    if (/电工|焊工|车工|铣工|钳工|制冷|电梯|消防设施/.test(name)) return ['特种作业/职业技能等级证书（视岗位）'];
    if (/会计|审计|税务/.test(name)) return ['会计/审计/税务相关资格（视岗位）'];
    if (/法律|律师|法官/.test(name)) return ['法律职业资格（视岗位）'];
    if (/导游|旅游/.test(name)) return ['导游资格（视岗位）'];
    if (/厨师|面点|咖啡|调酒|烘焙/.test(name)) return ['相关职业技能等级证书（视岗位）'];
    if (/宠物|兽医/.test(name)) return ['执业兽医/宠物相关培训证明（视岗位）'];
    if (/建筑|施工|工程/.test(name)) return ['建造师/施工员/安全员等（视岗位）'];
    return ['以国家职业标准/招聘要求为准'];
  }

  function renderMatch(job) {
    if (!state.profile) {
      return `<div class="detail-card">
        <h2>适合你吗？</h2>
        <p class="muted">完成天赋、MBTI、职业兴趣三套测试后，这里会显示这个职业的匹配分、匹配理由和需要补的门槛。</p>
        <div class="flex"><a class="btn btn-primary" href="index.html#modules">去完成测试 →</a><a class="btn btn-ghost" href="career.html">看职业兴趣</a></div>
      </div>`;
    }
    const result = TF.computeMatch(state.profile, [job], 1);
    const item = result.top[0];
    if (!item) {
      return `<div class="detail-card">
        <h2>适合你吗？</h2>
        <p class="muted">这个职业目前不在推荐池里：可能因为行业需求偏低、自动化风险偏高，或状态为衰退/已取消。它仍然可以查看，但不建议作为首选。</p>
        <a class="btn btn-ghost" href="jobs.html">看同类正常职业 →</a>
      </div>`;
    }
    return `<div class="detail-card">
      <div class="spread"><h2 style="margin:0">适合你吗？</h2><span class="pill pill-green">匹配分 ${item.score}</span></div>
      <div class="flex mt-12">${item.reasons.map((r) => `<span class="pill pill-green">${TF.escapeHTML(r)}</span>`).join('')}</div>
      <p class="small muted mt-12">需要留意：${item.gaps.map((g) => TF.escapeHTML(g)).join('；')}。分数是相对匹配度，不是成功概率。</p>
      <a class="btn btn-ghost btn-sm mt-12" href="career.html">看完整 Top 30 报告 →</a>
    </div>`;
  }

  function renderCity(job) {
    return `<div class="detail-card">
      <div class="spread"><h2 style="margin:0">城市视角</h2><span class="small muted">不展示薪资</span></div>
      <p class="small muted">默认按全国看，不读取你的位置。选择城市后，只影响产业提示和招聘渠道。</p>
      <div class="field mt-12"><label for="citySelect">按城市看（可选）</label><select class="select" id="citySelect"><option value="">全国（默认）</option></select></div>
      <div id="cityInfo" class="mt-12"><div class="note">当前按全国看。具体岗位以当地招聘信息为准。</div></div>
    </div>`;
  }

  function render() {
    const job = state.job;
    const detail = state.detail || {};
    const tasks = Array.isArray(detail.tasks) ? detail.tasks : [];
    const definition = detail.definition || job.definition || '该职业暂无公开定义。';
    const genericTags = new Set(['新职业', '平台/自由职业补充', '企业']);
    const myTags = (job.tags || []).filter((t) => !genericTags.has(t));
    const related = state.jobs
      .filter((x) => x.id !== job.id && (job.minor ? x.minor === job.minor : x.major === job.major))
      .map((x) => ({
        job: x,
        shared: (x.tags || []).filter((t) => myTags.includes(t) && !genericTags.has(t)).length
      }))
      .sort((a, b) => b.shared - a.shared || (b.job.featured ? 1 : 0) - (a.job.featured ? 1 : 0) || (b.job.demand || 0) - (a.job.demand || 0))
      .slice(0, 5)
      .map((x) => x.job);
    const statusText = job.status === 'new' ? '人社部新职业，信息可能还在完善' : job.status === 'declining' ? '行业需求下降，不建议作为首选' : job.status === 'obsolete' ? '已取消或基本消失，不建议选择' : '当前正常职业';
    document.title = `${job.name}｜天赋探测器 2.0.2`;

    $('#jobRoot').innerHTML = `
      <section class="detail-hero">
        <div class="kicker">OCCUPATION PROFILE${job.code ? ' · ' + TF.escapeHTML(job.code) : ''}</div>
        <h1>${TF.escapeHTML(job.name)}</h1>
        <div class="detail-meta">
          <span class="pill">${TF.escapeHTML(job.majorName)}</span>
          ${job.minorName ? `<span class="pill">${TF.escapeHTML(job.minorName)}</span>` : ''}
          <span class="pill ${job.status === 'new' ? 'pill-blue' : job.status === 'declining' ? 'pill-orange' : ''}">${TF.statusLabel(job.status)}</span>
          ${job.featured ? '<span class="pill pill-lime">精细画像</span>' : '<span class="pill">基础信息</span>'}
          <span class="pill pill-muted">不展示薪资</span>
        </div>
        <p class="mt-12" style="max-width:820px">${TF.escapeHTML(definition)}</p>
        <div class="grid-3 mt-16">
          <div class="stat"><b>${job.demand}</b><span>需求指数 / 100</span></div>
          <div class="stat"><b>${job.automation}</b><span>自动化风险 / 100</span></div>
          <div class="stat"><b style="font-size:14px;line-height:1.4">${TF.escapeHTML(job.entryLabel)}</b><span>入门门槛（参考）</span></div>
        </div>
        <div class="note mt-12"><strong>状态：</strong>${statusText}。学历门槛参考：${TF.escapeHTML(job.educationLabel)}；具体以招聘信息为准。</div>
      </section>

      <div class="detail-grid">
        <div>
          <div class="detail-card">
            <h2>工作内容</h2>
            <p>${TF.escapeHTML(definition)}</p>
            ${tasks.length ? `<h3 style="font-size:15px;margin:14px 0 6px">主要工作任务</h3><ul class="task-list">${tasks.map((t) => `<li>${TF.escapeHTML(t.replace(/^\d+[.．]\s*/, ''))}</li>`).join('')}</ul>` : '<p class="small muted">该职业暂无公开任务描述。</p>'}
            ${detail.workTypes ? `<p class="small muted mt-12">包含工种：${TF.escapeHTML(detail.workTypes)}</p>` : ''}
          </div>

          <div class="detail-card mt-16">
            <h2>入门路径</h2>
            <p><strong>参考门槛：</strong>${TF.escapeHTML(job.entryLabel)}；<strong>学历参考：</strong>${TF.escapeHTML(job.educationLabel)}。</p>
            <p class="small muted">从初级/助理岗位、培训课程、作品集或项目经验进入，具体路径因城市、企业和岗位而异。</p>
            <div class="flex mt-8">${skillsFor(job).map((x) => `<span class="pill">${TF.escapeHTML(x)}</span>`).join('')}</div>
            <p class="small muted mt-12"><strong>常见证书：</strong>${certsFor(job).map((x) => TF.escapeHTML(x)).join('、')}。</p>
          </div>

          <div class="detail-card mt-16">
            <h2>适合的人</h2>
            <p class="small muted">下面是这个职业在数据库里的特征标签，不是硬性要求。真正的匹配分要结合你的三套测试。</p>
            <div class="flex mt-8">
              ${topLabels(job.talent, TF.TALENT_KEYS, TF.TALENT_LABELS).map((x) => `<span class="pill pill-blue">天赋 · ${TF.escapeHTML(x)}</span>`).join('')}
              ${topLabels(job.riasec, TF.RIASEC_KEYS, TF.RIASEC_LABELS).map((x) => `<span class="pill pill-green">兴趣 · ${TF.escapeHTML(x)}</span>`).join('')}
              ${topLabels(job.style, TF.STYLE_KEYS, TF.STYLE_LABELS).map((x) => `<span class="pill pill-pink">风格 · ${TF.escapeHTML(x)}</span>`).join('')}
            </div>
            <p class="small muted mt-12">工作环境：${(job.env || []).map((x) => TF.escapeHTML(x)).join('、') || '以实际岗位为准'}。</p>
          </div>
        </div>

        <aside>
          ${renderMatch(job)}
          <div class="detail-card mt-16">
            <h2>行业需求与自动化风险</h2>
            <div class="dim-item" style="border:0;padding:0;background:transparent">
              <div class="dim-head"><b>需求指数</b><span>${job.demand} / 100</span></div>
              <div class="progress-line"><i style="width:${job.demand}%;background:var(--green)"></i></div>
            </div>
            <div class="dim-item mt-12" style="border:0;padding:0;background:transparent">
              <div class="dim-head"><b>自动化风险</b><span>${job.automation} / 100</span></div>
              <div class="progress-line"><i style="width:${job.automation}%;background:var(--orange)"></i></div>
            </div>
            <p class="small muted mt-12">这是方向性提示，不是精确预测。具体岗位受行业、企业、地区和技术变化影响。</p>
          </div>
          ${renderCity(job)}
        </aside>
      </div>

      <div class="detail-card mt-16">
        <div class="grid-2">
          <div><div class="pill pill-orange">7 天</div><h2 style="margin-top:8px">做一次低成本验证</h2><p>找 3 条真实招聘信息或 2 位从业者的公开描述，写下这个职业每天实际在做什么；再做一个 2 小时能完成的小任务。</p></div>
          <div><div class="pill pill-green">30 天</div><h2 style="margin-top:8px">做出一个能拿出手的东西</h2><p>完成一个小作品、入门证书或 3 次访谈，记录做完之后的能量感，再决定要不要继续加码。</p></div>
        </div>
      </div>

      <div class="detail-card mt-16">
        <h2>相关职业</h2>
        <div class="job-list">${related.map((x) => `<a class="job-row" href="${TF.jobHref(x)}"><div class="job-main"><b>${TF.escapeHTML(x.name)}</b><span>${TF.escapeHTML(x.majorName)} · ${TF.escapeHTML(x.minorName || '')}</span></div><div class="job-tags"><span class="pill ${x.status === 'new' ? 'pill-blue' : ''}">${TF.statusLabel(x.status)}</span><span class="pill">需求 ${x.demand}</span></div><div class="job-score"><b>→</b><span>详情</span></div></a>`).join('')}</div>
      </div>
    `;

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
  }

  function topLabels(arr, keys, labels, count = 2) {
    if (!Array.isArray(arr) || !arr.length) return [];
    return keys.map((k, i) => ({ key: k, value: Number(arr[i]) || 0 }))
      .sort((a, b) => b.value - a.value).slice(0, count).map((x) => labels[x.key] || x.key);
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
      box.innerHTML = '<div class="note">当前按全国看。具体岗位以当地招聘信息为准；这里不展示薪资。</div>';
      return;
    }
    const city = state.cities.find((x) => x.name === name);
    if (!city) {
      box.innerHTML = '<div class="note">这个城市暂未收录精细产业标签。可以先用全国数据看方向，再到本地招聘平台核对岗位。</div>';
      return;
    }
    box.innerHTML = `<div class="spread"><b>${TF.escapeHTML(city.province)} · ${TF.escapeHTML(city.name)}</b><span class="pill">${TF.escapeHTML(city.tier)}</span></div>
      <div class="flex mt-8">${city.industries.map((x) => `<span class="pill pill-blue">${TF.escapeHTML(x)}</span>`).join('')}</div>
      <p class="small muted mt-8">常见渠道：${city.channels.map((x) => TF.escapeHTML(x)).join('、')}。具体岗位和要求以当地招聘信息为准；不展示薪资。</p>`;
  }

  async function init() {
    const params = new URLSearchParams(location.search);
    const id = params.get('id');
    if (!id) { showError('缺少职业 ID'); return; }
    try {
      const jobs = await TF.loadJobs();
      state.jobs = jobs;
      state.job = jobs.find((x) => x.id === id || x.code === id || x.name === id);
      if (!state.job) { showError('没有找到这个职业'); return; }
      state.profile = TF.buildProfile();
      const details = await TF.loadDetails(state.job.major);
      state.detail = details.find((x) => x.id === state.job.id || x.code === state.job.code) || null;
      render();
    } catch (err) {
      showError(err.message || '加载失败');
    }
  }

  function showError(message) {
    $('#jobRoot').innerHTML = `<div class="card"><h1 style="font-family:'Songti SC','Noto Serif SC',serif">${TF.escapeHTML(message)}</h1><p class="muted">返回职业库重新选择，或者检查链接是否完整。</p><a class="btn btn-primary" href="jobs.html">返回职业库 →</a></div>`;
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();