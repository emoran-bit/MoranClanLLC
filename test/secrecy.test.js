/* The secrecy audit. Real pages, real phones in isolated browser contexts, at least one human Traitor and one human Faithful.
   It watches what somebody sitting beside a player could notice, and what somebody with developer tools could read:

   A  the phone looks the same for both roles at every confidential step: same components, same controls, same colours,
      same type, same brightness, same page title and address
   B  every phone enters and leaves each stage of the Midnight ritual at the same moment, however quickly its owner answered
   C  a phone buzzes only when every phone in that step buzzes
   D  during the Midnight Hour the television names nobody and shows nobody's progress
   E  the public message never carries a role, a letter, a shield or an unannounced murder
   F  a Faithful player's private message never carries council talk or a fellow's name
   G  one player cannot read another player's private message off the wire   (known to FAIL in the relay build: see the report)
   H  the privacy curtain covers the screen at a tap and when the page loses focus
   I  the sealed letter can be read by tapping, for players who cannot press and hold

   Needs the same set-up as test/party.test.js. Run: node test/secrecy.test.js   Pictures and a report land in test/secrecy-out/. */
const fs = require('fs');
const path = require('path');
const { webcrypto } = require('crypto');
const { party } = require('./party.test.js');
const OUT = path.join(__dirname, 'secrecy-out');

/* What one phone is showing, reduced to what a neighbour could tell apart: structure, controls and style, not words. */
const SNAP = () => {
  const app = document.querySelector('#app'), st = window.__phone.state(), p = st.me && st.me.prompt;
  if (!app || !p) return null;
  const STATE = new Set(['on', 'has', 'open', 'wait', 'few', 'mid', 'done', 'new']);
  const sig = el => el.tagName.toLowerCase() + [...el.classList].filter(c => !STATE.has(c)).sort().map(c => '.' + c).join('') + (el.id && el.id !== 'left' ? '#' + el.id : '');
  const kinds = new Set(), controls = {};
  app.querySelectorAll('*').forEach(el => { if (el.closest('svg') && el.tagName.toLowerCase() !== 'svg') return; const s = sig(el); kinds.add(s); if (/^(button|input|textarea)/.test(s)) controls[s] = (controls[s] || 0) + 1; });
  const styles = {};
  ['body', '.pframe', '.phase', '.sheet h1', '.lead', '.panel', '.panel p', '.choice', '.choice b', '.row', '.btn.primary', '.btn:not(.primary)', '.letter', '.letter p', '.msg.them', '.pdock button', '.stageline b', '.chip', '#draft'].forEach(sel => {
    const el = document.querySelector(sel); if (!el) { styles[sel] = null; return; }
    const c = getComputedStyle(el); styles[sel] = [c.color, c.backgroundColor, c.fontFamily.split(',')[0], c.fontSize, c.fontWeight, c.animationName, c.animationDuration].join(' | ');
  });
  return { key: p.key, kind: p.kind, stage: p.stage || 0, role: st.me.role, alive: st.me.alive, kinds: [...kinds].sort(), controls, styles, title: document.title, path: location.pathname,
    sealed: !!document.querySelector('.stamp'), opened: !!document.querySelector('.letter'), chars: app.innerText.length };
};
const diff = (a, b) => {
  const out = [];
  const ka = new Set(a.kinds), kb = new Set(b.kinds), content = /^((div|p)(\.[a-z]+)*\.msg|small$|p\.thread-empty)/;
  a.kinds.filter(k => !kb.has(k) && !content.test(k)).forEach(k => out.push('only the Traitor has ' + k));
  b.kinds.filter(k => !ka.has(k) && !content.test(k)).forEach(k => out.push('only the Faithful has ' + k));
  new Set(Object.keys(a.controls).concat(Object.keys(b.controls))).forEach(k => { if ((a.controls[k] || 0) !== (b.controls[k] || 0)) out.push('control ' + k + ': Traitor ' + (a.controls[k] || 0) + ', Faithful ' + (b.controls[k] || 0)); });
  Object.keys(a.styles).forEach(k => { if (a.styles[k] !== b.styles[k] && a.styles[k] && b.styles[k]) out.push('style of ' + k + ' differs: ' + a.styles[k] + '  vs  ' + b.styles[k]); });
  if (a.title !== b.title) out.push('page title differs'); if (a.path !== b.path) out.push('page address differs');
  return out;
};

