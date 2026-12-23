(function () {
  'use strict';

  function setPill(el, text, tone) {
    if (!el) return;
    el.textContent = text;
    el.className = 'pill' + (tone ? ' ' + tone : '');
  }

  function updateModule(cardKey, done, viewHref, retakeHref) {
    const status = document.getElementById(cardKey + 'Status');
    const btn = document.getElementById(cardKey + 'Btn');
    if (!status || !btn) return;
    if (!done) {
      setPill(status, '未开始', '');
      btn.href = cardKey === 'talent' ? 'talent.html?start=1' : cardKey === 'mbti' ? 'mbti.html' : 'career.html';
      btn.textContent = '开始测试 →';
      return;
    }
    setPill(status, '已完成', 'pill-green');
    btn.href = viewHref;
    btn.textContent = '看结果 →';
    if (!btn.parentElement.querySelector('.retake-link')) {
      const link = document.createElement('a');
      link.className = 'retake-link small muted';
      link.style.cssText = 'display:block;text-align:center;margin-top:8px;text-decoration:underline;text-underline-offset:3px';
      link.href = retakeHref;
      link.textContent = '重新测一次';
      btn.insertAdjacentElement('afterend', link);
    }
  }

  function render() {
    const p = TF.getProgress();
    updateModule('talent', p.done.talent, 'talent.html?result=1', 'talent.html?start=1&retake=1');
    updateModule('mbti', p.done.mbti, 'mbti.html?result=1', 'mbti.html?retake=1');
    updateModule('career', p.done.career, 'career.html', 'career.html?retake=1');

    const list = document.getElementById('unlockChecklist');
    if (list) {
      const items = [
        ['talent', '天赋', p.done.talent],
        ['mbti', 'MBTI', p.done.mbti],
        ['career', '职业兴趣', p.done.career]
      ];
      list.innerHTML = items.map(([, label, done]) =>
        `<span class="pill ${done ? 'done' : ''}">${done ? '✓ ' : ''}${label}</span>`
      ).join('');
    }

    const desc = document.getElementById('unlockDesc');
    const btn = document.getElementById('unlockBtn');
    if (p.allDone) {
      if (desc) desc.textContent = '三套都完成了。现在可以把兴趣、天赋、人格和现实条件放在一起，生成你的职业匹配报告。';
      if (btn) { btn.textContent = '生成职业报告 →'; btn.href = 'career.html'; }
    } else {
      if (desc) desc.textContent = `还差 ${p.missing.join('、')}。单测只能看单模块报告；补完后才会解锁职业推荐。`;
      if (btn) { btn.textContent = '查看还差什么 →'; btn.href = 'career.html'; }
    }
  }

  var SHARE_URL = 'https://nidexiaoxu07.github.io/talent-finder/';
  var SHARE_TEXT = '天赋探测器：天赋、MBTI、职业兴趣可以分开测，三套全测后看职业匹配。免费、无需注册，结果只存本机。';

  function copyFallback(text) {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.left = '-9999px';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch (e) {
      return false;
    }
  }

  function copyShareLink() {
    const done = () => TF.toast('链接已复制，发给朋友就能打开');
    const fail = () => TF.toast('复制失败，请手动复制：' + SHARE_URL);
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(SHARE_URL)
        .then(done)
        .catch(() => { copyFallback(SHARE_URL) ? done() : fail(); });
      return;
    }
    copyFallback(SHARE_URL) ? done() : fail();
  }

  function bindShare() {
    const btn = document.getElementById('shareToolBtn');
    if (!btn) return;
    btn.addEventListener('click', () => {
      if (navigator.share) {
        navigator.share({ title: '天赋探测器', text: SHARE_TEXT, url: SHARE_URL })
          .catch((err) => {
            if (err && err.name === 'AbortError') return;
            copyShareLink();
          });
        return;
      }
      copyShareLink();
    });
  }

  async function init() {
    bindShare();
    render();
    try {
      const meta = await TF.loadMeta();
      if (meta && meta.total) {
        const text = meta.total.toLocaleString('zh-CN') + '+';
        const jobCount = document.getElementById('jobCount');
        const libraryCount = document.getElementById('libraryCount2');
        if (jobCount) jobCount.textContent = text;
        if (libraryCount) libraryCount.textContent = text + ' 条';
      }
    } catch (e) { /* The fallback copy already says 1,800+. */ }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();