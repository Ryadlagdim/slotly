// Browser flow test. usage: node tests/e2e.js URL [screenshotDir]
const puppeteer = require('puppeteer-core'); const assert = require('assert');
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const url = process.argv[2] || 'http://localhost:8103/', shots = process.argv[3];
  const b = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const p = await b.newPage(); await p.setViewport({ width: 1280, height: 900 });
  const errs = []; p.on('console', m => { if (['error', 'warning'].includes(m.type())) errs.push(m.text()); }); p.on('pageerror', e => errs.push(String(e))); p.on('dialog', d => d.accept());
  const nav = t => p.evaluate(t => [...document.querySelectorAll('nav button')].find(b => b.textContent === t).click(), t).then(() => sleep(150));
  const dbtn = t => p.evaluate(t => [...document.querySelectorAll('dialog button')].find(b => b.textContent === t).click(), t).then(() => sleep(150));
  await p.goto(url, { waitUntil: 'networkidle0' });
  if (shots) await p.screenshot({ path: shots + '/calendar.png' });
  const nextMon = await p.evaluate(() => Core.addDaysISO(Core.weekStart(C.iso(new Date())), 7)); // a Monday, Dr. Amal works
  const appts = () => p.$$eval('.appt:not(.cancelled)', a => a.length);
  await p.evaluate(d => { document.getElementById('newBtn').click(); }, nextMon); await sleep(150);
  // validation without picking a slot
  await dbtn('Confirm booking'); assert.ok((await p.$$eval('dialog .err', e => e.map(x => x.textContent).filter(Boolean))).length >= 2, 'validation errors (slot + customer)');
  await p.$eval('dialog input[aria-label=Date]', (e, d) => { e.value = d; e.dispatchEvent(new Event('change')); }, nextMon); await sleep(100);
  await p.select('dialog select[aria-label=Service]', 's1'); await sleep(100);
  const slotsBefore = await p.$$eval('dialog .slot', s => s.map(x => x.textContent));
  assert.ok(slotsBefore.includes('09:00') && !slotsBefore.includes('12:00') && !slotsBefore.includes('12:15'), 'break hides 12:00 slots');
  await p.evaluate(() => [...document.querySelectorAll('dialog .slot')].find(s => s.textContent === '09:00').click()); await sleep(100);
  await p.type('dialog input[aria-label="Customer name"]', '<script>x</script> Eve'); await p.type('dialog input[aria-label=Phone]', '12'); await dbtn('Confirm booking');
  assert.ok((await p.$eval('dialog', d => d.textContent)).includes('Phone looks invalid'), 'phone validation');
  await p.$eval('dialog input[aria-label=Phone]', e => e.value = ''); await p.type('dialog input[aria-label=Phone]', '+212 600 123 456'); await dbtn('Confirm booking');
  assert.ok(await p.$eval('#toasts', t => t.textContent.includes('Booked')), 'booked toast');
  assert.ok((await p.$eval('#view', v => v.textContent)).includes('<script>x</script> Eve'), 'name rendered as text');
  assert.strictEqual(await p.$$eval('#view script', s => s.length), 0);
  // slot now taken
  await p.click('#newBtn'); await sleep(100);
  await p.$eval('dialog input[aria-label=Date]', (e, d) => { e.value = d; e.dispatchEvent(new Event('change')); }, nextMon); await sleep(100);
  await p.select('dialog select[aria-label=Service]', 's1'); await sleep(100);
  const after = await p.$$eval('dialog .slot', s => s.map(x => x.textContent));
  assert.ok(!after.includes('09:00') && !after.includes('09:15') && after.includes('09:30'), 'booked slot and overlap removed');
  await dbtn('Cancel');
  // cancel booking frees slot
  await p.evaluate(() => [...document.querySelectorAll('.appt')].find(a => a.textContent.includes('Eve')).click()); await sleep(100); await dbtn('Cancel booking');
  await p.click('#newBtn'); await sleep(100);
  await p.$eval('dialog input[aria-label=Date]', (e, d) => { e.value = d; e.dispatchEvent(new Event('change')); }, nextMon); await sleep(100);
  await p.select('dialog select[aria-label=Service]', 's1'); await sleep(100);
  assert.ok((await p.$$eval('dialog .slot', s => s.map(x => x.textContent))).includes('09:00'), 'cancel frees slot'); await dbtn('Cancel');
  // closed day removes slots
  await nav('Team'); await p.$eval('input[aria-label="Closed date"]', (e, d) => e.value = d, nextMon); await p.evaluate(() => [...document.querySelectorAll('button')].find(b => b.textContent === 'Close this day').click()); await sleep(150);
  assert.ok((await p.$eval('#view', v => v.textContent)).includes(nextMon), 'closed day listed');
  assert.strictEqual(await p.evaluate((d) => Core.slots(JSON.parse(localStorage.getItem('slotly.v1')), 's1', 'p1', d, C.iso(new Date()), 0).length, nextMon), 0, 'no slots on closed day');
  // services: validation + CRUD
  await nav('Services'); await p.evaluate(() => [...document.querySelectorAll('button')].find(b => b.textContent === '+ New service').click()); await sleep(100);
  await p.type('dialog input[aria-label="Service name"]', 'Consultation'); await dbtn('Save'); assert.ok((await p.$eval('dialog', d => d.textContent)).includes('exists'), 'duplicate service');
  await p.$eval('dialog input[aria-label="Service name"]', e => e.value = ''); await p.type('dialog input[aria-label="Service name"]', 'Quick check'); await p.$eval('dialog input[aria-label="Duration minutes"]', e => e.value = '40'); await dbtn('Save');
  assert.ok((await p.$eval('dialog', d => d.textContent)).includes('steps of 15'), 'duration validation');
  await p.$eval('dialog input[aria-label="Duration minutes"]', e => e.value = '45'); await dbtn('Save'); assert.strictEqual(await p.$$eval('tbody tr', r => r.length), 4, 'service created');
  // ICS and persistence
  const ics = await p.evaluate(() => Core.toICS(JSON.parse(localStorage.getItem('slotly.v1')), '20261206T000000Z')); assert.ok(ics.includes('BEGIN:VEVENT') && ics.includes('END:VCALENDAR'), 'ics');
  await p.reload({ waitUntil: 'networkidle0' }); await nav('Services'); assert.strictEqual(await p.$$eval('tbody tr', r => r.length), 4, 'persisted');
  await nav('Calendar'); if (shots) { await p.setViewport({ width: 375, height: 800 }); await sleep(200); await p.screenshot({ path: shots + '/mobile.png' }); }
  assert.deepStrictEqual(errs, [], 'no console errors/warnings');
  await b.close(); console.log('E2E OK');
})().catch(e => { console.error('E2E FAIL', e.message); process.exit(1); });
