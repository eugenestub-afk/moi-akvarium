// node check.js [папка для снимков] [имена через запятую] — независимые проверки идут параллельно, по числу ядер
const { chromium } = require('playwright'), assert = require('assert'), http = require('http'), fs = require('fs'), path = require('path');
const out = process.argv[2];
const DAY = '2027-03-17', shift = day => Date.parse(day + 'T12:00') - Date.now(); // в проверках обычный день, иначе в праздники под рукой оказались бы подарки
const fake = ({ seed, local, old, off }) => { // имитация claude.ai (seed) или отдельного сайта; old = старый Safari
  const D = Date; window.Date = class extends D { constructor(...a) { a.length ? super(...a) : super(D.now() + off) } static now() { return D.now() + off } };
  if (!sessionStorage.init) { sessionStorage.init = 1; for (const k in local || {}) localStorage[k] = JSON.stringify(local[k]); if (seed) localStorage.fakeDb = JSON.stringify(seed) }
  if (old) { for (const k of ['showModal', 'close', 'show']) delete HTMLDialogElement.prototype[k]; delete CanvasRenderingContext2D.prototype.roundRect; delete Array.prototype.findLast; delete Object.hasOwn; navigator.canShare = undefined }
  if (!seed) return;
  const all = () => JSON.parse(localStorage.fakeDb), put = o => localStorage.fakeDb = JSON.stringify(o), snap = v => ({ exists: !!v, data: () => v });
  const db = {
    doc: k => { if (k.split('/').length % 2) throw Error('bad doc path ' + k); return { get: async () => snap(all()[k]), set: async v => { const o = all(); o[k] = v; put(o) }, delete: async () => { const o = all(); delete o[k]; put(o) } } },
    collection: c => { if (c.split('/').length % 2 === 0) throw Error('bad collection ' + c); return { get: async () => ({ metadata: { fromCache: false }, docs: Object.entries(all()).filter(([k]) => k.slice(0, k.lastIndexOf('/')) === c).map(([, v]) => snap(v)) }) } }
  };
  window.claude = { use: async n => ({ db, user: { id: async () => 'me' }, downloads: { save: async f => { window.saved = [f.filename, f.data.size] } } })[n] ?? null };
};
const DONE = { tut: 99, day: DAY };
const HATS = ['dragon', 'phoenix', 'icecrown', 'galaxy', 'samurai', 'pharaoh', 'bolt', 'kraken', 'laurel', 'laser'], POWER = ['cannon', 'cook', 'clock', 'grow', 'seer', 'bow7', 'tele', 'aurora', 'wish', 'drake'];
const wall = p => p.evaluate(() => new Promise((ok, no) => { const q = indexedDB.open('my-aquarium-album'); q.onerror = no; q.onsuccess = () => { const r = q.result.transaction('p').objectStore('p').getAll(); r.onsuccess = () => { q.result.close(); ok(r.result.filter(x => x.a === 'wall').map(x => x.id)) } } }));
const store = (p, id = '1') => p.evaluate(id => JSON.parse(localStorage['my-aquarium-' + id] || '{"fish":[]}'), id);
const until = (p, f, a) => p.waitForFunction(f, a ?? null, { timeout: 30000 });
const enter = p => p.locator('#accs .pic').first().click(); // из главного меню в первый аквариум
const pen = async (p, ...lines) => {
  const r = await p.locator('#pad').boundingBox(), P = q => [r.x + q[0] / 640 * r.width, r.y + q[1] / 440 * r.height];
  for (const l of lines) { await p.mouse.move(...P(l[0])); await p.mouse.down(); for (const q of l) await p.mouse.move(...P(q), { steps: 3 }); await p.mouse.up() }
};
const ring = (x, y, a, b) => Array.from({ length: 31 }, (_, i) => [x + a * Math.cos(i / 30 * 6.2832), y + b * Math.sin(i / 30 * 6.2832)]);

