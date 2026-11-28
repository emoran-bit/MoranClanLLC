/* House of Traitors: the character studio (CASTLE.studio), for the phone.
   Three ways in: choose a premade contestant, create one, or use a photograph. The first two give a DRAWN stand-in and say so.
   The photograph route only runs when the host page says a portrait service is available; otherwise it says "Not available yet"
   and never pretends. Everything here is public information: nothing depends on, or hints at, a role.
   What the host page's onPhoto(step, payload) is expected to resolve with:
     'consent'  {}                      -> { ok }
     'upload'   { blob, width, height } -> { ok, id }                 (blob is a re-encoded JPEG, at most 1536 px, no metadata)
     'generate' { id, adjust }          -> { ok, preview, look? }     (preview: an image URL; look: an optional suggested look)
     'approve'  { id, look }            -> { ok, art }                (art: { views: { standing: url, bust: url, ... } })
     'discard'  { id }                  -> { ok }
   Any step may resolve { ok: false, why }. */
(function () {
  'use strict';
  const C = window.CASTLE = window.CASTLE || {};
  const MAX_BYTES = 8 * 1024 * 1024, MAX_SIDE = 1536;
  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const STAND_IN = 'Drawn stand-in. Photographic characters arrive when the house switches on its portrait service.';
  const TABS = { body: 'Body', face: 'Face', hair: 'Hair', details: 'Details', wardrobe: 'Wardrobe' };
  const GROUPS = {
    body: [['build', 'Body shape', 'stand'], ['height', 'Height', 'text']],
    face: [['skin', 'Skin', 'swatch'], ['face', 'Face shape', 'bust'], ['age', 'Age', 'text'], ['eyes', 'Eyes', 'swatch'], ['brows', 'Brows', 'text']],
    hair: [['hair', 'Style', 'bust'], ['hairColor', 'Colour', 'swatch']],
    details: [['facialHair', 'Facial hair', 'bust'], ['glasses', 'Glasses', 'bust']],
    wardrobe: [['outfit', 'Everyday', 'stand'], ['missionOutfit', 'For missions', 'mission']]
  };

  /* Read a chosen file, check it, and hand back a clean JPEG no larger than 1536 px on its long side. */
  function prepare(file) {
    return new Promise(resolve => {
      if (!file) return resolve({ ok: false, why: 'No photo was chosen.' });
      if (!/^image\//.test(file.type || '')) return resolve({ ok: false, why: 'That file is not a picture. Please choose a photograph.' });
      if (file.size > MAX_BYTES) return resolve({ ok: false, why: 'That photo is larger than 8 MB. Please choose a smaller one.' });
      const url = URL.createObjectURL(file), img = new Image();
      img.onload = () => {
        try {
          const k = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight)), w = Math.max(1, Math.round(img.naturalWidth * k)), h = Math.max(1, Math.round(img.naturalHeight * k));
          const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
          const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.drawImage(img, 0, 0, w, h);
          cv.toBlob(blob => { URL.revokeObjectURL(url); resolve(blob ? { ok: true, blob, width: w, height: h } : { ok: false, why: 'This phone could not prepare the photo. Please try another.' }); }, 'image/jpeg', 0.9);
        } catch (e) { URL.revokeObjectURL(url); resolve({ ok: false, why: 'This phone could not prepare the photo. Please try another.' }); }
      };
      img.onerror = () => { URL.revokeObjectURL(url); resolve({ ok: false, why: 'That picture could not be opened. Please try a JPEG or PNG photo.' }); };
      img.src = url;
    });
  }

  function open(root, o) {
    const F = C.figure; o = o || {};
    const photoOn = !!(o.photo && o.photo.available && typeof o.onPhoto === 'function');
    const S = {
      screen: 'routes', name: String(o.name || '').slice(0, 16), route: 'preset', look: F.normalize(F.PRESETS[0].look), presetId: null, tab: 'body', tabs: Object.keys(TABS),
      art: null, photoId: null, preview: null, agree: false, err: '', busy: '', adjust: { note: '', keepGlasses: true, hairAsPhoto: true, keepFacialHair: true }, back: []
    };
    let dead = false, ticket = 0;
    if (o.character && o.character.look) { S.route = ['preset', 'custom', 'photo'].indexOf(o.character.route) >= 0 ? o.character.route : 'custom'; S.look = F.normalize(o.character.look); S.art = o.character.art || null; S.photoId = (o.character.art && o.character.art.photoId) || null; S.screen = 'final'; }
    else if (!S.name) S.screen = 'name';
    const me = () => ({ id: 'studio', v: 0, route: S.route, look: S.look, art: S.route === 'photo' ? S.art : null });
    const fig = (view, opts, look) => F.html(look ? { id: 'studio', v: 0, look } : me(), view, opts || {});
    const call = (step, payload) => { try { return Promise.resolve(o.onPhoto(step, payload || {})).then(r => r || { ok: false, why: 'The portrait service did not answer.' }, e => ({ ok: false, why: (e && e.message) || 'The portrait service did not answer.' })); } catch (e) { return Promise.resolve({ ok: false, why: 'The portrait service did not answer.' }); } };
    const discard = () => { if (S.photoId && !S.art && photoOn) call('discard', { id: S.photoId }); };

    const shell = (body, foot, opts) => `<div class="studio" data-screen="${S.screen}"><header class="st-top">${S.back.length || (opts && opts.cancel) ? `<button class="st-back" data-act="back" aria-label="Back"><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg></button>` : '<span></span>'}<p class="eyebrow">The portrait studio</p><span></span></header><div class="st-body sheet in">${body}</div>${foot ? `<footer class="st-foot">${foot}</footer>` : ''}</div>`;
    const errLine = () => `<p class="st-err" role="alert">${esc(S.err)}</p>`;

    function option(key, kind, op) {
      const on = S.look[key] === op.id, base = `class="st-opt st-${kind} ${on ? 'on' : ''}" data-opt="${key}:${op.id}" aria-pressed="${on}"`;
      if (kind === 'swatch') return `<button ${base} aria-label="${esc(op.label)}" title="${esc(op.label)}"><i style="background:${F.SWATCH[key][op.id]}"></i></button>`;
      if (kind === 'text') return `<button ${base}>${esc(op.label)}</button>`;
      const L = Object.assign({}, S.look); L[key] = op.id;
      const pic = kind === 'bust' ? fig('bust', {}, L) : fig('standing', { outfit: kind === 'mission' ? 'mission' : 'everyday' }, L);
      return `<button ${base}>${pic}<small>${esc(op.label)}</small></button>`;
    }
    const groups = () => GROUPS[S.tab].map(g => `<h2>${esc(g[1])}</h2><div class="st-opts st-opts-${g[2]}" role="group" aria-label="${esc(g[1])}">${F.OPTIONS[g[0]].map(op => option(g[0], g[2], op)).join('')}</div>`).join('') +
      (S.tab === 'body' ? '<p class="dim">You choose the body. Nothing is guessed from a name or a photo. Any outfit can be worn by any body.</p>' : '');
    const stage = () => {
      if (S.route === 'photo' && S.preview) return `<span class="fig fig-standing fig-art st-preview"><img src="${esc(S.preview)}" alt="Preview from the portrait service"></span>` + fig('standing', { outfit: S.tab === 'wardrobe' ? 'mission' : 'everyday' });
      if (S.tab === 'wardrobe') return fig('standing', {}) + fig('standing', { outfit: 'mission' });
      if (S.tab === 'body') return fig('standing', {});
      return `<span class="st-close">${fig('bust', {})}</span>` + fig('standing', {});
    };

    const VIEW = {
      name: () => shell(`<h1>Who is taking a seat?</h1><div class="panel"><label class="fld">Your name<input name="name" maxlength="16" autocomplete="off" autocapitalize="words" value="${esc(S.name)}" placeholder="Name"></label>${errLine()}</div><p class="dim">This is the name the house will call you by.</p>`, '<button class="btn primary" data-act="name-ok">Continue</button>', { cancel: 1 }),
      routes: () => shell(`<h1>${S.name ? esc(S.name) + ', how' : 'How'} will you appear?</h1><p class="lead">Your character is seen by everyone: in the hall, at breakfast, at the Round Table, on missions and at the end.</p>
        <div class="st-routes">
          <button class="st-route" data-act="route-preset"><span class="st-route-pic">${F.PRESETS.slice(1, 4).map(p => F.html({ id: p.id, v: 1, look: p.look }, 'standing')).join('')}</span><span><b>Choose a contestant</b><small>Sixteen ready to take a seat</small></span></button>
          <button class="st-route" data-act="route-custom"><span class="st-route-pic">${F.html({ id: 'c', v: 1, look: F.PRESETS[10].look }, 'bust')}</span><span><b>Create a contestant</b><small>Body, face, hair and wardrobe</small></span></button>
          <button class="st-route ${photoOn ? '' : 'off'}" data-act="route-photo"><span class="st-route-pic st-cam"><svg viewBox="0 0 48 48"><path d="M8 16h7l3-5h12l3 5h7v22H8z"/><circle cx="24" cy="26" r="7"/></svg></span><span><b>Use my photo</b><small>${photoOn ? 'Upload a photo or take a selfie, then approve the likeness' : 'Not available yet'}</small></span></button>
        </div>`, '', { cancel: 1 }),
      'photo-blocked': () => shell(`<h1>Use my photo</h1><div class="panel"><p class="eyebrow">Not available yet</p><p>${esc((o.photo && o.photo.reason) || 'The house has no portrait service switched on yet.')}</p><p>No photo has been taken or sent. You can choose or create a contestant now, and change it later.</p></div>`,
        '<button class="btn primary" data-act="route-preset">Choose a contestant</button><button class="btn" data-act="route-custom">Create a contestant</button>'),
      gallery: () => shell(`<h1>Choose a contestant</h1><div class="st-gallery">${F.PRESETS.map(p => `<button class="st-card ${S.presetId === p.id ? 'on' : ''}" data-preset="${p.id}">${F.html({ id: p.id, v: 1, look: p.look }, 'standing', { title: p.label })}<small>${esc(p.label)}</small></button>`).join('')}</div><p class="dim st-note">${STAND_IN}</p>`, ''),
      preset: () => { const p = F.PRESETS.find(x => x.id === S.presetId) || F.PRESETS[0]; return shell(`<h1>${esc(p.label)}</h1><div class="fig-hall st-stage st-big">${fig('standing', { title: p.label })}<span class="st-close">${fig('bust', {})}</span></div><p class="dim">You can change the wardrobe on the next page.</p>`, '<button class="btn primary" data-act="preset-ok">Choose this contestant</button><button class="btn quiet" data-act="back">See the others</button>'); },
      editor: () => shell(`<h1>${S.route === 'custom' ? 'Create a contestant' : S.tabs.length > 1 ? 'Body and wardrobe' : 'Wardrobe'}</h1>
        <div class="st-sticky"><div class="fig-hall st-stage" id="stStage">${stage()}</div>${S.tabs.length > 1 ? `<div class="st-tabs" role="tablist">${S.tabs.map(t => `<button role="tab" aria-selected="${S.tab === t}" class="${S.tab === t ? 'on' : ''}" data-tab="${t}">${TABS[t]}</button>`).join('')}</div>` : ''}</div>
        <div id="stOpts">${groups()}</div>`, `${errLine()}<button class="btn primary" data-act="editor-ok">${S.route === 'photo' ? 'Make my character' : 'Continue'}</button>`),
      consent: () => shell(`<h1>Before you share a photo</h1><div class="panel"><ul class="rules">
          <li>Your photo is sent to an outside image service, which draws your character from it.</li>
          <li>The photo itself is kept privately. Other players only ever see the character you approve.</li>
          <li>You can delete the photo and the character at any time.</li>
          <li>For a child, an adult must agree and stay with them for this step.</li>
          <li>You will see the result first. Nothing is used until you approve it.</li></ul></div>
        <label class="st-tick"><input type="checkbox" name="agree" ${S.agree ? 'checked' : ''}><span>I agree and this is my photo, or I have this person's permission</span></label>${errLine()}`,
        `<button class="btn primary" data-act="consent-ok" ${S.agree ? '' : 'disabled'}>Continue</button><button class="btn quiet" data-act="back">Not now</button>`),
      capture: () => shell(`<h1>Your photo</h1><div class="panel"><p class="eyebrow">For a good likeness</p><ul class="rules"><li>Face the camera, head and shoulders in the frame.</li><li>Good, even light. No strong shadow across the face.</li><li>No sunglasses, hat or mask.</li><li>One person only.</li></ul></div>
        <div class="st-pick"><label class="btn primary">Take a selfie<input type="file" accept="image/*" capture="user" data-file="selfie" class="st-file"></label><label class="btn">Choose a photo<input type="file" accept="image/*" data-file="pick" class="st-file"></label></div>${errLine()}<p class="dim">JPEG or PNG, up to 8 MB. The photo is made smaller on this phone and its hidden details (place, time, camera) are removed before it is sent.</p>`, ''),
      generating: () => shell(`<div class="st-wait"><div class="st-spin" aria-hidden="true"></div><h1>${S.busy === 'approve' ? 'Finishing your character' : S.busy === 'upload' ? 'Sending your photo' : 'Drawing your character'}</h1><p class="lead">${S.busy === 'approve' ? 'The portrait service is making each view of the character you approved.' : S.busy === 'upload' ? 'Your photo is on its way to the portrait service.' : 'The portrait service is working from your photo. This can take a minute or two.'}</p><p class="dim">Nothing is shown to anyone else. You will check the result before it is used.</p></div>`, '<button class="btn" data-act="cancel-wait">Cancel</button>'),
      'photo-review': () => shell(`<h1>Is this you?</h1><div class="st-likeness"><img src="${esc(S.preview)}" alt="The character drawn from your photo"></div><p class="dim">This picture came from the portrait service. Approve it only if you are happy to be seen as this character.</p>${errLine()}`,
        '<button class="btn primary" data-act="photo-ok">Approve</button><div class="st-two"><button class="btn" data-act="adjust">Adjust</button><button class="btn" data-act="retry">Try again</button></div>'),
      adjust: () => shell(`<h1>What should change?</h1><div class="panel"><label class="st-note-fld">Tell the portrait service<textarea name="note" maxlength="200" rows="3" placeholder="For example: hair a little shorter">${esc(S.adjust.note)}</textarea></label></div>
        <div class="rows2">${[['keepGlasses', 'Keep my glasses'], ['hairAsPhoto', 'Hair as in the photo'], ['keepFacialHair', 'Keep facial hair as in the photo']].map(t => `<button class="row ${S.adjust[t[0]] ? 'on' : ''}" data-toggle="${t[0]}" aria-pressed="${!!S.adjust[t[0]]}">${t[1]}</button>`).join('')}</div>`,
        '<button class="btn primary" data-act="adjust-go">Draw it again</button>'),
      change: () => shell(`<h1>Change something</h1><div class="rows2">
          <button class="row st-plain" data-act="ch-wardrobe">Change the wardrobe</button>
          ${S.route === 'photo' ? '<button class="row st-plain" data-act="ch-body">Change the body and wardrobe</button>' : '<button class="row st-plain" data-act="ch-edit">Change the face, hair or body</button>'}
          <button class="row st-plain" data-act="ch-name">Change my name</button>
          <button class="row st-plain" data-act="ch-restart">Start again a different way</button></div>`, ''),
      final: () => {
        const photo = S.route === 'photo', views = (S.art && S.art.views) || {};
        const drawnToo = photo && ['standing', 'seated', 'bust'].some(v => !views[v]);
        return shell(`<h1>This is you${S.name ? ', ' + esc(S.name) : ''}</h1>
          <div class="fig-hall st-stage st-final">${fig('standing', { title: 'Standing, everyday outfit' })}${fig('standing', { outfit: 'mission', title: 'Standing, mission outfit' })}</div>
          <p class="st-caps"><span>Everyday</span><span>On a mission</span></p>
          <h2>At the table</h2><div class="st-table">${fig('seated', { title: 'Seated at the table' })}<i></i></div>
          <h2>Expressions</h2><div class="st-expr">${F.EXPRESSIONS.map(e => `<figure>${fig('bust', { expr: e })}<figcaption>${e}</figcaption></figure>`).join('')}</div>
          <p class="dim st-note">${photo ? (drawnToo ? 'Made from your photo by the portrait service. Views it has not made yet show the drawn stand-in.' : 'Made from your photo by the portrait service.') : STAND_IN}</p>${errLine()}`,
          '<button class="btn primary" data-act="approve">Approve and take my seat</button><button class="btn" data-act="change">Change something</button>', { cancel: 1 });
      }
    };

    function render(keepScroll) {
      if (dead) return;
      const sc = scroller(), y = keepScroll && sc ? sc.scrollTop : 0;
      root.innerHTML = VIEW[S.screen]();
      if (sc) sc.scrollTop = y;
      if (!keepScroll) { const h = root.querySelector('h1'); if (h) { h.tabIndex = -1; try { h.focus({ preventScroll: true }); } catch (e) {} } }
    }
    function scroller() { let e = root; while (e && e !== document.body) { const s = getComputedStyle(e).overflowY; if ((s === 'auto' || s === 'scroll') && e.scrollHeight > e.clientHeight) return e; e = e.parentElement; } return document.scrollingElement; }
    function go(screen, push) { if (push !== false) S.back.push(S.screen); S.screen = screen; S.err = ''; render(); }
    function back() {
      if (!S.back.length) { discard(); if (o.onCancel) o.onCancel(); return; }
      S.screen = S.back.pop(); S.err = '';
      if (S.screen === 'generating') return back();
      render();
    }
    function editor(tabs, tab) { S.tabs = tabs; S.tab = tab || tabs[0]; go('editor'); }
    function fail(why, screen) { S.err = why || 'Something went wrong. Please try again.'; S.busy = ''; if (screen) S.screen = screen; render(); }

    async function generate(adjust) {
      const t = ++ticket; S.busy = 'generate'; S.err = ''; S.screen = 'generating'; render();
      const r = await call('generate', { id: S.photoId, adjust: adjust || null });
      if (dead || t !== ticket) return;
      S.busy = '';
      if (!r.ok || !r.preview) { S.back = S.back.filter(x => x !== 'capture'); return fail(r.why || 'The portrait service could not draw from that photo.', 'capture'); }
      S.preview = r.preview; if (r.look) S.look = Object.assign(F.normalize(r.look), { outfit: S.look.outfit, missionOutfit: S.look.missionOutfit });
      S.screen = 'photo-review'; render();
    }
    async function upload(file) {
      const t = ++ticket; S.err = '';
      const pr = await prepare(file);
      if (dead || t !== ticket) return;
      if (!pr.ok) return fail(pr.why);
      S.back.push('capture'); S.busy = 'upload'; S.screen = 'generating'; render();
      if (S.photoId) { call('discard', { id: S.photoId }); S.photoId = null; }
      const r = await call('upload', { blob: pr.blob, width: pr.width, height: pr.height });
      if (dead || t !== ticket) { if (r.ok && r.id) call('discard', { id: r.id }); return; }
      if (!r.ok || !r.id) { S.back.pop(); return fail(r.why || 'The photo could not be sent.', 'capture'); }
      S.photoId = r.id; S.back.pop(); S.back.push('capture');
      generate(null);
    }
    async function finishPhoto() {
      const t = ++ticket; S.busy = 'approve'; S.back.push('editor'); S.screen = 'generating'; render();
      const r = await call('approve', { id: S.photoId, look: S.look });
      if (dead || t !== ticket) return;
      S.busy = ''; S.back.pop();
      if (!r.ok || !r.art) return fail(r.why || 'The portrait service could not finish the character.', 'editor');
      S.art = r.art; S.screen = 'final'; S.back.push('editor'); render();
    }

    function onClick(ev) {
      const t = ev.target.closest('[data-act],[data-opt],[data-tab],[data-preset],[data-toggle]'); if (!t || !root.contains(t) || t.disabled) return;
      const d = t.dataset;
      if (d.opt) { const i = d.opt.indexOf(':'), k = d.opt.slice(0, i), v = d.opt.slice(i + 1); const L = Object.assign({}, S.look); L[k] = v; S.look = F.normalize(L); if (S.route === 'preset' && k !== 'outfit' && k !== 'missionOutfit') S.route = 'custom'; root.querySelector('#stStage').innerHTML = stage(); root.querySelector('#stOpts').innerHTML = groups(); return; }
      if (d.tab) { S.tab = d.tab; render(true); return; }
      if (d.preset) { const p = F.PRESETS.find(x => x.id === d.preset); if (!p) return; S.presetId = p.id; S.route = 'preset'; S.look = F.normalize(p.look); return go('preset'); }
      if (d.toggle) { S.adjust[d.toggle] = !S.adjust[d.toggle]; t.classList.toggle('on', S.adjust[d.toggle]); t.setAttribute('aria-pressed', S.adjust[d.toggle]); return; }
      switch (d.act) {
        case 'back': return back();
        case 'name-ok': { const v = (root.querySelector('input[name=name]').value || '').trim().slice(0, 16); if (!v) return fail('Please write a name.'); S.name = v; if (S.back[S.back.length - 1] === 'change') { S.back.pop(); S.back.pop(); S.screen = 'final'; return render(); } return go('routes', false); }
        case 'route-preset': S.art = null; return go('gallery');
        case 'route-custom': S.route = 'custom'; S.art = null; return editor(Object.keys(TABS), 'body');
        case 'route-photo': return go(photoOn ? 'consent' : 'photo-blocked');
        case 'preset-ok': return editor(['wardrobe']);
        case 'editor-ok': return S.route === 'photo' ? finishPhoto() : go('final');
        case 'consent-ok': if (!S.agree) return; S.busy = 'consent'; return call('consent', {}).then(r => { if (dead) return; S.busy = ''; if (!r.ok) return fail(r.why || 'The portrait service is not answering.'); S.route = 'photo'; go('capture'); });
        case 'cancel-wait': ticket++; S.busy = ''; return back();
        case 'photo-ok': return editor(['body', 'wardrobe'], 'body');
        case 'adjust': return go('adjust');
        case 'adjust-go': { const ta = root.querySelector('textarea[name=note]'); S.adjust.note = (ta.value || '').slice(0, 200); S.back.pop(); return generate(Object.assign({}, S.adjust)); }
        case 'retry': S.preview = null; S.screen = 'capture'; S.back = S.back.filter(x => x !== 'capture'); return render();
        case 'change': return go('change');
        case 'ch-wardrobe': return editor(['wardrobe']);
        case 'ch-body': return editor(['body', 'wardrobe'], 'body');
        case 'ch-edit': return editor(Object.keys(TABS), 'face');
        case 'ch-name': return go('name');
        case 'ch-restart': discard(); S.photoId = null; S.art = null; S.preview = null; S.back = []; S.screen = 'routes'; return render();
        case 'approve': {
          if (typeof o.onApprove === 'function') o.onApprove({ name: S.name, route: S.route, look: F.normalize(S.look), art: S.route === 'photo' ? S.art : null, photoId: S.route === 'photo' ? S.photoId : null });
          return;
        }
      }
    }
    function onChange(ev) {
      const t = ev.target;
      if (t.name === 'agree') { S.agree = t.checked; const b = root.querySelector('[data-act=consent-ok]'); if (b) b.disabled = !S.agree; }
      else if (t.dataset && t.dataset.file) { const f = t.files && t.files[0]; t.value = ''; if (f) upload(f); }
    }
    function onKey(ev) { if (ev.key === 'Enter' && ev.target.name === 'name') { const b = root.querySelector('[data-act=name-ok]'); if (b) b.click(); } }
    root.addEventListener('click', onClick); root.addEventListener('change', onChange); root.addEventListener('keydown', onKey);
    render();
    return { destroy() { if (dead) return; dead = true; ticket++; root.removeEventListener('click', onClick); root.removeEventListener('change', onChange); root.removeEventListener('keydown', onKey); root.innerHTML = ''; } };
  }
  C.studio = { open, prepare, MAX_BYTES, MAX_SIDE };
})();
