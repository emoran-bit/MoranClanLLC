/* The Castle: mission toolkit.
   Every mission builds on these helpers so the missions share one look, one clock and one result shape.
   The contract is documented in js/missions/API.md. */
(function (root) {
  'use strict';
  const C = root.CASTLE, U = C.util;
  const kit = C.kit = {};

  kit.el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  kit.money = n => '$' + Math.round(n).toLocaleString('en-US');
  kit.roundFund = n => Math.max(0, Math.round(n / 100) * 100);
  kit.fmt = s => { s = Math.max(0, Math.ceil(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  /* Inject a mission's own stylesheet once. Scope every rule under .m-<id>. */
  kit.css = (id, text) => { if (document.getElementById(id)) return; const s = document.createElement('style'); s.id = id; s.textContent = text; document.head.appendChild(s); };

  /* Standard mission frame: title, objective, time and fund meters, a stage to draw in, a team strip, a note line. */
  kit.hud = (ctx, def, opts) => {
    opts = opts || {};
    const wrap = kit.el('div', 'm-wrap m-' + def.id);
    wrap.innerHTML = '<header class="m-head"><div class="m-title"><h2></h2><p class="m-obj"></p></div>' +
      '<div class="m-meters"><div class="m-meter"><span class="m-meter-label">Time</span><span class="m-time" role="timer">0:00</span></div>' +
      '<div class="m-meter"><span class="m-meter-label"></span><span class="m-score">$0</span></div></div></header>' +
      '<div class="m-stage"></div><div class="m-team" hidden></div><p class="m-note" aria-live="polite"></p>';
    const q = s => wrap.querySelector(s);
    q('h2').textContent = opts.title || def.title;
    q('.m-obj').textContent = opts.objective || def.tagline || '';
    q('.m-meters .m-meter:last-child .m-meter-label').textContent = opts.scoreLabel || 'Fund';
    ctx.root.appendChild(wrap);
    return {
      wrap, stage: q('.m-stage'), teamEl: q('.m-team'),
      setTime(sec, total) { const t = q('.m-time'); t.textContent = kit.fmt(sec); t.classList.toggle('low', total ? sec / total < 0.2 : sec < 20); },
      setScore(text) { q('.m-score').textContent = text; },
      setObjective(text) { q('.m-obj').textContent = text; },
      note(text) { q('.m-note').textContent = text || ''; }
    };
  };

  /* Countdown that honours pause and the test time scale. cb: { onTick(left, dt), onEnd() }. */
  kit.timer = (ctx, seconds, cb) => {
    cb = cb || {};
    let left = seconds, last = performance.now(), stopped = false, raf = 0;
    const scale = ctx.timeScale || 1;
    function frame(now) {
      if (stopped) return;
      const dt = Math.min(0.25, (now - last) / 1000); last = now;
      if (!(ctx.paused && ctx.paused())) {
        left -= dt * scale;
        if (cb.onTick) cb.onTick(Math.max(0, left), dt * scale);
        if (left <= 0) { stopped = true; if (cb.onEnd) cb.onEnd(); return; }
      }
      raf = requestAnimationFrame(frame);
    }
    raf = requestAnimationFrame(frame);
    return { stop() { stopped = true; cancelAnimationFrame(raf); }, left: () => Math.max(0, left), elapsed: () => seconds - Math.max(0, left), add(s) { left += s; }, total: seconds };
  };
  /* A pause-aware delay in game seconds. Returns a cancel function. */
  kit.after = (ctx, seconds, fn) => { const t = kit.timer(ctx, seconds, { onEnd: fn }); return () => t.stop(); };

  /* Team strip: one chip per AI teammate with a live progress bar. */
  kit.team = (ctx, hud) => {
    const mates = ctx.team.filter(m => !m.isHuman);
    hud.teamEl.hidden = !mates.length;
    hud.teamEl.innerHTML = mates.map(m => '<div class="m-mate" data-id="' + U.esc(m.id) + '"><span class="m-mate-ini">' + U.esc(m.initials) + '</span><span class="m-mate-name">' + U.esc(m.name) + '</span><span class="m-mate-val"></span><span class="m-mate-bar"><i></i></span></div>').join('');
    const row = id => hud.teamEl.querySelector('[data-id="' + id + '"]');
    return {
      mates,
      set(id, frac, text) { const r = row(id); if (!r) return; r.querySelector('i').style.width = Math.round(U.clamp(frac, 0, 1) * 100) + '%'; if (text != null) r.querySelector('.m-mate-val').textContent = text; },
      flag(id, cls, on) { const r = row(id); if (r) r.classList.toggle(cls, on !== false); }
    };
  };

  /* Performance curve for an AI teammate, fixed by the season seed.
     Returns f(t01) -> progress 0..ceiling, where the ceiling follows their skill and the stalls follow their nerve. */
  kit.pace = (ctx, member, opts) => {
    const r = ctx.rng, floor = opts && opts.floor != null ? opts.floor : 0.2;
    const ceiling = U.clamp(floor + (1 - floor) * member.skill * (0.8 + 0.4 * r()), 0.05, 1);
    const delay = 0.03 + 0.12 * r() * (1.2 - member.nerve), stallAt = 0.3 + 0.5 * r(), stallLen = 0.05 + 0.15 * r() * (1 - member.nerve);
    const span = Math.max(0.2, 1 - delay - stallLen);
    const f = t => { let x = t - delay; if (t > stallAt) x -= Math.min(stallLen, t - stallAt); return ceiling * U.clamp(x / span, 0, 1); };
    f.ceiling = ceiling;
    return f;
  };

  /* Keyboard helper: handler(key, event). Returns an off() function; call it in destroy(). */
  kit.keys = handler => { const fn = e => { if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return; handler(e.key, e); }; document.addEventListener('keydown', fn); return () => document.removeEventListener('keydown', fn); };

  /* Closing plate shown inside the mission before the result is handed back. */
  kit.endPlate = (ctx, hud, title, sub, success) => new Promise(resolve => {
    const p = kit.el('div', 'm-plate' + (success ? '' : ' lost'));
    p.setAttribute('role', 'status');
    p.appendChild(kit.el('h3')).textContent = title;
    if (sub) p.appendChild(kit.el('p')).textContent = sub;
    hud.wrap.appendChild(p);
    if (ctx.audio) ctx.audio.sfx(success ? 'success' : 'fail');
    kit.after(ctx, 2.2, resolve);
  });

  /* Build the result object every mission hands to ctx.finish(). score is 0..1 of the maximum fund. */
  kit.result = (ctx, o) => {
    const score = U.clamp(o.score || 0, 0, 1);
    return { success: !!o.success, score, fund: kit.roundFund(score * ctx.maxFund), shield: o.shield || null, contributions: o.contributions || [], summary: o.summary || '', detail: o.detail || {} };
  };
})(typeof window !== 'undefined' ? window : globalThis);
