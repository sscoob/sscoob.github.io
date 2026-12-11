/* Edit mode. Only turns on when the page is opened through scripts/edit-server.mjs
   ("Edit site.bat"). On the public site the ping fails and nothing happens. */
(async () => {
  const isEditPort = location.port === '5317' || new URLSearchParams(location.search).has('edit');
  if (!/^(127\.0\.0\.1|localhost)$/.test(location.hostname) || !isEditPort) return; // public site, file:, or other local servers: never ping
  try { const r = await fetch('/__edit/ping'); if (!r.ok) return; } catch { return; }
  // stop text animations first, so every element holds its real text while you edit
  if (window.pixelFX) window.pixelFX.settle();
  // a phone menu left open would save its "Close" label
  if (document.querySelector('.menu-btn[aria-expanded="true"]')) document.querySelector('.menu-btn').click();
  document.documentElement.classList.add('is-editing');

  const SEL = '.logo span, .nav a, .menu-btn__label, h1 .line, .hero__alias, .hero__lead, .hero__facts li, .btn, ' +
    'h2, h3, .sec-sub, .screen__bar span, .ship p, .probe p, .tags li, .status, .go:not([aria-hidden="true"]), .node__k, .node__t, ' +
    '.more-builds__name, .more-builds__desc, .loadout li, .about__copy p, .log__bar, .log dt, .log dd, .foot p, .foot__top';
  const els = [...document.querySelectorAll(SEL)];
  els.forEach(el => { el.contentEditable = 'true'; el.spellcheck = true; el.classList.add('ed'); });
  // links must not navigate while editing
  document.addEventListener('click', e => { if (e.target.closest('a') && !e.target.closest('.edbar')) e.preventDefault(); }, true);

  const css = document.createElement('style');
  css.textContent = `
    .ed { outline: 1px dashed rgb(127 227 255 / .35); outline-offset: 2px; cursor: text !important; }
    .ed:hover { outline-color: #7fe3ff; } .ed:focus { outline: 2px solid #9d6bff; background: rgb(157 107 255 / .12); }
    .edbar { position: fixed; z-index: 999; left: 50%; bottom: 16px; translate: -50% 0; display: flex; gap: 10px; align-items: center; flex-wrap: wrap;
      max-width: calc(100% - 32px); padding: 10px 12px; background: #0b0c22; color: #eef0ff; font: 400 .8rem "Silkscreen", monospace;
      box-shadow: 0 -4px 0 #9d6bff, 0 4px 0 #9d6bff, -4px 0 0 #9d6bff, 4px 0 0 #9d6bff; }
    .edbar button { font: 700 .8rem "Silkscreen", monospace; padding: 10px 14px; border: 0; cursor: pointer; background: #9d6bff; color: #04040c; }
    .edbar button.alt { background: #12143a; color: #eef0ff; }
    .edbar input { font: 400 .85rem "Pixelify Sans", sans-serif; width: 220px; padding: 8px; background: #04040c; color: #eef0ff; border: 2px solid #2a2e66; }
    .edbar .msg { color: #6dffb0; min-width: 7ch; }`;
  document.head.appendChild(css);

  const meta = document.querySelector('meta[name="description"]');
  const bar = document.createElement('div');
  bar.className = 'edbar';
  bar.innerHTML = `<span>Edit mode: click any text</span>
    <input id="ed-title" aria-label="Tab title" title="Tab title">
    <input id="ed-desc" aria-label="Search description" title="Search / share description">
    <button type="button" id="ed-save">Save</button><button type="button" class="alt" id="ed-undo">Undo unsaved</button><span class="msg" role="status"></span>`;
  document.body.appendChild(bar);
  const $ = s => bar.querySelector(s), msg = $('.msg');
  $('#ed-title').value = document.title; $('#ed-desc').value = meta ? meta.content : '';
  $('#ed-undo').onclick = () => location.reload();

  // plain text paste only, Enter = no new lines
  els.forEach(el => {
    el.addEventListener('paste', e => { e.preventDefault(); document.execCommand('insertText', false, e.clipboardData.getData('text/plain')); });
    el.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); el.blur(); } });
  });

  async function save() {
    msg.style.color = '';
    msg.textContent = 'Saving...';
    try {
      const src = await (await fetch('/index.html', { cache: 'no-store' })).text();
      const doc = new DOMParser().parseFromString(src, 'text/html');
      const target = [...doc.querySelectorAll(SEL)];
      if (target.length !== els.length) throw new Error('page structure changed, reload first');
      els.forEach((el, i) => { target[i].innerHTML = el.innerHTML; });
      doc.querySelectorAll('[style=""]').forEach(e => e.removeAttribute('style'));
      doc.title = $('#ed-title').value;
      const m = doc.querySelector('meta[name="description"]'); if (m) m.content = $('#ed-desc').value;
      const html = '<!doctype html>\n' + doc.documentElement.outerHTML.replace(/\s+(<\/body>)/, '\n$1') + '\n';
      const r = await fetch('/__edit/save', { method: 'POST', headers: { 'content-type': 'text/html' }, body: html });
      if (!r.ok) throw new Error(await r.text());
      msg.textContent = 'Saved';
    } catch (err) { msg.textContent = 'Not saved: ' + err.message; msg.style.color = '#ffc95e'; }
  }
  $('#ed-save').onclick = save;
  addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key === 's') { e.preventDefault(); save(); } });
})();
