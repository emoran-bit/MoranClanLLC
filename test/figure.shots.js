/* Pictures of the figure review sheet and of every studio screen, for the eye.
   Serve the repo root first:  python3 -m http.server 8131 --bind 127.0.0.1 --directory /home/user/moranclanllc
   then:  node test/figure.shots.js [sheet|studio]   (default: both) */
const { chromium } = require('/opt/node-tools/node_modules/playwright');
const path = require('path'), fs = require('fs');
const OUT = process.env.FIGURE_SHOTS || '/tmp/claude-0/-home-user-moranclanllc/728a2b9e-751f-5f07-8ad1-1108b393f6d2/scratchpad/figure-shots';
const BASE = 'http://127.0.0.1:8131/test/figure-sheet.html';
const JPEG = Buffer.from('/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=', 'base64');
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const what = process.argv[2] || 'both', b = await chromium.launch(), errs = [];
  const watch = (p, tag) => { p.on('pageerror', e => errs.push(tag + ': ' + e.message)); p.on('console', m => { if (m.type() === 'error' && !/fonts\.g|ERR_|Failed to load resource/.test(m.text())) errs.push(tag + ' console: ' + m.text()); }); };
  if (what !== 'studio') {
    const ctx = await b.newContext({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 }), p = await ctx.newPage(); watch(p, 'sheet');
    await p.goto(BASE + (process.argv[3] ? '?p=' + process.argv[3] : '')); await p.waitForTimeout(700);
    await p.addStyleTag({ content: '.fig *,.fig>svg{animation:none!important}' });
    await p.screenshot({ path: path.join(OUT, 'sheet-1600x900.png') });
    await p.screenshot({ path: path.join(OUT, 'sheet-full.png'), fullPage: true });
    const secs = await p.$$('section');
    for (let i = 0; i < secs.length; i++) await secs[i].screenshot({ path: path.join(OUT, 'sheet-section-' + (i + 1) + '.png') });
    await ctx.close();
  }
  if (what !== 'sheet') {
    const ctx = await b.newContext({ viewport: { width: 390, height: 780 }, deviceScaleFactor: 1, reducedMotion: 'reduce' });
    const open = async (query, tag) => { const p = await ctx.newPage(); watch(p, tag); await p.goto(BASE + '?studio=1' + query); await p.waitForSelector('.studio'); await p.waitForTimeout(350); return p; };
    const shot = async (p, name) => { await p.waitForTimeout(280); await p.screenshot({ path: path.join(OUT, 'studio-' + name + '.png') }); };
    const tap = (p, sel) => p.click(sel);
    /* name, routes, blocked photo */
    let p = await open('&photo=off&name=', 'off');
    await shot(p, '01-name'); await p.fill('.studio input[name=name]', 'Aoife'); await tap(p, '[data-act=name-ok]');
    await shot(p, '02-routes-photo-off'); await tap(p, '[data-act=route-photo]'); await shot(p, '03-photo-blocked'); await tap(p, '[data-act=route-preset]');
    /* choose a contestant */
    await shot(p, '04-gallery'); await p.evaluate(() => document.querySelector('.phone390').scrollTo(0, 99999)); await shot(p, '05-gallery-end');
    await tap(p, '[data-preset=p04]'); await shot(p, '06-preset-preview'); await tap(p, '[data-act=preset-ok]');
    await shot(p, '07-wardrobe'); await tap(p, '[data-opt="outfit:coat"]'); await tap(p, '[data-opt="missionOutfit:shell"]'); await p.evaluate(() => document.querySelector('.phone390').scrollTo(0, 99999)); await shot(p, '08-wardrobe-mission');
    await tap(p, '[data-act=editor-ok]'); await shot(p, '09-final'); await p.evaluate(() => document.querySelector('.phone390').scrollTo(0, 99999)); await shot(p, '10-final-end');
    await tap(p, '[data-act=approve]'); await p.waitForTimeout(200);
    const ok1 = await p.evaluate(() => window.__approved && window.__approved.route === 'preset' && window.__approved.look.outfit === 'coat' && window.__approved.art === null);
    if (!ok1) errs.push('preset route did not approve as expected');
    await p.close();
    /* create a contestant */
    p = await open('&photo=off', 'create'); await tap(p, '[data-act=route-custom]'); await shot(p, '11-create-body');
    for (const [tab, opt] of [['face', 'skin:s6'], ['hair', 'hair:wavy'], ['details', 'glasses:round'], ['wardrobe', 'outfit:dressGreen']]) { await tap(p, '[data-tab=' + tab + ']'); await tap(p, '[data-opt="' + opt + '"]'); await shot(p, '12-create-' + tab); }
    await tap(p, '[data-act=editor-ok]'); await shot(p, '13-create-final');
    await tap(p, '[data-act=change]'); await shot(p, '14-change'); await p.close();
    /* the photo route with the test double */
    p = await open('&photo=test', 'photo'); await shot(p, '15-routes-photo-on'); await tap(p, '[data-act=route-photo]'); await shot(p, '16-photo-consent');
    await p.evaluate(() => document.querySelector('.phone390').scrollTo(0, 99999)); await p.check('.studio input[name=agree]'); await shot(p, '17-photo-consent-ticked'); await tap(p, '[data-act=consent-ok]'); await shot(p, '18-photo-capture');
    await p.setInputFiles('.studio input[data-file=pick]', { name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('hello') }); await shot(p, '19-photo-wrong-type');
    await p.setInputFiles('.studio input[data-file=pick]', { name: 'me.jpg', mimeType: 'image/jpeg', buffer: JPEG });
    await p.waitForSelector('[data-screen=generating]', { timeout: 4000 }).catch(() => {}); await p.screenshot({ path: path.join(OUT, 'studio-20-photo-generating.png') });
    await p.waitForSelector('[data-screen=photo-review]'); await shot(p, '21-photo-review'); await tap(p, '[data-act=adjust]'); await shot(p, '22-photo-adjust');
    await p.fill('.studio textarea[name=note]', 'Hair a little shorter'); await tap(p, '[data-act=adjust-go]'); await p.waitForSelector('[data-screen=photo-review]'); await tap(p, '[data-act=photo-ok]');
    await shot(p, '23-photo-body-wardrobe'); await tap(p, '[data-act=editor-ok]'); await p.waitForSelector('[data-screen=final]'); await shot(p, '24-photo-final');
    await tap(p, '[data-act=approve]'); await p.waitForTimeout(200);
    const ok2 = await p.evaluate(() => ({ r: window.__approved && window.__approved.route, art: !!(window.__approved && window.__approved.art), id: window.__approved && window.__approved.photoId, log: window.__photoLog }));
    if (ok2.r !== 'photo' || !ok2.art || !ok2.id) errs.push('photo route did not approve as expected: ' + JSON.stringify(ok2));
    const up = (ok2.log || []).find(x => x.step === 'upload'); if (!up || up.type !== 'image/jpeg') errs.push('upload was not re-encoded to JPEG: ' + JSON.stringify(up));
    console.log('photo steps:', (ok2.log || []).map(x => x.step).join(' > '));
    await p.close();
    /* editing an approved character opens on the review */
    p = await open('&photo=off&edit=1', 'edit'); await shot(p, '25-edit-existing'); await p.close();
    await ctx.close();
  }
  await b.close();
  console.log(errs.length ? 'PROBLEMS\n' + errs.join('\n') : 'no page errors'); console.log('pictures in ' + OUT);
  process.exit(errs.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
