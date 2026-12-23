(function () {
  'use strict';

  function isImage(value) {
    return /\.(png|jpe?g|webp|gif|svg)(\?.*)?$/i.test(value);
  }

  function renderSlot(id, value, label) {
    const slot = document.getElementById(id);
    if (!slot) return;
    if (!value) return;
    if (isImage(value)) {
      slot.innerHTML = `<img class="sponsor-qr" src="${value}" alt="${label}收款码" loading="lazy"><span class="small muted">扫码后请自行核对收款方</span>`;
      return;
    }
    if (/^https?:\/\//i.test(value)) {
      slot.innerHTML = `<a class="btn btn-primary" href="${value}" target="_blank" rel="noopener">打开${label}赞助页 ↗</a>`;
      return;
    }
    slot.innerHTML = `<span class="note">${value}</span>`;
  }

  function init() {
    const cfg = window.TF_SPONSOR || {};
    renderSlot('wechatSlot', cfg.wechatQR, '微信');
    renderSlot('alipaySlot', cfg.alipayQR, '支付宝');
    renderSlot('afdianSlot', cfg.afdian, '爱发电');
    if (cfg.note) {
      const note = document.createElement('div');
      note.className = 'note mt-16';
      note.textContent = cfg.note;
      const grid = document.getElementById('sponsorGrid');
      if (grid) grid.insertAdjacentElement('afterend', note);
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();