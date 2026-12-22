// ui.js — pixel UI kit: dialogue with portraits, choice menus, windows, toasts.
// Needs px.js, chars.js, icons.js and ui.css. Plain global `UI`.
const UI = (() => {
  'use strict';
  const h = (tag, cls, html) => { const n = document.createElement(tag); if (cls) n.className = cls; if (html != null) n.innerHTML = html; return n; };
  const sfx = (name) => { if (window.GameAudio) GameAudio.play(name); };
  let open = 0, idleSince = 0;                    // how many blocking layers are up; when the last one closed
  const busy = () => open > 0;
  const shut = () => { open = Math.max(0, open - 1); if (!open) idleSince = performance.now(); };

  // ---------- toast ----------
  let toastEl = null, toastT = null;
  function toast(msg, ms = 1800) {
    if (!toastEl) { toastEl = h('div', 'px-toast px-panel hidden'); document.body.appendChild(toastEl); }
    toastEl.innerHTML = msg; Icons.hydrate(toastEl);
    toastEl.classList.add('hidden'); void toastEl.offsetWidth; toastEl.classList.remove('hidden');
    clearTimeout(toastT); toastT = setTimeout(() => toastEl.classList.add('hidden'), ms);
  }

  // ---------- dialogue ----------
  // lines: [{ who, text, mood }] — who is a Chars.SPEC id or 'narrator'
  let dlg = null, dq = [], di = 0, dDone = null, typeT = null, typed = 0, full = '';
  function ensureDlg() {
    if (dlg) return;
    dlg = h('div', 'px-dlg hidden',
      '<div class="px-dlg-box px-panel"><div class="px-dlg-face"></div>' +
      '<div class="px-dlg-main"><div class="px-dlg-name"></div><div class="px-dlg-text"></div></div>' +
      '<div class="px-dlg-next"></div></div>');
    document.body.appendChild(dlg);
    dlg.querySelector('.px-dlg-next').appendChild(Icons.el('arrow', 0.75));
    dlg.addEventListener('click', advance);
  }
  function say(lines, onDone) {
    ensureDlg();
    dq = (lines || []).filter(Boolean); di = 0; dDone = onDone || null;
    if (!dq.length) { if (onDone) onDone(); return; }
    if (dlg.classList.contains('hidden')) open++;
    dlg.classList.remove('hidden');
    showLine();
  }
  function showLine() {
    const l = dq[di], box = dlg.querySelector('.px-dlg-box');
    const spec = window.Chars && Chars.SPEC[l.who];
    const narr = !spec;
    box.classList.toggle('narr', narr);
    if (!narr) {
      const face = dlg.querySelector('.px-dlg-face'); face.innerHTML = '';
      const src = Chars.portrait(l.who, l.mood || 'neutral');
      const cv = document.createElement('canvas'); cv.width = src.width; cv.height = src.height; cv.getContext('2d').drawImage(src, 0, 0);
      face.appendChild(cv);
      const nm = dlg.querySelector('.px-dlg-name');
      nm.textContent = l.name || spec.name; nm.style.background = PX.lite(spec.tint || '#ffd13d', 0.25);
    }
    full = l.text; typed = 0;
    const t = dlg.querySelector('.px-dlg-text');
    clearInterval(typeT);
    typeT = setInterval(() => {
      typed = Math.min(full.length, typed + 2);
      t.textContent = full.slice(0, typed);
      if (typed % 6 === 0) sfx('blip');
      if (typed >= full.length) clearInterval(typeT);
    }, 22);
    t.textContent = '';
  }
  function advance(e) {
    if (e) e.stopPropagation();
    if (!dq.length) return;
    if (typed < full.length) { typed = full.length; clearInterval(typeT); dlg.querySelector('.px-dlg-text').textContent = full; return; }
    di++;
    if (di >= dq.length) {
      dlg.classList.add('hidden'); shut();
      const cb = dDone; dDone = null; dq = [];
      if (cb) cb();
      return;
    }
    sfx('tick');
    showLine();
  }

  // ---------- choice menu (shown over the room, optionally with a spoken line) ----------
  // opts: [{ label, icon, cls, disabled, note }]  ->  onPick(index) ; -1 = cancelled
  let choiceEl = null, choicePick = null, choiceSel = 0;
  function choice(prompt, opts, onPick) {
    const show = () => {
      closeChoice(true);
      choiceEl = h('div', 'px-choice');
      opts.forEach((o, i) => {
        const b = h('button', 'px-btn ' + (o.cls || 'ghost'));
        if (o.icon) b.appendChild(Icons.el(o.icon, 0.84));
        b.appendChild(h('span', null, o.label + (o.note ? ' <span class="px-dim" style="font-weight:400;text-transform:none">' + o.note + '</span>' : '')));
        if (o.disabled) b.disabled = true;
        b.addEventListener('click', (e) => { e.stopPropagation(); pickChoice(i); });
        choiceEl.appendChild(b);
      });
      document.body.appendChild(choiceEl);
      choicePick = onPick; choiceSel = Math.max(0, opts.findIndex((o) => !o.disabled)); paintSel(); open++;
    };
    if (prompt) {
      // keep the line on screen while the options are up
      ensureDlg();
      dq = [prompt]; di = 0; dDone = null;
      if (dlg.classList.contains('hidden')) open++;
      dlg.classList.remove('hidden');
      showLine(); typed = full.length; clearInterval(typeT); dlg.querySelector('.px-dlg-text').textContent = full;
      dlg.querySelector('.px-dlg-next').classList.add('hidden');
    }
    show();
  }
  function paintSel() { if (choiceEl) [...choiceEl.children].forEach((b, i) => b.classList.toggle('sel', i === choiceSel)); }
  function closeChoice(keepDlg) {
    if (choiceEl) { choiceEl.remove(); choiceEl = null; shut(); }
    if (!keepDlg && dlg && !dlg.classList.contains('hidden') && dq.length && !dDone) {
      dlg.classList.add('hidden'); dq = []; shut();
      dlg.querySelector('.px-dlg-next').classList.remove('hidden');
    }
  }
  function pickChoice(i) {
    const cb = choicePick; choicePick = null;
    sfx(i < 0 ? 'tick' : 'select');
    closeChoice(false);
    if (cb) cb(i);
  }

  // ---------- window ----------
  // win({ title, icon, size:'narrow'|'wide', body: html|Node|fn(el), buttons:[{label,cls,icon,onClick,keep}], onClose, closable })
  const stack = [];
  function win(o) {
    const modal = h('div', 'px-modal' + (o.clear ? ' clear' : ''));
    const w = h('div', 'px-win px-panel' + (o.size ? ' ' + o.size : ''));
    const api = { el: w, body: null, close, refresh: null };
    function close(silent) {
      const k = stack.indexOf(api); if (k < 0) return;
      stack.splice(k, 1); modal.remove(); shut();
      if (!silent && o.onClose) o.onClose();
    }
    if (o.title) {
      const head = h('div', 'px-win-head');
      if (o.icon) head.appendChild(Icons.el(o.icon, 1));
      head.appendChild(h('div', 'px-title', o.title));
      if (o.headRight) head.appendChild(typeof o.headRight === 'string' ? h('div', null, o.headRight) : o.headRight);
      if (o.closable !== false) {
        const x = h('button', 'px-btn icon small red px-close'); x.appendChild(Icons.el('x', 0.75)); x.setAttribute('aria-label', 'Close');
        x.addEventListener('click', () => { sfx('tick'); close(); });
        head.appendChild(x);
      }
      w.appendChild(head);
    }
    const body = h('div', 'px-win-body'); api.body = body;
    const fill = () => {
      body.innerHTML = '';
      if (typeof o.body === 'function') o.body(body, api);
      else if (o.body instanceof Node) body.appendChild(o.body);
      else body.innerHTML = o.body || '';
      Icons.hydrate(body);
    };
    api.refresh = fill; fill();
    w.appendChild(body);
    if (o.buttons && o.buttons.length) {
      const foot = h('div', 'px-win-foot');
      for (const b of o.buttons) {
        const btn = h('button', 'px-btn ' + (b.cls || ''));
        if (b.icon) btn.appendChild(Icons.el(b.icon, 0.84));
        btn.appendChild(h('span', null, b.label));
        btn.addEventListener('click', () => { sfx('select'); if (!b.keep) close(true); if (b.onClick) b.onClick(api); });
        foot.appendChild(btn);
      }
      w.appendChild(foot);
    }
    modal.appendChild(w);
    if (o.closable !== false) modal.addEventListener('click', (e) => { if (e.target === modal) close(); });
    document.body.appendChild(modal);
    stack.push(api); open++;
    return api;
  }
  function confirm(title, text, yes, no, onYes, onNo) {
    return win({ title, size: 'narrow', closable: false, body: '<div style="text-align:center">' + text + '</div>',
      buttons: [{ label: yes || 'OK', onClick: onYes }, { label: no || 'Cancel', cls: 'ghost', onClick: onNo }] });
  }

  // ---------- keyboard ----------
  window.addEventListener('keydown', (e) => {
    if (choiceEl) {
      const n = choiceEl.children.length;
      if (e.key === 'ArrowDown' || e.key === 's') { do { choiceSel = (choiceSel + 1) % n; } while (choiceEl.children[choiceSel].disabled); paintSel(); sfx('tick'); }
      else if (e.key === 'ArrowUp' || e.key === 'w') { do { choiceSel = (choiceSel + n - 1) % n; } while (choiceEl.children[choiceSel].disabled); paintSel(); sfx('tick'); }
      else if (e.key === 'Enter' || e.key === ' ' || e.key === 'e') pickChoice(choiceSel);
      else if (e.key === 'Escape') pickChoice(-1);
      else return;
      e.preventDefault(); e.stopImmediatePropagation(); return;
    }
    if (dlg && !dlg.classList.contains('hidden') && dq.length) {
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'e') { advance(); e.preventDefault(); e.stopImmediatePropagation(); }
      return;
    }
    if (stack.length && e.key === 'Escape') { stack[stack.length - 1].close(); e.preventDefault(); e.stopImmediatePropagation(); }
  }, true);

  // ---------- screen fades between pages ----------
  let fadeEl = null;
  function fade() {
    if (!fadeEl) { fadeEl = h('div', 'px-fade'); document.body.appendChild(fadeEl); }
    return fadeEl;
  }
  function go(url) {
    const f = fade(); f.classList.add('on'); open++;
    setTimeout(() => { window.location.href = url; }, 300);
  }
  function fadeIn() { const f = fade(); f.classList.add('on', 'now'); void f.offsetWidth; f.classList.remove('now'); requestAnimationFrame(() => f.classList.remove('on')); }
  // coming back from the bfcache (iOS swipe-back) must not leave the screen black
  window.addEventListener('pageshow', (e) => { if (e.persisted && fadeEl) { fadeEl.classList.remove('on'); open = 0; } });

  const hideToast = () => { if (toastEl) toastEl.classList.add('hidden'); };
  return { h, toast, hideToast, say, choice, win, confirm, busy, go, fadeIn, get windows() { return stack.length; }, get idleSince() { return idleSince; } };
})();
if (typeof window !== 'undefined') window.UI = UI;
