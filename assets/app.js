(function () {
  'use strict';

  const KEYS = {
    talent: 'talent-finder-v2',
    mbti: 'tf_mbti_v1',
    career: 'tf_career_v1',
    sponsor: 'tf_sponsor_seen_v1'
  };

  const TALENT_KEYS = ['logic', 'hands', 'creative', 'express', 'empathy', 'execute'];
  const TALENT_LABELS = {
    logic: '逻辑拆解', hands: '动手实作', creative: '创意审美',
    express: '表达沟通', empathy: '共情理解', execute: '推进执行'
  };
  const RIASEC_KEYS = ['R', 'I', 'A', 'S', 'E', 'C'];
  const RIASEC_LABELS = { R: '现实型', I: '研究型', A: '艺术型', S: '社会型', E: '企业型', C: '常规型' };
  const STYLE_KEYS = ['analytical', 'creative', 'social', 'leadership', 'structured', 'hands', 'detail', 'outdoor', 'risk', 'care'];
  const STYLE_LABELS = {
    analytical: '分析研究', creative: '创意表达', social: '人际互动', leadership: '组织影响',
    structured: '结构规范', hands: '动手实操', detail: '细节耐心', outdoor: '户外现场',
    risk: '变化开拓', care: '照护共情'
  };
  const MBTI_NICKNAMES = {
    ISTJ: '秩序执行型', ISFJ: '稳妥照护型', INFJ: '洞察引导型', INTJ: '战略拆解型',
    ISTP: '现场解决型', ISFP: '感受表达型', INFP: '价值探索型', INTP: '原理探究型',
    ESTP: '行动开局型', ESFP: '现场感染型', ENFP: '创意连接型', ENTP: '可能性挑战型',
    ESTJ: '目标推进型', ESFJ: '关系协调型', ENFJ: '成长带领型', ENTJ: '全局指挥型'
  };

  const storage = {
    get(key, fallback = null) {
      try {
        const raw = localStorage.getItem(key);
        return raw ? JSON.parse(raw) : fallback;
      } catch (e) { return fallback; }
    },
    set(key, value) {
      try { localStorage.setItem(key, JSON.stringify(value)); return true; }
      catch (e) { return false; }
    },
    remove(key) { try { localStorage.removeItem(key); } catch (e) {} }
  };

  function $(selector, root = document) { return root.querySelector(selector); }
  function $$(selector, root = document) { return Array.from(root.querySelectorAll(selector)); }
  function clamp(value, min, max) { return Math.max(min, Math.min(max, value)); }
  function round(value) { return Math.round(value); }
  function escapeHTML(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function formatDate(timestamp) {
    if (!timestamp) return '';
    const d = new Date(timestamp);
    if (Number.isNaN(d.getTime())) return '';
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }
  function toast(message, duration = 2600) {
    let el = $('#tfToast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'tfToast';
      el.className = 'toast';
      document.body.appendChild(el);
    }
    el.textContent = message;
    el.classList.add('is-show');
    clearTimeout(el._timer);
    el._timer = setTimeout(() => el.classList.remove('is-show'), duration);
  }

  function getTalent() {
    const raw = storage.get(KEYS.talent);
    if (!raw || !raw.dimData) return null;
    const dims = {};
    let has = false;
    TALENT_KEYS.forEach((key) => {
      const item = raw.dimData[key];
      if (item && typeof item.index === 'number') {
        dims[key] = clamp(item.index, 0, 100);
        has = true;
      } else {
        dims[key] = 0;
      }
    });
    if (!has) return null;
    return {
      dims,
      order: Array.isArray(raw.order) ? raw.order : [],
      answers: raw.answers || [],
      savedAt: raw.savedAt || 0,
      calibrated: !!raw.calibrated
    };
  }

  function getMBTI() {
    const raw = storage.get(KEYS.mbti);
    if (!raw || !raw.code || !raw.pct) return null;
    return raw;
  }

  function getCareer() {
    const raw = storage.get(KEYS.career);
    if (!raw || !raw.riasec || !raw.conditions) return null;
    return raw;
  }

  function getProgress() {
    const talent = getTalent();
    const mbti = getMBTI();
    const career = getCareer();
    return {
      talent,
      mbti,
      career,
      done: { talent: !!talent, mbti: !!mbti, career: !!career },
      count: [!!talent, !!mbti, !!career].filter(Boolean).length,
      allDone: !!(talent && mbti && career),
      missing: [
        !talent ? '天赋测试' : '',
        !mbti ? 'MBTI 人格' : '',
        !career ? '职业兴趣' : ''
      ].filter(Boolean)
    };
  }

  function similarity(a, b) {
    if (!Array.isArray(a) || !Array.isArray(b) || !a.length || a.length !== b.length) return 0.5;
    let diff = 0;
    for (let i = 0; i < a.length; i++) diff += Math.abs((Number(a[i]) || 0) - (Number(b[i]) || 0));
    return clamp(1 - diff / a.length / 100, 0, 1);
  }

  function topKeys(obj, keys, count = 2) {
    return keys.slice().sort((a, b) => (obj[b] || 0) - (obj[a] || 0)).slice(0, count);
  }

  function arrToObj(keys, arr) {
    const out = {};
    keys.forEach((key, i) => { out[key] = Number(arr && arr[i]) || 0; });
    return out;
  }

  function deriveStyle(profile) {
    const style = {};
    STYLE_KEYS.forEach((key) => { style[key] = 50; });
    const t = profile.talent || {};
    const r = profile.riasec || {};
    const m = (profile.mbti && profile.mbti.pct) || {};
    const e = Number(m.E) || 50;
    const i = Number(m.I) || (100 - e);
    const s = Number(m.S) || 50;
    const n = Number(m.N) || (100 - s);
    const th = Number(m.T) || 50;
    const f = Number(m.F) || (100 - th);
    const j = Number(m.J) || 50;
    const p = Number(m.P) || (100 - j);

    style.social += (e - 50) * 0.30 + (r.S || 0) * 0.18 + (t.empathy || 0) * 0.12;
    style.analytical += (th - 50) * 0.25 + (r.I || 0) * 0.20 + (t.logic || 0) * 0.18;
    style.structured += (j - 50) * 0.28 + (r.C || 0) * 0.20 + (t.execute || 0) * 0.14;
    style.creative += (n - 50) * 0.22 + (r.A || 0) * 0.24 + (t.creative || 0) * 0.18;
    style.leadership += (e - 50) * 0.20 + (r.E || 0) * 0.24 + (t.express || 0) * 0.12;
    style.care += (f - 50) * 0.25 + (r.S || 0) * 0.18 + (t.empathy || 0) * 0.22;
    style.hands += (r.R || 0) * 0.28 + (t.hands || 0) * 0.24;
    style.detail += (j - 50) * 0.15 + (r.C || 0) * 0.20 + (t.execute || 0) * 0.12;
    style.outdoor += (r.R || 0) * 0.20 + (p - 50) * 0.06;
    style.risk += (n - 50) * 0.10 + (r.E || 0) * 0.14 + (p - 50) * 0.12;

    STYLE_KEYS.forEach((key) => { style[key] = clamp(style[key], 0, 100); });
    return style;
  }

  function envFit(userEnv, jobEnv) {
    const env = Array.isArray(jobEnv) ? jobEnv.join(' ') : '';
    if (!env) return 60;
    if (userEnv === 4) return 85;
    if (userEnv === 1) {
      if (/办公室|线上\/远程/.test(env)) return 100;
      if (/室内|实验室|学校|医院/.test(env)) return 82;
      if (/门店|服务现场/.test(env)) return 58;
      return 30;
    }
    if (userEnv === 2) {
      if (/户外|现场|车间/.test(env)) return 100;
      if (/门店|服务现场/.test(env)) return 72;
      if (/办公室|线上\/远程/.test(env)) return 32;
      return 65;
    }
    if (/办公室/.test(env) && /户外|现场|车间/.test(env)) return 100;
    if (/室内|办公室|线上\/远程/.test(env)) return 76;
    if (/户外|现场|车间|门店/.test(env)) return 74;
    return 60;
  }

  function abilityFit(profile, job) {
    const c = profile.conditions || {};
    const userEdu = Number(c.edu) || 2;
    const userExp = Number(c.exp) || 1;
    const jobEdu = Number(job.education) || 1;
    const jobEntry = Number(job.entry) || 1;
    const edu = userEdu >= jobEdu ? 100 : clamp(100 - (jobEdu - userEdu) * 24, 22, 96);
    const exp = userExp >= jobEntry ? 100 : clamp(100 - (jobEntry - userExp) * 18, 25, 96);
    return round(edu * 0.6 + exp * 0.4);
  }

  function environmentFit(profile, job) {
    const c = profile.conditions || {};
    const userEnv = Number(c.env) || 4;
    const social = Number(c.social) || 3;
    const physical = Number(c.physical) || 3;
    const change = Number(c.change) || 3;
    const env = envFit(userEnv, job.env);
    const socialFit = clamp(100 - Math.abs(social - (job.social || 3)) * 18, 20, 100);
    const physicalFit = clamp(100 - Math.abs(physical - (job.physical || 3)) * 18, 20, 100);
    const changeFit = clamp(100 - Math.abs(change - (job.change || 3)) * 18, 20, 100);
    return round(env * 0.4 + socialFit * 0.2 + physicalFit * 0.2 + changeFit * 0.2);
  }

  function clusterOf(job) {
    const tags = (job.tags || []).join(' ');
    const text = `${job.name} ${job.minorName || ''} ${tags}`;
    if (/人工智能|软件|数据|网络安全|云网|工业互联网|电子电路|通信|数字|区块链|物联网|智能|芯片|集成电路|程序员|开发/.test(text)) return '数字与技术';
    if (/医|药|护理|康复|口腔|卫生|养老|照护|健康|助产|营养/.test(text)) return '健康与照护';
    if (/教育|教师|培训|教练|研学|营地|幼教|学校|课程/.test(text)) return '教育与成长';
    if (/创意|文创|传媒|设计|内容|直播|主播|摄影|摄像|动画|游戏|插画|原画|剪辑|配音|艺术|广告|编辑|记者|主持/.test(text)) return '创意与内容';
    if (/销售|市场|运营|电商|跨境|商务|经纪|管理|金融|保险|采购|贸易|投流|增长|私域|社群|房产/.test(text)) return '商业与运营';
    if (job.major === 6 || /制造|工程|建筑|汽车|新能源|机械|电气|焊|车工|铣工|装配|维修|施工|材料|化工|冶金/.test(text)) return '制造与工程';
    if (job.major === 5) return '农林与养殖';
    if (job.major === 4 || /服务|生活|餐饮|美业|理发|宠物|旅游|民宿|家政|保洁|婚礼|活动|门店/.test(text)) return '生活与服务';
    if (job.major === 3 || job.major === 1 || job.major === 7) return '公共与治理';
    if (job.major === 2) return '专业技术';
    return '其他';
  }

  function reasonsFor(profile, job) {
    const userR = profile.riasec || {};
    const jobR = arrToObj(RIASEC_KEYS, job.riasec);
    const userT = profile.talent || {};
    const jobT = arrToObj(TALENT_KEYS, job.talent);
    const userStyle = profile.style || deriveStyle(profile);
    const jobStyle = arrToObj(STYLE_KEYS, job.style);
    const reasons = [];

    const uR = topKeys(userR, RIASEC_KEYS, 2);
    const jR = topKeys(jobR, RIASEC_KEYS, 2);
    const rMatch = uR.filter((k) => jR.includes(k));
    if (rMatch.length) reasons.push(`兴趣：${rMatch.map((k) => RIASEC_LABELS[k]).join('、')}`);

    const uT = topKeys(userT, TALENT_KEYS, 2);
    const jT = topKeys(jobT, TALENT_KEYS, 2);
    const tMatch = uT.filter((k) => jT.includes(k));
    if (tMatch.length) reasons.push(`天赋：${tMatch.map((k) => TALENT_LABELS[k]).join('、')}`);

    const uS = topKeys(userStyle, STYLE_KEYS, 2);
    const jS = topKeys(jobStyle, STYLE_KEYS, 2);
    const sMatch = uS.filter((k) => jS.includes(k));
    if (sMatch.length) reasons.push(`风格：${sMatch.map((k) => STYLE_LABELS[k]).join('、')}`);

    if (!reasons.length) reasons.push(`职业族群：${clusterOf(job)}`);
    return reasons.slice(0, 3);
  }

  function gapsFor(profile, job, ability, environment) {
    const gaps = [];
    if (ability < 58) gaps.push('学历/经验门槛需要补');
    if (environment < 55) gaps.push('工作环境可能需要适应');
    if ((job.automation || 0) >= 65) gaps.push('部分任务自动化风险较高');
    if (job.status === 'declining') gaps.push('行业需求处于下降期');
    if (!gaps.length) gaps.push('暂无明显硬门槛，先用小项目验证');
    return gaps.slice(0, 2);
  }

  function riskOf(job) {
    if (job.status === 'obsolete') return '高';
    if ((job.automation || 0) >= 70 || (job.demand || 0) < 40) return '高';
    if ((job.automation || 0) >= 55 || (job.demand || 0) < 55) return '中';
    return '低';
  }

  function computeMatch(profile, jobs, limit = 30) {
    profile.style = profile.style || deriveStyle(profile);
    const userEdu = Number((profile.conditions || {}).edu) || 2;
    const scored = [];
    jobs.forEach((job) => {
      if (!job || job.status === 'declining' || job.status === 'obsolete') return;
      if (job.name === '不便分类的其他从业人员') return;
      if ((job.demand || 0) < 32) return;
      if ((job.automation || 0) > 88) return;
      const jobR = arrToObj(RIASEC_KEYS, job.riasec);
      const jobT = arrToObj(TALENT_KEYS, job.talent);
      const jobS = arrToObj(STYLE_KEYS, job.style);
      const interest = similarity(RIASEC_KEYS.map((k) => profile.riasec[k] || 0), RIASEC_KEYS.map((k) => jobR[k] || 0));
      const talent = similarity(TALENT_KEYS.map((k) => profile.talent[k] || 0), TALENT_KEYS.map((k) => jobT[k] || 0));
      const style = similarity(STYLE_KEYS.map((k) => profile.style[k] || 0), STYLE_KEYS.map((k) => jobS[k] || 0));
      const ability = abilityFit(profile, job);
      const environment = environmentFit(profile, job);
      const score = round((interest * 0.35 + talent * 0.30 + style * 0.15 + (ability / 100) * 0.10 + (environment / 100) * 0.10) * 100);
      scored.push({
        job,
        score,
        interest: round(interest * 100),
        talent: round(talent * 100),
        style: round(style * 100),
        ability,
        environment,
        reasons: reasonsFor(profile, job),
        gaps: gapsFor(profile, job, ability, environment),
        risk: riskOf(job),
        cluster: clusterOf(job)
      });
    });
    scored.sort((a, b) => b.score - a.score || b.job.demand - a.job.demand || a.job.name.localeCompare(b.job.name, 'zh'));
    // A stated education/certificate investment that is two levels below the
    // occupation's reference level is a real gate, not just a small penalty.
    const eligible = scored.filter((item) => ((Number(item.job.education) || 2) - userEdu) < 2);
    const gateCaution = scored.filter((item) => ((Number(item.job.education) || 2) - userEdu) >= 2 && item.interest >= 55);
    const top = eligible.slice(0, limit);
    const clusters = {};
    // Build each cluster card from a slightly wider pool than the Top 30, so a
    // cluster is not represented by one job just because the rest sit at #31.
    eligible.slice(0, 90).forEach((item) => {
      if (!clusters[item.cluster]) clusters[item.cluster] = [];
      clusters[item.cluster].push(item);
    });
    const topClusters = Object.entries(clusters).map(([name, items]) => ({
      name,
      items: items.slice(0, 3),
      score: round(items.slice(0, 3).reduce((sum, item) => sum + item.score, 0) / Math.min(3, items.length))
    })).sort((a, b) => b.score - a.score).slice(0, 3);

    const cautionSeen = new Set();
    const caution = gateCaution.concat(eligible.filter((item) => item.interest >= 60 && (item.risk === '高' || item.ability < 50)))
      .filter((item) => {
        const key = item.job.id || item.job.name;
        if (cautionSeen.has(key)) return false;
        cautionSeen.add(key);
        return true;
      })
      .slice(0, 3);
    return { top, topClusters, caution, total: eligible.length, blocked: scored.length - eligible.length };
  }

  function confidenceOf(progress) {
    let points = 0;
    if (progress.talent) points += 1;
    if (progress.mbti) {
      points += 1;
      points += (progress.mbti.clarity || 0) >= 50 ? 0.5 : 0;
    }
    if (progress.career) {
      points += 1;
      const r = progress.career.riasec || {};
      const sorted = RIASEC_KEYS.map((k) => Number(r[k]) || 0).sort((a, b) => b - a);
      points += (sorted[0] - sorted[1]) >= 12 ? 0.5 : 0;
    }
    if (points >= 4) return { level: 'high', label: '清晰度较高', desc: '三套测试都已完成，主要方向之间有明显差异。' };
    if (points >= 3) return { level: 'medium', label: '清晰度中等', desc: '方向已经出现，但部分维度比较接近，建议结合真实体验验证。' };
    return { level: 'low', label: '清晰度待补', desc: '目前信号还比较少，建议补完测试或多做几次真实尝试。' };
  }

  function buildProfile() {
    const progress = getProgress();
    if (!progress.allDone) return null;
    return {
      talent: progress.talent.dims,
      mbti: { code: progress.mbti.code, pct: progress.mbti.pct, clarity: progress.mbti.clarity || 0 },
      riasec: progress.career.riasec,
      conditions: progress.career.conditions,
      style: deriveStyle({
        talent: progress.talent.dims,
        riasec: progress.career.riasec,
        mbti: { pct: progress.mbti.pct }
      })
    };
  }

  let jobsPromise = null;
  function loadJobs() {
    if (jobsPromise) return jobsPromise;
    jobsPromise = fetch('data/occupations.json', { cache: 'force-cache' })
      .then((res) => {
        if (!res.ok) throw new Error(`职业数据加载失败（${res.status}）`);
        return res.json();
      })
      .then((rows) => {
        (rows || []).forEach((job) => {
          if ((job.tags || []).includes('新职业') && job.status === 'active') job.status = 'new';
        });
        return rows;
      })
      .catch((err) => { jobsPromise = null; throw err; });
    return jobsPromise;
  }

  let metaPromise = null;
  function loadMeta() {
    if (metaPromise) return metaPromise;
    metaPromise = fetch('data/meta.json', { cache: 'force-cache' })
      .then((res) => res.ok ? res.json() : null)
      .catch(() => null);
    return metaPromise;
  }

  const detailsCache = {};
  function loadDetails(major) {
    const key = String(major);
    if (detailsCache[key]) return Promise.resolve(detailsCache[key]);
    return fetch(`data/details/${key}.json`, { cache: 'force-cache' })
      .then((res) => {
        if (!res.ok) throw new Error(`职业详情加载失败（${res.status}）`);
        return res.json();
      })
      .then((rows) => { detailsCache[key] = rows; return rows; });
  }

  function jobHref(job) {
    return `job.html?id=${encodeURIComponent(job.id || job.code || job.name)}`;
  }

  function statusLabel(status) {
    return { new: '新职业', active: '正常', declining: '需求下降', obsolete: '已取消' }[status] || '正常';
  }

  function statusClass(status) {
    return status === 'new' ? 'new' : status === 'declining' ? 'declining' : status === 'obsolete' ? 'obsolete' : '';
  }

  function searchJobs(jobs, query, filters = {}) {
    const tokens = String(query || '').toLowerCase().trim().split(/\s+/).filter(Boolean);
    return jobs.filter((job) => {
      if (filters.major && String(job.major) !== String(filters.major)) return false;
      if (filters.status && job.status !== filters.status) return false;
      if (filters.tag && !(job.tags || []).includes(filters.tag)) return false;
      if (filters.featured && !job.featured) return false;
      if (!tokens.length) return true;
      const haystack = [
        job.name, job.code, job.majorName, job.minorName,
        (job.aliases || []).join(' '), (job.tags || []).join(' ')
      ].join(' ').toLowerCase();
      return tokens.every((token) => haystack.includes(token));
    });
  }

  function sortJobs(jobs) {
    return jobs.slice().sort((a, b) => {
      if (!!b.featured !== !!a.featured) return b.featured ? 1 : -1;
      return (b.demand || 0) - (a.demand || 0) || a.name.localeCompare(b.name, 'zh');
    });
  }

  function mbtiTypeInfo(code) {
    const info = (window.TF_MBTI_DATA && window.TF_MBTI_DATA.types && window.TF_MBTI_DATA.types[code]) || null;
    if (info) return info;
    return MBTI_NICKNAMES[code] ? { code, nickname: MBTI_NICKNAMES[code] } : null;
  }

  window.TF = {
    KEYS, TALENT_KEYS, TALENT_LABELS, RIASEC_KEYS, RIASEC_LABELS, STYLE_KEYS, STYLE_LABELS,
    storage, $, $$, clamp, round, escapeHTML, formatDate, toast,
    getTalent, getMBTI, getCareer, getProgress, buildProfile,
    similarity, deriveStyle, computeMatch, confidenceOf,
    loadJobs, loadMeta, loadDetails, jobHref, statusLabel, statusClass,
    searchJobs, sortJobs, mbtiTypeInfo, clusterOf
  };
})();