const T = {
  async tutorial(p, shot) { // обучение от начала до конца на отдельном сайте
    await p.waitForTimeout(500); await shot('1-start'); await p.fill('#cName', 'Ника'); await p.click('#cNext');
    assert.equal(await p.textContent('#who'), 'Ника'); await shot('64-name');
    for (let i = 0; i < 12 && !(await p.textContent('#cText')).includes('погладь'); i++) { await p.mouse.click(60 + i * 53 % 270, 150 + i * 71 % 260); await p.waitForTimeout(150) } await until(p, () => cText.textContent.includes('погладь')); // там, куда нажали, может быть рыбка
    await until(p, () => { const c = document.getElementById('tank'); for (let y = 80; y < 450; y += 22) for (let x = 20; x < 370; x += 22) { c.dispatchEvent(new PointerEvent('pointerdown', { clientX: x, clientY: y, pointerId: 9 })); c.dispatchEvent(new PointerEvent('pointerup', { pointerId: 9 })) } return cText.textContent.includes('жемчужины') });
    await shot('2-lesson'); await p.click('#cNext'); await p.click('#bDraw'); await p.click('[data-kind=jelly]'); await shot('3-jelly-ghost');
    await pen(p, ring(320, 150, 130, 90), [[240, 230], [230, 400]], [[320, 240], [330, 410]], [[400, 230], [410, 400]]);
    await p.click('[data-tool=fill]'); await p.click('[data-c="#ff86c2"]'); await pen(p, [[320, 150]]);
    await p.click('#wipe'); await p.click('#undo'); await p.click('#done');
    await p.click('#bShop'); await p.click('#dShop [data-close]'); await shot('4-last-lesson'); await p.click('#cNext'); await p.click('#cNext');
    const s = await store(p); assert.equal(s.tut, 99); assert(s.coins >= 40, 'монеты ' + s.coins); assert.equal(s.fish.filter(f => f.kind === 'jelly').length, 1);
    await p.reload(); await enter(p); await p.waitForTimeout(700); assert(await p.isHidden('#coach')); assert((await store(p)).coins < s.coins + 20, 'подарок не выдаётся дважды');
  },
  async kinds(p, shot) { // краб, растение, домик, перетаскивание, обои
    const draw = async (k, name, ...l) => { await p.click('#bDraw'); await p.click(`[data-kind=${k}]`); if (k !== 'fish') await shot('5-ghost-' + k); await pen(p, ...l); await p.fill('#name', name); await p.click('#done') };
    await p.click('#bDraw'); await p.click('[data-tool=fill]'); await pen(p, [[320, 220]]); assert.match(await p.textContent('#toast'), /контур/); await p.click('[data-tool=pen]'); await p.click('#dDraw [data-close]');
    await draw('crab', 'Щип', ring(320, 250, 140, 80), [[200, 200], [130, 120]], [[440, 200], [510, 120]], [[220, 310], [180, 380]], [[420, 310], [460, 380]]);
    await p.evaluate(() => document.querySelector('[data-c="#5bc84c"]').click()); await draw('plant', 'Листик', [[320, 430], [300, 250], [330, 30]], [[315, 300], [420, 200]], [[312, 220], [200, 120]]);
    await draw('thing', 'Дом', [[200, 420], [200, 200], [320, 60], [440, 200], [440, 420], [200, 420]]);
    let s = await store(p); assert.deepEqual(s.fish.map(f => [f.kind, f.name]), [['crab', 'Щип'], ['plant', 'Листик'], ['thing', 'Дом']]); assert.equal(s.coins, 30);
    await p.waitForTimeout(700); await shot('6-kinds');
    const g = await p.locator('#tank').boundingBox(), xs = async () => (await store(p)).fish.filter(f => f.kind !== 'crab').map(f => f.x), was = await xs();
    for (let n = 0; n < 12 && String(await xs()) === String(was); n++) { // краб может загородить дом, тогда пробуем ещё раз
      const x = g.x + g.width * (.04 + was[1] * .92) + [0, -26, 26][n % 3], y = g.y + g.height * .82; await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x + (was[1] > .45 ? -90 : 90), y, { steps: 8 }); await p.mouse.up(); await p.waitForTimeout(400);
    }
    assert.notDeepEqual(await xs(), was, 'украшение сдвинуто');
    let ate = []; for (let i = 0; i < 36 && ate.length < 4; i++) { await p.click('#bFeed'); await p.waitForTimeout(2500); ate = (await store(p)).fish.filter(f => f.fed > 0).map(f => f.name) } assert(ate.length >= 4 && ate.includes('Щип'), 'поели только ' + ate); // едят и рыбки, и краб: до него корм падает долго
    await p.click('#bWall'); await p.waitForTimeout(300); await shot('7-wall');
    const [d] = await Promise.all([p.waitForEvent('download'), p.click('#save')]); assert.equal(d.suggestedFilename(), 'moi-akvarium.png');
    const b = fs.readFileSync(await d.path()); assert.deepEqual([b.readUInt32BE(16), b.readUInt32BE(20)], [780, 1688]);
  },
  async wear(p, shot) { // свой наряд: нарисовать, надеть, перезагрузить, удалить
    await p.click('#bDraw'); await p.click('[data-kind=wear]'); await shot('15-ghost-wear');
    await pen(p, [[360, 180], [370, 60], [470, 60], [490, 180], [360, 180]]); await p.click('[data-tool=fill]'); await p.click('[data-c="#a55be0"]'); await pen(p, [[420, 120]]);
    await p.fill('#name', 'Моя шляпа'); await p.click('#done'); assert.equal((await store(p)).coins, 10); assert.equal(await p.locator('#list li').count(), 3); // наряд не плавает сам
    for (const n of [0, 1]) { await p.locator('#list .wear').nth(n).click(); await p.locator('#wears li', { hasText: 'Моя шляпа' }).locator('.pic').click() }
    await shot('16-worn'); let s = await store(p); const id = s.fish.find(f => f.kind === 'wear').id; assert.equal(s.fish.filter(f => f.hat === id).length, 2);
    await p.reload(); await enter(p); await p.waitForTimeout(900); await shot('17-worn-tank'); s = await store(p); assert.equal(s.fish.filter(f => f.hat === id).length, 2);
    await p.click('#bList'); await p.locator('#list .wear').first().click(); const del = p.locator('#wears li', { hasText: 'Моя шляпа' }).locator('button').last(); await del.click(); await del.click();
    assert(!(await store(p)).fish.some(f => f.kind === 'wear')); await p.click('#dWear [data-close]'); await p.waitForTimeout(300);
    await p.click('#bShop'); await p.click('[data-tab=hats]'); await p.locator('#goods li', { hasText: 'Свой наряд' }).locator('button').click(); assert.equal(await p.getAttribute('[data-kind=wear]', 'aria-pressed'), 'true');
  },
  async game(p, shot) { // мини-игра: ракушки, якоря, рекорд, звук
    await p.waitForTimeout(900); await p.click('#bSound'); assert.equal(await p.getAttribute('#bSound', 'aria-pressed'), 'false'); await p.click('#bSound');
    await p.click('#bPlay'); await shot('20-game-start'); await p.click('#gWho'); await p.click('#gGo');
    for (let i = 0; i < 90 && await p.isHidden('#gPanel'); i++) { await p.mouse.move(i % 2 ? 60 : 330, 600, { steps: 6 }); await p.waitForTimeout(60); if (i === 30) await shot('21-game') }
    await p.waitForFunction(() => !document.getElementById('gPanel').hidden, null, { timeout: 45000 }); await shot('22-game-end');
    const n = +await p.textContent('#gScore'), s = await store(p); assert(n > 0); assert.equal(s.sh, n); assert.equal(s.coins, 0, 'жемчужины мини-игра не даёт'); assert.equal(s.best, n);
    await p.click('#gGo'); assert.equal(await p.textContent('#gScore'), '0'); await p.click('#dGame [data-close]'); await p.waitForTimeout(300); assert.equal((await store(p)).sh, n); assert.equal(await p.textContent('#shells'), String(n));
  },
  async cases(p, shot) { // сундуки: без повторов, вещь не теряется, ракушки не превращаются в жемчужины
    await p.waitForTimeout(900); await shot('26-main'); await p.click('#bCase'); await shot('27-cases'); const open = n => p.locator('#trunks button').nth(n).click();
    for (let i = 0; i < 6; i++) { await open(0); if (i === 0) { assert.equal(await p.locator('#loots button').count(), 10, 'без спойлера'); await shot('28-shake') } if (i % 2) await p.click('#lOk'); await until(p, () => dLoot.className === 'won'); assert((await p.locator('#dLoot').boundingBox()).height < 600); if (i < 2) { await p.waitForTimeout(500); await shot('29-won' + i) } await p.click('#lOk') }
    let s = await store(p); assert.equal(s.sh, 50); assert.equal(new Set(s.own).size, 16); assert.equal(s.own.length, 16); assert(await p.locator('#trunks button').first().isDisabled());
    await open(1); assert.equal((await store(p)).own.length, 17, 'вещь записана до конца анимации'); await p.reload(); await enter(p); await p.click('#bCase'); s = await store(p); assert.equal(s.sh, 0); assert.equal(s.own.length, 17);
    await open(1); assert.match(await p.textContent('#toast'), /Не хватает ракушек: 50/); assert.equal((await store(p)).own.length, 17); await p.waitForTimeout(300); await p.evaluate(() => loots.scrollIntoView()); await shot('30-collection');
    await p.locator('#loots button', { hasText: 'Поставить' }).click(); s = await store(p); assert.equal(s.fish.filter(f => f.kind === 'shop').length, 1); await p.waitForTimeout(700); await shot('31-placed');
    await p.click('#bList'); const b = p.locator('#list li').last().locator('button').last(); await b.click(); await b.click(); s = await store(p); assert.equal(s.coins, 0); assert.equal(s.fish.length, 0); await p.click('#dList [data-close]');
    await p.click('#bCase'); await p.locator('#loots button', { hasText: 'Поставить' }).click(); assert.equal((await store(p)).fish.length, 1, 'вещь можно вернуть из коллекции');
    await p.click('#bCase'); await p.locator('#loots button', { hasText: 'Надеть' }).last().click(); await p.locator('#list .wear').first().click(); assert.equal(await p.locator('#wears li').count(), 17); await p.locator('#wears li', { hasText: 'Корона Нептуна' }).locator('.pic').click(); await shot('32-crown');
  },
  async dev(p, shot) { // панель создателя: выдача, бан, подарочный код
    await p.waitForTimeout(900); assert(await p.isHidden('#bDev'), 'у обычного игрока панели нет');
    await p.click('#bMe'); await p.locator('#accs .nm').first().fill('CataseqYT'); await p.locator('#accs .nm').first().press('Enter'); await p.click('#newAcc'); await p.fill('#cName', 'Друг'); await p.click('#cNext');
    const id = await p.evaluate(() => JSON.parse(localStorage['my-aquarium-accounts']).cur), li = p.locator('#devs li', { hasText: 'Друг' }), tap = t => li.locator('button', { hasText: t }).click();
    await p.click('#bMe'); await enter(p); await p.click('#bDev'); assert.equal(await p.locator('#devs .ban').count(), 1, 'создателя забанить нельзя');
    await p.fill('#devN', '70'); await tap('Дать жемчужины'); await tap('Дать ракушки'); let s = await store(p, id); assert.equal(s.coins, 90); assert.equal(s.sh, 70); assert(!(await store(p)).coins, 'только выбранному игроку'); await p.fill('#devL', '4'); await tap('Дать уровни'); await tap('Замутить'); assert.match(await li.textContent(), /Уровень 5\. Мут/); s = await store(p, id); assert.equal(s.cnt.xp, 320, '20 своих и 300 в подарок'); assert.equal(s.cnt.xg, 300);
    await tap('Забанить'); await p.click('#codeM'); const code = await p.textContent('#devCode'); assert.match(code, /^M70-/); await shot('34-dev'); await p.click('#dDev [data-close]'); await p.click('#bMe');
    await p.locator('#accs .go').nth(1).click(); assert(await p.isVisible('#dAcc'), 'в забаненный не войти'); assert.match(await p.textContent('#toast'), /забанен/); await shot('35-ban'); await p.reload(); await p.locator('#accs .go').nth(1).click(); assert(await p.isVisible('#dAcc'));
    await enter(p); await p.click('#bDev'); await tap('Разбанить'); await p.click('#dDev [data-close]'); await p.click('#bMe'); await p.locator('#accs .go').nth(1).click(); assert(await p.isHidden('#dAcc'));
    await p.click('#bShop'); const send = async v => { await p.fill('#code', v); await p.click('#gift button') }; await send(code.replace('M70', 'M90')); assert.match(await p.textContent('#toast'), /нет/);
    await send(code.toLowerCase().replace('m', 'м')); s = await store(p, id); assert.equal(s.sh, 140); await send(code); assert.match(await p.textContent('#toast'), /уже/); assert.equal((await store(p, id)).sh, 140);
  },
  async versions(p, shot) { // каждая старая версия открывается с копией рыбок и не трогает новые сохранения
    await p.waitForTimeout(600); assert(await p.locator('#vers button').isDisabled()); await p.evaluate(() => vers.scrollIntoView()); await shot('36-versions');
    const was = await p.evaluate(() => JSON.stringify(Object.entries(localStorage).filter(([k]) => /^my-aquarium-(1|accounts)$/.test(k)).sort()));
    for (let v = 1; v <= 9; v++) {
      await p.selectOption('#ver', String(v)); await p.click('#vers .go'); await p.waitForURL('**/old/' + v + '.html'); await p.waitForTimeout(900); if (v > 3) { await shot('37-old-menu' + v); await enter(p) } await p.waitForTimeout(500); await shot('37-old' + v);
      await p.click('#bList'); assert((await p.locator('#list .nm').evaluateAll(l => l.map(i => i.value))).includes('Моя'), 'рыбка есть в версии ' + v); assert.equal(await p.locator('#list li').count(), 4, 'лишних жителей нет в версии ' + v); await p.locator('#list .nm').first().fill('Старик'); await p.locator('#list .nm').first().press('Enter'); await p.click('#dList [data-close]');
      await p.locator('main .oldv').click(); await p.waitForURL(u => u.pathname === '/'); await p.waitForTimeout(300);
    }
    assert.equal(await p.evaluate(() => JSON.stringify(Object.entries(localStorage).filter(([k]) => /^my-aquarium-(1|accounts)$/.test(k)).sort())), was, 'новые сохранения целы');
    await p.goto(p.url() + 'old/1.html'); await p.waitForTimeout(900); await p.click('#bList'); assert((await p.locator('#list .nm').evaluateAll(l => l.map(i => i.value))).includes('Старик'), 'старая версия помнит своё');
  },
  async art(p, shot) { // картина в комнате: своя картинка сохраняется, два нажатия и потереть открывают секретную кнопку
    await p.setViewportSize({ width: 1200, height: 700 }); const room = async () => { await p.click('#bRoom'); await p.waitForTimeout(1500) }, at = [220, 162], toast = () => p.evaluate(() => document.getElementById('toast').textContent);
    await room(); await p.mouse.click(...at); await p.waitForSelector('#dArt[open]'); assert(await p.isHidden('#artNo')); await p.setInputFiles('#artF', { name: 'x.png', mimeType: 'image/png', buffer: Buffer.from('нет') }); await until(p, () => document.getElementById('toast').textContent.includes('не открылась'));
    await p.setInputFiles('#artF', path.join(__dirname, 'icon.png')); await until(p, () => !artNo.hidden); await until(p, () => document.getElementById('toast').textContent.includes('висит')); assert.deepEqual(await wall(p), ['art-1']); await shot('65-art'); await p.click('#dArt [data-close]'); await p.waitForTimeout(400); await shot('66-wall');
    await p.reload(); await enter(p); await room(); await p.mouse.click(...at); await p.waitForSelector('#dArt[open]'); await until(p, () => !artNo.hidden); await p.click('#artNo'); await p.waitForTimeout(300); assert.deepEqual(await wall(p), []); await p.click('#dArt [data-close]');
    await p.mouse.click(...at); await p.waitForTimeout(150); await p.mouse.click(...at); await p.waitForTimeout(150); await p.mouse.down(); for (let i = 0; i < 14; i++) { await p.mouse.move(at[0] + (i % 2 ? 25 : -25), at[1] + i % 3 * 5); await p.waitForTimeout(60) } assert.match(await toast(), /Секретная кнопка!/); await p.mouse.up();
    await p.waitForTimeout(1800); await shot('67-secret'); assert(await p.isHidden('#dArt')); await p.mouse.click(...at); await p.waitForTimeout(100); assert.match(await toast(), /Надо уровень 15/); assert(!(await store(p)).cnt['sb-art']); await p.mouse.click(234, 520); await p.waitForTimeout(100); assert.match(await toast(), /Шкафчик заперт/);
  },
  async hidden(p, shot) { // пять секретных кнопок: за книгой, блоком, аквариумом, монитором и картиной
    await p.emulateMedia({ reducedMotion: 'reduce' }); await p.setViewportSize({ width: 1200, height: 700 }); const toast = () => p.evaluate(() => document.getElementById('toast').textContent), room = async () => { await p.click('#bRoom'); await p.waitForTimeout(1200) };
    await room(); await p.mouse.click(300, 380); await until(p, () => !dRoom.open); await room(); await p.mouse.click(1024, 340); await p.waitForSelector('#dPC[open]'); await p.click('#pcOff'); // одно нажатие работает как раньше
    const all = [['art', [219, 162], [216, 161], /ещё 4 секретные/], ['book', [902, 194], [901, 199], /ещё 3 секретные/], ['tower', [1150, 544], [1062, 505], /ещё 2 секретные/], ['tank', [300, 380], [170, 343], /ещё 1 секретную/], ['pc', [1024, 340], [945, 345], /Все 5/]];
    for (const [k, [x, y], b, text] of all) {
      await p.mouse.click(x, y, { clickCount: 2 }); await p.mouse.down(); for (let i = 0; i < 30 && !/Ого/.test(await toast()); i++) { await p.mouse.move(x + (i % 2 ? 12 : -12), y); await p.waitForTimeout(50) } assert.match(await toast(), /Ого! Секретная кнопка!/, k); await p.mouse.up();
      await p.waitForTimeout(1800); await p.mouse.click(...b); await p.waitForTimeout(100); assert.match(await toast(), text, k); assert.equal((await store(p)).cnt['sb-' + k], 1); await p.mouse.click(...b); await p.waitForTimeout(100); assert.match(await toast(), text, k + ': второй раз не считается');
    }
    assert(await p.isHidden('#dPC')); await shot('75-hidden'); await p.reload(); await enter(p); assert.equal(Object.keys((await store(p)).cnt).filter(k => k.startsWith('sb-')).length, 5, 'найденные кнопки запоминаются');
  },
  async safes(p, shot) { // шкафчик: сейф с кодом и 10 призами, сейф с диском и инструкцией, секретки из неё
    await p.emulateMedia({ reducedMotion: 'reduce' }); await p.setViewportSize({ width: 1200, height: 700 }); const toast = () => p.evaluate(() => document.getElementById('toast').textContent), room = async () => { await p.click('#bRoom'); await p.waitForTimeout(1200) }, tap = async (x, y, n = 1) => { for (let i = 0; i < n; i++) await p.mouse.click(x, y); await p.waitForTimeout(100) };
    await room();
    await tap(359, 634, 7); assert.match(await toast(), /золотым/); await tap(1090, 489, 5); assert.match(await toast(), /кружится/); await tap(656, 30, 5); assert.match(await toast(), /Дискотека/);
    await tap(234, 520); assert.match(await toast(), /два сейфа/); await p.waitForTimeout(1800); await shot('76-cab'); await tap(149, 520); assert.equal(await p.textContent('#sfT'), 'Сейф с кодом');
    const key = async (...l) => { for (const n of l) await p.locator('.keys button', { hasText: n }).click(); await p.waitForTimeout(800) }; await key('Красный', 'Красный', 'Синий', 'Синий', 'Зелёный'); assert(!(await store(p)).cnt.code); await key('Красный', 'Синий', 'Жёлтый', 'Зелёный', 'Фиолетовый'); assert.match(await p.textContent('#safe'), /слева направо/); await key('Синий', 'Красный', 'Жёлтый', 'Зелёный', 'Фиолетовый');
    const a = await store(p), fishN = a.fish.length, g = p.locator('.prizes button'); assert.equal(await g.count(), 10); for (let i = 0; i < 10; i++) { await g.nth(i).click(); await g.nth(i).click() } assert.match(await p.textContent('#safe'), /Все 10 призов/); await shot('77-prizes');
    let s = await store(p); assert.equal(s.coins, a.coins + 300); assert.equal(s.sh, a.sh + 100); for (const k of ['agent', 'master', 'd-minisafe', 'd-pult', 'back5']) assert.equal(s.own.filter(o => o === k).length, 1, k); assert.equal(s.fish.filter(f => f.name === 'Агент Буль').length, 1); await p.click('#dSafe [data-close]');
    await tap(319, 520); assert.equal(await p.textContent('#sfT'), 'Сейф с диском'); const pins = () => p.evaluate(() => +safe.querySelector('b').textContent.match(/(\d) из/)[1]), hit = green => p.evaluate(green => new Promise(r => { const m = safe.querySelector('.soft'), c = m.getContext('2d'), f = () => { if (!m.isConnected || /Открыто/.test(safe.textContent)) return r(); const d = c.getImageData(m.width / 2, m.height * 46 / 340, 1, 1).data, on = d[1] > 180 && d[0] < 120; if (on === green) { m.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true })); r() } else requestAnimationFrame(f) }; f() }), green);
    await hit(true); assert.equal(await pins(), 1); await hit(false); assert.equal(await pins(), 0, 'промах роняет штыри'); await shot('78-dial'); for (let i = 0; i < 40 && !/Открыто|инструкция/.test(await p.textContent('#safe')); i++) { await hit(true); await p.waitForTimeout(50) } await until(p, () => safe.textContent.includes('Тайная инструкция')); await shot('79-paper'); assert.equal(await p.locator('#safe li').count(), 5); assert(!/мяч|люстр|стул|якор|космос/i.test(await p.textContent('#safe')), 'загадки не выдают ответ'); await p.click('#dSafe [data-close]');
    await p.reload(); await enter(p); await tap(24, 36, 10); assert.match(await toast(), /Плывёт/); await p.click('#bList'); await p.locator('#list .nm').first().fill('Космос'); await p.locator('#list .nm').first().press('Enter'); await p.click('#dList [data-close]'); await p.click('#bCase'); assert.equal(await p.locator('#loots [data-r="6"]').count(), 4); await p.locator('#loots li', { hasText: 'Пульт 5 кнопок' }).locator('button').click(); await p.click('#bList'); await p.locator('#list li', { hasText: 'Нажать' }).locator('.go').click(); await p.waitForTimeout(200); assert.match(await toast(), /Радуга/); await p.waitForTimeout(700); await shot('80-cosmos');
    await room(); await tap(234, 520); await p.waitForTimeout(1800); await tap(149, 520); assert.match(await p.textContent('#safe'), /Все 10 призов/, 'призы выдаются один раз');
  },
  async soft(p, shot) { // десять программ компьютера; награда за победу один раз в день
    await p.click('#bRoom'); await p.click('#rPc'); const app = async n => { if (await p.isVisible('#pcHome')) await p.click('#pcHome'); await p.locator('#desk button', { hasText: n }).click(); assert(await p.isVisible('#prog')); assert(await p.evaluate(() => prog.scrollWidth <= prog.clientWidth + 1), 'ширина: ' + n) }, B = t => p.locator('#prog button', { hasText: t }), txt = () => p.textContent('#prog'), sh = async () => (await store(p)).sh || 0;
    for (const n of [5, 5]) { await app('Найди пару'); await p.waitForTimeout(200); const l = await p.locator('.grid4 img').evaluateAll(a => a.map(i => i.src)), k = p.locator('.grid4 button'); assert.equal(new Set(l).size, 8); for (const s of new Set(l)) { await k.nth(l.indexOf(s)).click(); await k.nth(l.lastIndexOf(s)).click() } assert.equal(await sh(), n, 'пять ракушек только за первую победу дня') }
    await app('Угорь'); await p.keyboard.press('ArrowDown'); for (let i = 0; i < 5; i++) await B('←').click(); await p.waitForTimeout(1200); assert.match(await txt(), /Съедено/); await shot('68-eel');
    await app('Мины'); await p.locator('.grid8 button').nth(27).click(); assert(await p.locator('.grid8 .open').count() >= 9); assert.equal(await p.locator('.grid8 .boom').count(), 0, 'первая клетка без мины'); await B('флажки').click(); await p.locator('.grid8 button:not(.open)').first().click(); assert.match(await txt(), /флажков: 1/);
    await app('Краб-нолик'); for (let i = 0; i < 5 && !/победил|Ничья/.test(await txt()); i++) { await p.locator('.grid3 button:text-is("")').first().click(); await until(p, () => /Твой ход|победил|Ничья/.test(prog.querySelector('b').textContent)) } assert.match(await txt(), /победил|Ничья/);
    await app('Диджей'); const c = p.locator('.beat button').nth(3), was = await c.getAttribute('aria-pressed'); await c.click(); assert.notEqual(await c.getAttribute('aria-pressed'), was); await B('Играть').click(); await until(p, () => document.querySelector('.beat .now')); await app('Диджей'); assert.notEqual(await p.locator('.beat button').nth(3).getAttribute('aria-pressed'), was, 'ритм сохранился');
    await app('Рыбочат'); await B('Расскажи шутку').click(); await until(p, () => document.querySelectorAll('.chat p').length === 3);
    await app('Паспорт'); const [d] = await Promise.all([p.waitForEvent('download'), B('Скачать').click()]); assert.equal(d.suggestedFilename(), 'pasport.png'); await shot('69-pass');
    await app('Гонки'); await p.locator('#prog .row button').first().click(); await until(p, () => prog.textContent.includes('Первой приплыла')); await shot('70-race');
    await app('Калейдоскоп'); const r = await p.locator('.soft').boundingBox(); await p.mouse.move(r.x + 50, r.y + 60); await p.mouse.down(); await p.mouse.move(r.x + 180, r.y + 90, { steps: 12 }); await p.mouse.up(); await shot('71-kal'); await B('Повесить').click(); await p.waitForTimeout(400); assert.deepEqual(await wall(p), ['art-1']);
    await app('Погода'); await B('Снег').click(); assert.equal((await store(p)).cnt.we, 2); await p.click('#pcHome'); await p.click('#pcOff'); await p.click('#rTank'); await p.waitForTimeout(700); await shot('72-snow');
  },
  async power(p, shot) { // мифические и радужные вещи: каждая колдует, желание одно в день
    const use = async t => { await p.click('#bList'); await p.locator('#list li', { hasText: t }).locator('.go').click(); await p.waitForTimeout(250) }, toast = () => p.evaluate(() => document.getElementById('toast').textContent), at = async t => (await store(p)).fish.find(f => f.t === t);
    for (const [b, t] of [['Выстрелить'], ['Накормить', 'Кушать'], ['Перенести', 'новых местах'], ['Увеличить', 'великанами'], ['Спросить', 'Шар говорит'], ['Зажечь', 'Радуга'], ['Позвать', 'дракон'], ['Замедлить', '10 секунд']]) { await use(b); if (t) assert((await toast()).includes(t), b + ': ' + await toast()) }
    await use('Вкл'); assert.equal((await at('aurora')).fed, 1); await p.waitForTimeout(900); await shot('73-power');
    const c = (await store(p)).coins; await use('Загадать'); const w = (await store(p)).coins; assert(w - c >= 20 && w - c <= 60, 'желание ' + (w - c)); await use('Загадать'); assert.match(await toast(), /один раз/); assert((await store(p)).coins < w + 9);
    await p.click('#bList'); const b = p.locator('#list li', { hasText: 'Загадать' }).locator('button').last(); await b.click(); await b.click(); await p.click('#dList [data-close]'); await p.click('#bCase'); assert.equal(await p.locator('#loots [data-r="4"]').count(), 5); assert.equal(await p.locator('#loots [data-r="5"]').count(), 5); await p.evaluate(() => document.querySelector('#loots [data-r="5"]').scrollIntoView()); await p.waitForTimeout(300); await shot('74-rare');
    await p.locator('#loots li', { hasText: 'Кубок желаний' }).locator('button').click(); await use('Загадать'); assert.match(await toast(), /один раз/, 'перестановкой не обмануть');
  },
  async audio(p, shot) { // музыка играет после касания, выключается отдельно от звуков, выбор запоминается
    await p.evaluate(() => { window.made = 0; const f = BaseAudioContext.prototype.createOscillator; BaseAudioContext.prototype.createOscillator = function () { made++; return f.call(this) } });
    const grow = async ms => { const a = await p.evaluate(() => made); await p.waitForTimeout(ms); return await p.evaluate(() => made) - a };
    await until(p, () => made > 12); await shot('38-music'); await p.click('#bMusic'); await p.waitForTimeout(500); assert.equal(await grow(7200), 0, 'музыка выключена'); // новый аккорд был бы каждые 6,7 секунды
    const a = await p.evaluate(() => made); await p.click('#bShop'); assert(await p.evaluate(() => made) > a, 'звуки остались'); await p.click('#dShop [data-close]');
    assert.equal(await p.getAttribute('#bSound', 'aria-pressed'), 'true'); await p.reload(); await enter(p); assert.equal(await p.getAttribute('#bMusic', 'aria-pressed'), 'false'); await p.click('#bMusic'); assert.deepEqual(await p.evaluate(() => JSON.parse(localStorage['my-aquarium-sound'])), { off: 0, mo: 0 });
  },
  async password(p, shot) { // файл с паролем: чужой пароль не подходит, на «другом устройстве» всё на месте, секреты в файле не видны
    await p.waitForTimeout(500); await p.click('#accs .lock'); const go = async (a, b) => { await p.fill('#p1', a); if (b !== undefined) await p.fill('#p2', b); await p.click('#pGo') };
    await go('123', '123'); assert.match(await p.textContent('#toast'), /6/); await go('рыбка-77', 'рыбка-78'); assert.match(await p.textContent('#toast'), /не совпали/); await shot('39-pass');
    const [d] = await Promise.all([p.waitForEvent('download'), go('рыбка-77', 'рыбка-77')]); assert.match(d.suggestedFilename(), /^akvarium-.+\.json$/); const f = await d.path(), t = fs.readFileSync(f, 'utf8'); assert(!/Моя|neptune|рыбка/.test(t));
    await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(400); const pick = async x => { await p.setInputFiles('#file', x); await p.waitForTimeout(200) };
    await pick({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{"a":1}') }); assert.match(await p.textContent('#toast'), /не файл/); await pick(f); await go('рыбка-78'); await until(p, () => document.querySelector('#dPass #toast')?.textContent.includes('не подошёл')); assert.equal(await p.locator('#accs .pic').count(), 1);
    await go('рыбка-77'); await until(p, () => document.querySelectorAll('#accs .pic').length === 2); await p.waitForTimeout(400); await p.evaluate(() => scrollTo(0, 0)); await shot('40-moved');
    await p.locator('#accs .go').nth(1).click(); const s = await store(p, await p.evaluate(() => JSON.parse(localStorage['my-aquarium-accounts']).cur)); assert.equal(s.sh, 77); assert(s.own.includes('neptune')); assert.deepEqual(s.fish.map(f => [f.name, f.hat, f.fed]), [['Моя', 'neptune', 7]]);
  },
  async magic(p, shot) { // волшебный сундук, пять вещей, награды: выдаются один раз
    const old = () => p.locator('#loots li', { hasText: /Пианино|Жемчужница|водоворот|Лампа-луна|Зов кита/ }).locator('button', { hasText: 'Поставить' }).first();
    await p.click('#bCase'); for (let i = 0; i < 5; i++) { await p.locator('#trunks button').nth(2).click(); await until(p, () => dLoot.className === 'won'); await p.click('#lOk') }
    let s = await store(p); assert.equal(s.sh, 0); assert.deepEqual(s.own.filter(k => !POWER.includes(k.slice(2))).sort(), ['d-clam', 'd-horn', 'd-moon', 'd-piano', 'd-whirl']); assert(await p.locator('#trunks button').nth(2).isDisabled());
    for (let i = 0; i < 5; i++) { if (i) await p.click('#bCase'); await old().click() }
    const use = async t => { await p.click('#bList'); await p.locator('#list li', { hasText: t }).locator('.go').click() }, thing = async t => (await store(p)).fish.find(f => f.t === t);
    await use('Собрать'); assert.equal((await store(p)).coins, 10); await use('Собрать'); assert.equal((await store(p)).coins, 10, 'жемчужина растёт час'); await p.click('#bList'); const del = p.locator('#list li', { hasText: 'Собрать' }).locator('button').last(); await del.click(); await del.click(); await p.click('#dList [data-close]'); await p.click('#bCase'); await old().click(); await use('Собрать'); assert.equal((await store(p)).coins, 10, 'перестановкой не обмануть');
    const g = await p.locator('#tank').boundingBox(), m = await thing('moon'), hit = [g.x + g.width * (.04 + m.x * .92), g.y + g.height * (.862 + m.y * .115) - 30];
    for (let i = 0; i < 12 && !(await thing('moon')).fed; i++) { await p.mouse.click(...hit); await p.waitForTimeout(300) } if (!(await thing('moon')).fed) await use('Вкл'); await p.waitForTimeout(1500); await shot('41-night'); // нажатие прямо на вещь; её может закрыть другая
    await use('Вкл'); assert.equal((await thing('moon')).fed, 0); await use('Закрутить'); await use('Позвать'); await p.waitForTimeout(3500); await shot('42-whale'); assert.equal((await store(p)).cnt.guest, 1);
    await use('Играть'); await p.click('[data-n="4"]'); for (const k of '8135') await p.keyboard.press(k); await p.waitForTimeout(100); await shot('43-piano'); s = await store(p); assert.deepEqual(s.song.map(n => n[0]), [4, 7, 0, 2, 4]); assert.equal(s.cnt.note, 5); await p.click('#kMine'); await p.click('#kEnd'); assert(await p.isHidden('#keys')); await p.keyboard.press('1'); assert.equal((await store(p)).cnt.note, 5);
    await p.click('#bMed'); await shot('44-medals'); const c = (await store(p)).coins, n = await p.locator('#meds .price').count(); assert(n >= 3, 'есть что забрать: ' + n); for (let i = 0; i < n; i++) await p.locator('#meds .price').first().click(); s = await store(p); assert.equal(s.coins, c + n * 20); assert(s.med.includes('magic') && s.med.includes('leg')); await p.click('#dMed [data-close]'); assert(await p.isHidden('#medN'));
    await p.reload(); await enter(p); await p.click('#bMed'); assert.equal(await p.locator('#meds .price').count(), 0, 'второй раз не выдаётся'); assert.equal((await store(p)).song.length, 5);
  },
  async photo(p, shot) { // готовые рыбки без награды, фото с рамкой и наклейкой, альбом отдельно от сохранений
    for (let i = 0; i < 3; i++) { await p.click('#bDraw'); await p.locator('#ready button').nth(i).click(); if (!i) { await pen(p, [[300, 200], [340, 200]]); await p.click('#undo'); await shot('45-ready') } assert(await p.evaluate(() => { const d = pad.getContext('2d').getImageData(0, 0, 640, 440).data; let n = 0; for (let i = 3; i < d.length; i += 4) n += d[i] > 200; return n > 40000 }), 'рыбка нарисована целиком'); await p.click('#done') }
    let s = await store(p); assert.deepEqual(s.fish.map(f => f.name), ['Зубик', 'Фонарик', 'Золотинка']); assert.equal(s.coins, 0, 'копии не дают жемчужин');
    await p.click('#bDraw'); await p.locator('#ready button').first().click(); await pen(p, [[300, 200], [340, 200]], [[300, 220], [340, 220]], [[300, 240], [340, 240]]); await p.click('#done'); s = await store(p); assert.equal(s.coins, 10); assert.equal(s.fish[0].ops.length + 3, s.fish[3].ops.length, 'образец не испорчен');
    const len = () => p.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith('my-aquarium-1')).reduce((n, k) => n + localStorage[k].length, 0)), was = await len();
    await p.waitForTimeout(500); await p.click('#bCam'); await p.waitForTimeout(700); const pic = () => p.evaluate(() => cam.toDataURL().length + cam.toDataURL().slice(-400)), a = await pic(); await p.locator('#frames button').nth(4).click(); await p.locator('#sticks button').nth(3).click(); assert.notEqual(await pic(), a); await shot('46-photo'); await p.click('#unstick'); assert(await p.locator('#unstick').isDisabled());
    await p.click('#camOk'); await until(p, () => document.querySelectorAll('#album li').length === 1); await p.waitForTimeout(300); await shot('47-album'); assert(await len() - was < 300, 'фото не лежит в сохранении'); const [d] = await Promise.all([p.waitForEvent('download'), p.locator('#album button').first().click()]); assert.equal(fs.readFileSync(await d.path()).readUInt16BE(0), 0xffd8);
    await p.click('#dAlb [data-close]'); await p.reload(); await enter(p); await p.click('#bCam'); await p.click('#camAlb'); await until(p, () => document.querySelectorAll('#album li').length === 1); const x = p.locator('#album button').last(); await x.click(); await x.click(); await until(p, () => !document.querySelectorAll('#album li').length);
  },
  async party(p, shot) { // праздник по календарю: подарок один раз в день, первый — наряд
    await p.waitForTimeout(700); await shot('48-party'); const g = await p.locator('#tank').boundingBox(), take = async () => { for (let i = 0; i < 12 && !(await store(p)).cnt?.hol; i++) { await p.mouse.click(g.x + (105.3 - 4 + 92), g.y + g.height * .87); await p.waitForTimeout(250) } }; await take();
    let s = await store(p); assert.equal(s.cnt.hol, 1); assert(s.own.includes('deer')); const c = s.coins; await p.mouse.click(g.x + 193, g.y + g.height * .87); s = await store(p); assert.equal(s.cnt.hol, 1, 'второй раз сегодня нельзя'); assert(s.coins - c < 5); await p.click('#bList'); await p.locator('#list .wear').first().click(); await p.locator('#wears li', { hasText: 'Рога оленя' }).locator('.pic').click(); await p.click('#dList [data-close]'); await p.waitForTimeout(500); await shot('49-deer');
  },
  async menu(p, shot) { // меню: войти, выйти, новый аквариум рядом со старым, удалить
    await p.waitForTimeout(900); await shot('23-menu-first'); await enter(p); assert(await p.isHidden('#dAcc'));
    await p.click('#bDraw'); await pen(p, ring(320, 220, 120, 80)); await p.fill('#name', 'Первая'); await p.click('#done'); await p.click('#bMe'); assert(await p.isVisible('#dAcc'));
    await p.click('#newAcc'); await p.fill('#cName', 'Пираты'); await p.click('#cNext'); assert(await p.isHidden('#coach'), 'второй раз без обучения'); assert.equal(await p.textContent('#coins'), '20');
    await p.click('#bShop'); await p.click('[data-tab=back]'); await p.locator('#goods li', { hasText: 'Закат' }).locator('button').click(); await p.click('#dShop [data-close]');
    await p.click('#bDraw'); await pen(p, ring(320, 220, 150, 90)); await p.fill('#name', 'Вторая'); await p.click('#done'); await p.waitForTimeout(300); await p.click('#bMe'); await p.waitForTimeout(3000); await shot('24-menu');
    await p.reload(); assert.equal(await p.locator('#accs .pic').count(), 2); assert.equal(await p.locator('#accs .nm').nth(1).inputValue(), 'Пираты');
    const cur = () => p.evaluate(() => JSON.parse(localStorage['my-aquarium-accounts']).cur), names = async () => (await store(p, await cur())).fish.filter(f => f.fed === 0).map(f => f.name);
    await enter(p); assert.deepEqual(await names(), ['Первая']); await p.click('#bMe'); await p.locator('#accs .go').nth(1).click(); assert.deepEqual(await names(), ['Вторая']); await p.waitForTimeout(600); await shot('25-second');
    await p.click('#bMe'); const del = p.locator('#accs li').nth(1).locator('button').last(); await del.click(); assert.equal(await p.locator('#accs .pic').count(), 2, 'сначала переспрашивает'); await del.click(); assert.equal(await p.locator('#accs .pic').count(), 1);
    await enter(p); assert.deepEqual(await names(), ['Первая'], 'старый аквариум цел');
  },
  async net(p, shot) { // двое по сети: ссылка, ответ, чужие рыбки, фразы, корм, наперегонки, испорченные данные, выход
    const q = await p.context().browser().newContext({ viewport: { width: 700, height: 700 } }).then(c => c.newPage()), errs = [], url = p.url(); q.setDefaultTimeout(12000); q.on('pageerror', e => errs.push(e.message)); await q.addInitScript(fake, { off: shift(DAY), local: { 'my-aquarium-accounts': { cur: '1', list: [{ id: '1', name: 'Вася', c: 0 }] }, 'my-aquarium-1': { ...DONE, cnt: { xp: 300 }, fish: [{ id: 'z', name: 'Васина', kind: 'fish', hat: 'crown', ops: [{ k: 'pen', c: '#2f8fe8', w: 60, p: [100, 200, 300, 150, 500, 220] }], x: .5, y: .5, fed: 3, last: 1 }] } } });
    await enter(p); await p.click('#bPal'); await p.fill('#nGot', 'привет'); await p.click('#nJoin'); assert.match(await p.textContent('#toast'), /не код/); await p.click('#nInv'); await p.waitForSelector('#nCode:not([hidden])'); const link = await p.inputValue('#nOut'); assert(link.startsWith(url + '#go=') && link.length < 900, link); await shot('50-invite');
    await p.fill('#nIn', link); await p.click('#nBack .go'); assert.match(await p.textContent('#toast'), /твоё приглашение/);
    await q.goto(link); assert(!q.url().includes('#')); await enter(q); await q.waitForSelector('#nHint:not([hidden])'); const ans = await q.inputValue('#nOut'); await p.fill('#nIn', ans); await p.click('#nBack .go');
    for (const x of [p, q]) await x.waitForSelector('#palBar:not([hidden])'); await until(p, () => palN.textContent === 'Вася'); await p.waitForTimeout(1500); await p.mouse.move(200, 300); await shot('51-together'); assert.equal((await store(p)).fish.length, 0, 'рыбки друга не сохраняются'); await p.click('#bList'); assert.equal(await p.locator('#list li').count(), 3); await p.click('#dList [data-close]');
    await p.locator('#says button').first().click(); await until(q, () => document.getElementById('toast').textContent.includes('Привет!')); assert.equal((await store(p)).cnt.hi, 1); assert.equal((await store(q)).cnt.pal, 1);
    await p.click('#palGo'); await q.click('#aNo'); await until(p, () => document.getElementById('toast').textContent.includes('не хочет')); await p.waitForTimeout(4000); await p.click('#palGo'); await q.click('#aYes'); for (const x of [p, q]) await x.waitForSelector('#gc', { state: 'visible' }); await until(p, () => gVs.textContent.startsWith('Вася')); await p.waitForTimeout(3500);
    for (let i = 0; i < 60 && await p.isHidden('#gPanel'); i++) { await p.mouse.move(i % 2 ? 60 : 330, 600, { steps: 5 }); await p.waitForTimeout(80); if (i === 25) await shot('52-duel') }
    for (const x of [p, q]) await until(x, () => /победа|Победа|Ничья/.test(gT.textContent)); await shot('53-duel-end'); const a = await store(p), b = await store(q); assert.equal(a.cnt.duel, 1); assert.equal(b.cnt.duel, 1); assert.equal(await p.textContent('#gBest'), (a.best || 0) + ' : ' + (b.best || 0)); assert.equal(await q.textContent('#gBest'), (b.best || 0) + ' : ' + (a.best || 0));
    await q.click('#dGame [data-close]'); await p.click('#dGame [data-close]'); // создатель мутит и банит друга
    await p.click('#bDev'); const f = p.locator('#foes li', { hasText: 'Вася' }), say = async i => { await q.locator('#says button').nth(i).click(); await p.waitForTimeout(500); return p.textContent('#toast') }; await f.locator('.mute').click(); assert(!(await say(1)).includes('Класс'), 'мут'); await f.locator('.mute').click(); assert.match(await say(2), /Ха-ха/); await shot('54-foe');
    await f.locator('.ban').click(); await q.waitForSelector('#palBar', { state: 'hidden' }); assert.match(await q.textContent('#toast'), /закрыл/); await p.waitForSelector('#palBar', { state: 'hidden' }); assert.match(await f.textContent(), /Бан/); await p.click('#dDev [data-close]');
    const link2 = async () => { await p.click('#bPal'); await p.click('#nInv'); await p.waitForSelector('#nCode:not([hidden])'); const l = await p.inputValue('#nOut'); await q.click('#bPal'); await q.fill('#nGot', l); await q.click('#nJoin'); await q.waitForSelector('#nHint:not([hidden])'); await p.fill('#nIn', await q.inputValue('#nOut')); await p.click('#nBack .go') };
    await link2(); await until(q, () => /закрыл/.test(document.getElementById('toast').textContent)); await p.waitForSelector('#palBar', { state: 'hidden' }); await p.click('#bDev'); await f.locator('.ban').click(); assert.equal(await f.count(), 0); await p.click('#dDev [data-close]'); await link2(); await p.waitForTimeout(1500); assert(await p.isVisible('#palBar') && await q.isVisible('#palBar'), 'после разбана снова вместе');
    await q.click('#palEnd'); await p.waitForSelector('#palBar', { state: 'hidden' }); await p.waitForTimeout(300); assert.deepEqual(errs, []); await q.context().close();
  },
  async levels(p, shot) { // окно с 3 уровня, друзья с 5, компьютер с 10; опыт растёт от игры и не теряется
    const lv = () => p.textContent('#lvN'), told = async re => assert.match(await p.textContent('#toast'), re), set = async xp => { await p.evaluate(xp => { const s = JSON.parse(localStorage['my-aquarium-1']); s.cnt = { ...s.cnt, xp }; localStorage['my-aquarium-1'] = JSON.stringify(s) }, xp); await p.reload(); await enter(p); await p.waitForTimeout(400) };
    assert.equal(await lv(), 'Уровень 1'); await p.click('#bPal'); await told(/уровне 5/); assert(await p.isHidden('#dNet')); await p.click('#bPlay'); await p.click('#gDuo'); await told(/уровне 5/); assert(await p.isHidden('#gVs')); await p.click('#dGame [data-close]');
    await p.click('#bRoom'); await p.waitForTimeout(1500); await shot('62-locked'); await p.click('#rYard'); await told(/уровне 3/); assert(await p.isHidden('#dYard')); await p.click('#rPc'); await told(/уровне 10/); assert(await p.isHidden('#dPC')); await p.click('#rTank');
    await p.click('#bDraw'); await pen(p, ring(320, 220, 120, 80)); await p.click('#done'); assert.equal((await store(p)).cnt.xp, 15); await p.click('#bDraw'); await pen(p, ring(320, 220, 120, 80)); await p.click('#done'); assert.equal(await lv(), 'Уровень 2'); await until(p, () => document.getElementById('toast').textContent.includes('Уровень 2!')); await shot('63-level');
    const code = 'a'.repeat(80); await p.evaluate(c => location.hash = 'go=' + c, code); await until(p, () => document.getElementById('toast').textContent.includes('уровне 5'));
    for (const [xp, n, y, f, c] of [[89, 2, 0, 0, 0], [90, 3, 1, 0, 0], [299, 4, 1, 0, 0], [300, 5, 1, 1, 0], [1349, 9, 1, 1, 0], [1350, 10, 1, 1, 1]]) { await set(xp); assert.equal(await lv(), 'Уровень ' + n); assert.deepEqual(await p.evaluate(() => ['rYard', 'bPal', 'rPc'].map(i => +!document.getElementById(i).classList.contains('shut'))), [y, f, c], 'опыт ' + xp) }
    await p.click('#bPal'); assert(await p.isVisible('#dNet')); await p.click('#dNet [data-close]'); await p.click('#bRoom'); await p.click('#rYard'); assert(await p.isVisible('#dYard')); await p.click('#dYard [data-close]'); await p.click('#rPc'); assert(await p.isVisible('#dPC'));
  },
  async duo(p, shot) { // вдвоём на одном компьютере: клавиши двигают разных рыбок, рекорд не меняется
    await p.waitForTimeout(900); await p.click('#bPlay'); await p.click('#gDuo'); await p.click('#gGo'); await p.keyboard.down('KeyD'); await p.keyboard.down('ArrowLeft'); await p.waitForTimeout(3600); await shot('54-duo'); assert(await p.isVisible('#gVs')); await p.keyboard.up('KeyD'); await p.keyboard.up('ArrowLeft');
    for (let i = 0; i < 40 && await p.isHidden('#gPanel'); i++) { const k = i % 2 ? ['ArrowLeft', 'KeyA'] : ['ArrowRight', 'KeyD']; for (const x of k) await p.keyboard.down(x); await p.waitForTimeout(700); for (const x of k) await p.keyboard.up(x) }
    await until(p, () => !gPanel.hidden); const s = await store(p), [a, b] = (await p.textContent('#gBest')).split(' : ').map(Number); assert(a + b > 0); assert.equal(s.sh, Math.max(a, b)); assert.equal(s.best, 0); assert.equal(s.cnt.duo, 1); assert.match(await p.textContent('#gT'), /Победил игрок|Ничья/);
  },
  async room(p, shot) { // комната, окно с двумя играми, компьютер, рыбмаркет, пульт
    await p.click('#bRoom'); await p.waitForTimeout(2500); await shot('55-room'); const pic = () => p.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => r(g3.toDataURL()))))), blank = x => x.length < 3000;
    assert(await p.isHidden('#no3')); assert(!blank(await pic()), 'комната нарисована'); await p.click('#rLamp'); await p.click('#rYard'); await p.click('#yFoot'); await p.waitForTimeout(1500); await shot('56-foot'); const a = await pic(); assert(!blank(a)); await p.waitForTimeout(500); assert.notEqual(await pic(), a, 'дети бегают'); await p.click('#yHoop'); await p.waitForTimeout(1500); await shot('57-hoop');
    await until(p, () => JSON.parse(localStorage['my-aquarium-1']).cnt.look >= 5); await p.click('#dYard [data-close]'); await p.click('#rPc'); await shot('58-pc'); await p.locator('#desk button', { hasText: 'Рыбмаркет' }).click(); assert.equal(await p.locator('#market li').count(), 4); for (let i = 0; i < 4; i++) await p.locator('#market button').nth(i).click(); let s = await store(p); assert.equal(s.coins, 60); assert.equal(s.fish.length, 4); await p.locator('#market button').nth(3).click(); assert.equal((await store(p)).coins, 60); await shot('59-market');
    await p.click('#pcHome'); await p.locator('#desk button', { hasText: 'Пульт' }).click(); await p.locator('#remote button', { hasText: 'Фиолетовый' }).click(); await p.locator('#remote button', { hasText: 'Много' }).click(); assert.equal((await store(p)).cnt.rl, 2); await p.click('#pcHome'); assert.deepEqual(await p.locator('#desk button').allTextContents(), ['Рыбмаркет', 'Пульт', 'Альбом', 'С друзьями', 'Угорь', 'Мины', 'Найди пару', 'Краб-нолик', 'Диджей', 'Рыбочат', 'Паспорт', 'Гонки', 'Погода', 'Калейдоскоп']); await p.click('#pcOff'); await p.click('#rTank'); await p.waitForTimeout(1200); await shot('60-items');
    await p.click('#bList'); const x = p.locator('#list li').last().locator('button').last(); assert.match(await x.textContent(), /Вернуть: \+(60|70|90|120)/); await p.click('#dList [data-close]');
    await p.click('#bMed'); assert.equal(await p.locator('#meds li').count(), 66); await until(p, () => [...document.querySelectorAll('#meds img')].every(i => i.src)); await shot('61-awards'); const n = await p.locator('#meds .price').count(), c = (await store(p)).coins; assert(n >= 4, 'наград ' + n); await p.click('#medAll'); s = await store(p); assert.equal(s.coins, c + n * 20); for (const id of ['room', 'pc', 'order', 'orderall', 'light']) assert(s.med.includes(id), id); assert.equal(await p.locator('#meds .price').count(), 0);
    await p.reload(); await enter(p); await p.click('#bRoom'); await p.waitForTimeout(800); await p.click('#dRoom .out'); assert(await p.isHidden('#dRoom'));
  },
  async live(p, shot) { // обои двигаются, видео снимается, режим во весь экран
    await p.waitForTimeout(500); const xs0 = await store(p); await p.click('#bWall'); await p.waitForTimeout(300);
    const pic = () => p.evaluate(() => document.getElementById('wp').toDataURL('image/jpeg', .3)), a = await pic(); await p.waitForTimeout(400); assert.notEqual(a, await pic(), 'рыбки плывут');
    await p.click('#film'); await until(p, () => film.textContent === 'Сохранить видео'); await shot('18-film');
    const [d] = await Promise.all([p.waitForEvent('download'), p.click('#film')]); assert.match(d.suggestedFilename(), /\.(mp4|webm)$/); const v = await d.path(); assert(fs.statSync(v).size > 100000, 'видео не пустое'); if (out) fs.copyFileSync(v, path.join(out, 'film' + path.extname(d.suggestedFilename())));
    await p.click('#full'); await p.waitForTimeout(400); assert(await p.isHidden('footer')); assert.match(await p.textContent('#clock'), /^\d\d:\d\d$/); await shot('19-full');
    await p.click('#zenOut'); assert(await p.isVisible('footer')); assert.deepEqual((await store(p)).fish, xs0.fish, 'обои не меняют аквариум');
  },
  async shop(p, shot) { // покупка, нехватка, наряды, имена, возврат, аккаунты; всё через базу
    await p.waitForTimeout(400); await p.click('#bShop'); await shot('8-shop'); assert.equal(await p.locator('#goods li').count(), 17);
    const buy = n => p.locator('#goods li', { hasText: n }).locator('button').click();
    await buy('Сундук'); await buy('Вулкан'); assert.equal((await store(p)).coins, 120); await shot('8-shop2');
    await p.click('[data-tab=hats]'); await shot('9-hats'); await buy('Корона'); await buy('Очки'); assert.equal((await store(p)).coins, 55);
    await p.click('[data-tab=back]'); await buy('Льды'); assert.equal((await store(p)).coins, 15); await buy('Конфеты'); assert.equal((await store(p)).coins, 15); assert.match(await p.textContent('#toast'), /Не хватает/); await shot('10-backs');
    await p.click('#dShop [data-close]'); await p.click('#bList');
    for (const [n, h] of [[0, 'Очки'], [1, 'Корона'], [2, 'Очки']]) { await p.locator('#list .wear').nth(n).click(); await p.locator('#wears li', { hasText: h }).locator('.pic').click() }
    await p.locator('#list .nm').first().fill('Адмирал'); await p.locator('#list .nm').first().press('Enter');
    await p.locator('#list li').last().locator('.nm').fill('Везувий'); await p.locator('#list .nm').last().press('Enter'); await shot('11-list');
    let s = await store(p); assert(s.fish.some(f => f.name === 'Адмирал' && f.hat)); assert(s.fish.some(f => f.name === 'Везувий' && f.t === 'volcano'));
    await p.click('#dList [data-close]'); await p.waitForTimeout(900); await shot('12-dressed');
    await p.click('#bList'); const b = p.locator('#list li').nth(3).locator('button').last(); await b.click(); await b.click(); assert.equal((await store(p)).coins, 45); await p.click('#dList [data-close]');
    // новое устройство: всё приходит из базы, второй аквариум удаляется и там
    await p.click('#bMe'); await p.click('#newAcc'); await p.fill('#cName', 'Второй'); await p.click('#cNext'); const second = await p.evaluate(() => JSON.parse(localStorage['my-aquarium-accounts']).cur);
    await p.click('#bShop'); await p.click('[data-tab=hats]'); await buy('Бантик'); await p.click('#dShop [data-close]'); await p.waitForTimeout(4200);
    await p.evaluate(() => { const d = localStorage.fakeDb; localStorage.clear(); localStorage.fakeDb = d }); await p.reload(); await until(p, () => document.querySelectorAll('#accs .pic').length === 2); await until(p, () => accs.textContent.includes('45 жемчужин')); await enter(p); await until(p, () => coins.textContent === '45' && shells.textContent === '60');
    s = await store(p); assert(s.fish.some(f => f.name === 'Адмирал' && f.hat)); assert.equal(s.scene, 3); assert.equal(s.fish.filter(f => f.kind === 'shop').length, 1);
    await p.click('#bMe'); const del = p.locator('#accs li').nth(1).locator('button').last(); await del.click(); await del.click();
    await until(p, id => !localStorage.fakeDb.includes('/lists/p' + id), second); await p.reload(); await p.waitForTimeout(500); assert.equal(await p.locator('#accs .pic').count(), 1);
  },
  async upgrade(p, shot) { // рыбка из прошлой версии сохраняется
    await until(p, () => coins.textContent === '20'); let s = await store(p); assert.deepEqual(s.fish.map(f => [f.name, f.fed, f.kind]), [['Старая', 7, 'fish']]); assert.equal(s.scene, 1);
    for (const [w, h] of [[360, 640], [1100, 760]]) { await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(300); await shot('14-' + w); assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('footer button')].every(b => b.scrollWidth <= b.clientWidth + 1)), 'ширина ' + w) }
  }
};
(async () => {
  const srv = http.createServer((q, r) => { const old = /^\/old\/\d\.html$/.test(q.url); if (q.url !== '/' && !old) { r.statusCode = 404; return r.end() } r.setHeader('content-type', 'text/html'); r.end(fs.readFileSync(path.join(__dirname, old ? q.url : 'index.html'), 'utf8').replace('PLAY=40', 'PLAY=9').replace('RES=2', 'RES=.4').replace('SHADOW=2048', 'SHADOW=256').replace('PINS=8', 'PINS=3')) }).listen(0), b = await chromium.launch({ args: ['--disable-features=WebRtcHideLocalIpsWithMdns'] });
  const go = async (f, arg) => {
    const c = await b.newContext({ viewport: { width: 390, height: 780 }, screen: { width: 390, height: 844 }, deviceScaleFactor: 2 }), p = await c.newPage(), errs = [];
    p.setDefaultTimeout(12000); p.on('pageerror', e => errs.push(e.message)); await p.addInitScript(fake, { ...arg, off: shift(arg.day || DAY) }); await p.goto('http://localhost:' + srv.address().port); assert(await p.isVisible('#dAcc'), 'сначала меню'); if (![T.menu, T.versions, T.password, T.net].includes(f)) await enter(p);
    try { await f(p, n => out && p.screenshot({ path: path.join(out, n + '.png') })); assert.deepEqual(errs, []); console.log('OK', f.name, arg.old ? 'old' : ''); return true } catch (e) { console.error('FAIL', f.name, errs, e.stack.split('\n').slice(0, 6).join('\n')); return false }
  };
  const old1 = { id: 'f1', name: 'Старая', ops: JSON.stringify([{ k: 'pen', c: '#e8452f', w: 30, p: [100, 200, 300, 150, 500, 220] }]), fed: 7, last: 1 };
  const only = process.argv[3]?.split(','), jobs = [], ok = [], heavy = [], run = (f, arg) => !only || only.includes(f.name) ? ([T.room, T.art, T.hidden, T.safes].includes(f) ? heavy : jobs).push(() => go(f, arg)) : 0;
  [run(T.tutorial, {}), run(T.kinds, { old: true, local: { 'my-aquarium-1': DONE } }), run(T.game, { local: { 'my-aquarium-1': DONE } }), run(T.cases, { local: { 'my-aquarium-1': { ...DONE, sh: 350, own: HATS } } }), run(T.dev, { local: { 'my-aquarium-1': DONE } }), run(T.password, { local: { 'my-aquarium-1': { ...DONE, sh: 77, own: ['neptune'], fish: [{ ...old1, id: 'a1', name: 'Моя', hat: 'neptune' }] } } }), run(T.magic, { local: { 'my-aquarium-1': { ...DONE, sh: 500, own: POWER.map(k => 'd-' + k) } } }), run(T.photo, { local: { 'my-aquarium-1': DONE } }), run(T.party, { day: '2026-12-26', local: { 'my-aquarium-1': { ...DONE, day: '2026-12-26' } } }), run(T.levels, { local: { 'my-aquarium-1': DONE } }), run(T.net, { local: { 'my-aquarium-accounts': { cur: '1', list: [{ id: '1', name: 'CataseqYT', c: 0 }] }, 'my-aquarium-1': { ...DONE, cnt: { xp: 300 } } } }), run(T.duo, { local: { 'my-aquarium-1': { ...DONE, cnt: { xp: 300 } } } }), run(T.room, { local: { 'my-aquarium-1': { ...DONE, coins: 400, cnt: { xp: 1350 } } } }), run(T.art, { local: { 'my-aquarium-1': DONE } }), run(T.hidden, { local: { 'my-aquarium-1': { ...DONE, cnt: { xp: 3150 } } } }), run(T.safes, { local: { 'my-aquarium-1': { ...DONE, cnt: { xp: 3150, 'sb-art': 1, 'sb-book': 1, 'sb-tower': 1, 'sb-tank': 1, 'sb-pc': 1 } } } }), run(T.soft, { old: true, local: { 'my-aquarium-1': { ...DONE, cnt: { xp: 1350 } } } }), run(T.power, { local: { 'my-aquarium-1': { ...DONE, own: POWER.map(k => 'd-' + k), fish: POWER.map((t, i) => ({ id: 's' + i, kind: 'shop', t, name: t, hat: '', ops: '[]', fed: 0, last: 0, x: (i * .37) % 1, y: .4 })) } } }), run(T.audio, { local: { 'my-aquarium-1': DONE } }), run(T.versions, { local: { 'my-aquarium-1': { ...DONE, sh: 77, own: ['neptune'], fish: [{ ...old1, id: 'a1', name: 'Моя', hat: 'neptune' }, { ...old1, id: 'a2', kind: 'wear', name: 'Шляпа' }] } } }), run(T.menu, { local: { 'my-aquarium-1': DONE } }), run(T.wear, { local: { 'my-aquarium-1': DONE } }), run(T.live, { local: { 'my-aquarium-1': DONE } }), run(T.shop, { seed: {}, local: { 'my-aquarium-1': { ...DONE, coins: 200, sh: 60 } } }),
    run(T.upgrade, { seed: { 'data/users/me/f1': old1, 'data/users/me/settings': { id: 'settings', scene: 1, gone: '[]', tut: 99 } } })];
  if (heavy.length) jobs.unshift(async () => { let all = true; for (const j of heavy) all = await j() && all; return all }); // 3D-комнаты идут по очереди: без видеокарты их рисует процессор
  await Promise.all(Array.from({ length: Math.min(6, require('os').cpus().length) }, async () => { for (let j; j = jobs.shift();) ok.push(await j()) })); // не больше игр, чем ядер, и не больше шести, иначе компьютер не успевает рисовать
  await b.close(); srv.close(); process.exit(ok.every(Boolean) ? 0 : 1);
})();