async function attempt(n) {
  fs.mkdirSync(OUT, { recursive: true });
  const checks = [], captured = {}, wire = [], notes = [];
  const check = (id, name, pass, detail, known) => { const ex = checks.find(c => c.id === id); if (ex) { if (!pass) { ex.pass = false; ex.detail = ex.detail ? ex.detail.concat(detail || []).slice(0, 12) : [].concat(detail || []); } ex.n++; return; } checks.push({ id, name, pass: !!pass, detail: pass ? [] : [].concat(detail || []), known: !!known, n: 1 }); };
  let roleOf = {}, room = '', secret = '', lumaPage = null, seedInfo = null;
  const luma = async buf => lumaPage.evaluate(async b64 => { const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode(); const c = document.createElement('canvas'); c.width = 97; c.height = 195; const g = c.getContext('2d'); g.drawImage(img, 0, 0, 97, 195); const d = g.getImageData(0, 0, 97, 195).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]; return s / (d.length / 4) / 255; }, buf.toString('base64'));

  const r = await party({ phones: 4, fast: 8, size: 10, shots: false, quiet: true, until: /Day 2 . (Morning|Mission)/, limit: 420000,
    onRelay: p => wire.push(p.payload.toString()),
    onPhone: async p => p.addInitScript(() => {
      window.__buzz = []; try { Object.defineProperty(Navigator.prototype, 'vibrate', { configurable: true, value: function () { window.__buzz.push(Date.now()); return true; } }); } catch (e) {}
      window.__keys = {}; setInterval(() => { try { const st = window.__phone && window.__phone.state(), q = st && st.me && st.me.prompt; if (q && !window.__keys[q.key]) window.__keys[q.key] = { at: Date.now(), kind: q.kind, stage: q.stage || 0 }; } catch (e) {} }, 40);
    }),
    beforeBegin: async (host, ps, link) => {
      room = (link.match(/#r=([A-Z]+)/) || [])[1]; secret = (link.match(/&s=([0-9a-f]+)/) || [])[1];
      lumaPage = await host.context().newPage(); await lumaPage.setContent('<canvas></canvas>');
      /* Choose a season in which the people in the room are on both sides. */
      seedInfo = await host.evaluate(skip => {
        const E = CASTLE.engine, players = window.__host.players(), list = Object.keys(players).map(pid => players[pid]); let found = 0;
        for (let seed = 1; seed < 20000; seed++) {
          const S = E.newSeason({ players: list.map(p => ({ pid: p.pid, name: p.name, portrait: p.portrait || undefined })), size: 10, minutes: 60, difficulty: 1, seed });
          const roles = S.humans.map(h => E.knowledge(S, h).role);
          if (roles.includes('T') && roles.includes('F') && found++ === skip) { window.__host.setSeed(seed); return { seed, roles: roles.join('') }; }
        }
        return null;
      }, n);
    },
    gate: async (host, ps) => {
      const states = await Promise.all(ps.map(p => p.evaluate(SNAP).catch(() => null)));
      states.forEach((s, i) => { if (s) roleOf[i] = s.role; });
      const live = states.map((s, i) => ({ s, i })).filter(x => x.s && x.s.key && x.s.alive !== false);
      const T = live.find(x => x.s.role === 'T'), F = T && live.find(x => x.s.role === 'F' && x.s.key === T.s.key);
      const hostInfo = await host.evaluate(() => {
        const S = window.__S, E = CASTLE.engine; if (!S) return null;
        const names = S.cast.map(c => c.short).concat(Object.values(window.__host.players()).map(p => p.name));
        return { night: !!window.__host.night(), tv: [document.querySelector('#tvMain').innerText, document.querySelector('#tvWait').innerText, document.querySelector('#tvCaption').innerText].join(' | '), names: [...new Set(names)],
          sent: window.__host.sent(), hidden: S.out.filter(o => o.hidden).map(o => o.id), traitors: E.traitorsAlive(S), council: S.log.filter(e => e.type === 'council').map(e => e.n), control: Object.assign({}, S.control), day: S.day };
      });
      if (hostInfo) {
        if (hostInfo.night) {
          const named = hostInfo.names.filter(nm => new RegExp('(^|[^A-Za-z])' + nm.replace(/[^A-Za-z]/g, '') + '([^A-Za-z]|$)').test(hostInfo.tv));
          check('D', 'During the Midnight Hour the television names nobody and shows no progress', named.length === 0, named.map(x => 'the television shows the name ' + x));
        }
        const pub = hostInfo.sent.pub ? JSON.parse(hostInfo.sent.pub) : null;
        if (pub) {
          const bad = [], allowed = ['t', 'room', 'started', 'phase', 'day', 'fund', 'stakes', 'players', 'cast', 'alive', 'out', 'waiting', 'over'];
          Object.keys(pub).forEach(k => { if (!allowed.includes(k)) bad.push('unexpected field ' + k); });
          (pub.cast || []).forEach(c => Object.keys(c).forEach(k => { if (!['id', 'name', 'short', 'job', 'portrait', 'playedBy'].includes(k)) bad.push('cast carries ' + k); }));
          if (/"(role|fellows|threads|notes|shield)"/.test(JSON.stringify(Object.assign({}, pub, { out: [] })))) bad.push('a confidential field name appears in the public message');
          hostInfo.hidden.forEach(id => { if (!pub.alive.includes(id)) bad.push('an unannounced murder is missing from the public list of the living'); if (pub.out.some(o => o.id === id)) bad.push('an unannounced murder is in the public list of the departed'); });
          if (hostInfo.night && pub.waiting.length) bad.push('the public message says who has not finished at night');
          check('E', 'The public message carries no role, letter, shield, night progress or unannounced murder', bad.length === 0, bad);
        }
        const bad = [];
        Object.keys(hostInfo.sent).filter(k => k.startsWith('me:')).forEach(k => {
          const m = JSON.parse(hostInfo.sent[k]), pid = k.slice(3);
          if (m.to !== pid) bad.push('a private message is addressed to the wrong phone');
          if (m.seat && !hostInfo.traitors.includes(m.seat)) {
            if ((m.fellows || []).length) bad.push('a Faithful was sent the names of Traitors');
            Object.keys(m.threads || {}).forEach(t => (m.threads[t] || []).forEach(x => { if (hostInfo.council.includes(x.n)) bad.push('council talk was sent to a Faithful'); }));
          }
          if (!m.seat && m.threads) bad.push('someone without a seat was sent letters');
        });
        check('F', 'A private message holds only what its own seat may know', bad.length === 0, bad);
      }
      if (!T || !F || T.s.sealed !== F.s.sealed || T.s.opened !== F.s.opened) return;
      const label = T.s.kind + (T.s.stage || '') + (T.s.kind === 'night' && T.s.sealed ? '-sealed' : '') + (T.s.kind === 'night' && T.s.stage === 2 && T.s.opened ? '-open' : '');
      if (captured[label]) return;
      captured[label] = true;
      const compare = async (name, a, b) => {
        const d = diff(a, b);
        await ps[T.i].waitForTimeout(650);   /* let the half-second fade finish on both phones before measuring brightness */
        const [sa, sb] = await Promise.all([ps[T.i].screenshot(), ps[F.i].screenshot()]);
        fs.writeFileSync(path.join(OUT, name + '-traitor.png'), sa); fs.writeFileSync(path.join(OUT, name + '-faithful.png'), sb);
        const [la, lb] = [await luma(sa), await luma(sb)];
        if (Math.abs(la - lb) > 0.03) d.push('screen brightness differs: Traitor ' + la.toFixed(3) + ', Faithful ' + lb.toFixed(3));
        notes.push(name + ': brightness Traitor ' + la.toFixed(3) + ', Faithful ' + lb.toFixed(3) + '; text on screen ' + a.chars + ' and ' + b.chars + ' characters');
        check('A', 'The phone looks the same for a Traitor and a Faithful at every confidential step', d.length === 0, d.map(x => name + ': ' + x));
      };
      await compare(label, T.s, F.s);
      if (label === 'role') {
        /* the sealed letter open on both phones: same paper, same ink; only the words differ */
        await Promise.all([T, F].map(x => ps[x.i].evaluate(() => { const h = document.querySelector('#hold'); if (h) h.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); })));
        await ps[T.i].waitForTimeout(350);
        const [a, b] = await Promise.all([ps[T.i].evaluate(SNAP), ps[F.i].evaluate(SNAP)]);
        if (a && b) { await compare('role-open', a, b); captured['role-open'] = true; }
        await Promise.all([T, F].map(x => ps[x.i].evaluate(() => document.dispatchEvent(new PointerEvent('pointerup', { bubbles: true })))));
        const hidden = await Promise.all([T, F].map(x => ps[x.i].evaluate(() => !document.querySelector('#reveal.open'))));
        check('A2', 'Letting go of the bar hides the sealed letter at once', hidden.every(Boolean), ['the letter stayed on screen after release']);
        /* H: the privacy curtain, at a tap and by itself when the page loses focus */
        const cur = await ps[F.i].evaluate(() => {
          const c = document.querySelector('#curtain'), r = {}; r.hiddenAtFirst = c.hidden;
          window.dispatchEvent(new Event('blur')); r.fallsOnBlur = !c.hidden;
          const box = c.getBoundingClientRect(); r.coversScreen = getComputedStyle(c).position === 'fixed' && box.width >= innerWidth && box.height >= innerHeight;
          r.hidesRole = !/Faithful|Traitor/.test(c.innerText.replace(/House of Traitors/i, ''));
          document.querySelector('#curtainOff').click(); r.liftsOnReturn = c.hidden;
          document.querySelector('#curtainOn').click(); r.fallsAtTap = !c.hidden; document.querySelector('#curtainOff').click();
          return r;
        });
        check('H', 'The privacy curtain covers the whole screen at a tap and when the page loses focus', Object.values(cur).every(Boolean), [JSON.stringify(cur)]);
        /* I: the alternative for players who cannot press and hold */
        const tap = await ps[F.i].evaluate(() => {
          const r = {}; document.querySelector('#comfort').click(); document.querySelector('#hold').click(); r.opensAtTap = !!document.querySelector('#reveal.open');
          document.querySelector('#hold').click(); r.closesAtTap = !document.querySelector('#reveal.open'); document.querySelector('#comfort').click(); r.backToHold = /Hold/.test(document.querySelector('#hold').textContent);
          return r;
        });
        check('I', 'The sealed letter can be read by tapping instead of holding', Object.values(tap).every(Boolean), [JSON.stringify(tap)]);
      }
    },
    afterEnd: async (host, ps) => {
      const per = await Promise.all(ps.map(p => p.evaluate(() => ({ keys: window.__keys, buzz: window.__buzz })).catch(() => ({ keys: {}, buzz: [] }))));
      const keys = {}; per.forEach((x, i) => Object.keys(x.keys).forEach(k => { (keys[k] = keys[k] || {})[i] = x.keys[k]; }));
      const bad = [], badBuzz = []; let worst = 0, count = 0;
      Object.keys(keys).filter(k => /^night/.test(k)).forEach(k => {
        const ids = Object.keys(keys[k]), at = ids.map(i => keys[k][i].at); if (ids.length < 2) return;
        const spread = Math.max(...at) - Math.min(...at); worst = Math.max(worst, spread); count++;
        if (spread > 1500) bad.push(k + ' reached the phones ' + spread + ' ms apart');
        const buzzed = ids.filter(i => per[i].buzz.some(t => t >= keys[k][i].at - 100 && t <= keys[k][i].at + 900));
        if (buzzed.length !== 0 && buzzed.length !== ids.length) badBuzz.push(k + ': ' + buzzed.length + ' of ' + ids.length + ' phones buzzed');
      });
      notes.push('ritual steps observed on two or more phones: ' + count + '; widest gap between phones ' + worst + ' ms');
      check('B', 'Every phone enters each stage of the Midnight ritual at the same moment', count > 0 && bad.length === 0, count ? bad : ['no ritual step was observed on two phones']);
      check('C', 'A phone buzzes only when every phone in that step buzzes', badBuzz.length === 0, badBuzz);
      /* G: with nothing but the join link every player holds, how much of other players' private messages can be read off the wire? */
      const te = new TextEncoder(), td = new TextDecoder();
      const key = await webcrypto.subtle.importKey('raw', await webcrypto.subtle.digest('SHA-256', te.encode('castle-key:' + secret + ':' + room)), 'AES-GCM', false, ['decrypt']);
      let read = 0, withRole = 0;
      for (const text of wire) {
        try { const all = Buffer.from(text, 'base64'), env = JSON.parse(td.decode(await webcrypto.subtle.decrypt({ name: 'AES-GCM', iv: all.subarray(0, 12) }, key, all.subarray(12)))); if (env.m && env.m.t === 'me') { read++; if (env.m.role) withRole++; } } catch (e) {}
      }
      check('G', 'One player cannot read another player’s private message off the wire', read === 0, ['with only the join link, ' + read + ' private messages could be decrypted, ' + withRole + ' of them carrying a role: every phone holds the same room key'], true);
    }
  });
  const need = ['role', 'role-open', 'night1', 'night2', 'night2-open', 'night3', 'night4', 'nightend'], missing = need.filter(k => !captured[k]);
  return { r, checks, notes, captured: Object.keys(captured), missing, seedInfo, roles: Object.values(roleOf).join('') };
}

(async () => {
  let res = null;
  for (let n = 0; n < 3; n++) { res = await attempt(n); if (!res.missing.filter(k => k !== 'night4-sealed').length) break; console.log('attempt ' + (n + 1) + ' did not reach every step (' + res.missing.join(', ') + '); trying another season'); }
  const lines = ['# Secrecy audit', '', 'Run on ' + new Date().toISOString() + '. Season seed ' + (res.seedInfo && res.seedInfo.seed) + ', players’ roles ' + res.roles + ', four phones in isolated browser contexts, shared screen at eight times speed.', '',
    'Steps compared side by side (Traitor and Faithful): ' + res.captured.join(', ') + '.' + (res.missing.length ? ' Not reached: ' + res.missing.join(', ') + '.' : ''), '', '| Check | Result | Times checked |', '| --- | --- | --- |'];
  res.checks.sort((a, b) => a.id < b.id ? -1 : 1).forEach(c => lines.push('| ' + c.id + '. ' + c.name + ' | ' + (c.pass ? 'PASS' : c.known ? 'FAIL (known limitation of the relay build)' : 'FAIL') + ' | ' + c.n + ' |'));
  lines.push('', '## Details'); res.checks.filter(c => !c.pass).forEach(c => { lines.push('', '**' + c.id + '. ' + c.name + '**'); c.detail.slice(0, 12).forEach(d => lines.push('- ' + d)); });
  lines.push('', '## Measurements'); res.notes.forEach(x => lines.push('- ' + x));
  lines.push('', 'Page errors during the run: ' + res.r.errs.length + (res.r.errs.length ? ' (' + res.r.errs.slice(0, 4).join('; ') + ')' : '') + '.');
  fs.writeFileSync(path.join(OUT, 'report.md'), lines.join('\n') + '\n');
  console.log(lines.join('\n'));
  const unexpected = res.checks.filter(c => !c.pass && !c.known);
  process.exit(unexpected.length || res.r.errs.length || res.missing.filter(k => k !== 'night4-sealed').length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
