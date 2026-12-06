const test = require('node:test'); const assert = require('node:assert'); const K = require('../js/core.js');
const TODAY = '2026-12-07'; // a Monday
const S = () => ({ services: [{ id: 's1', name: 'Cut', minutes: 30, price: 20 }, { id: 's2', name: 'Long', minutes: 60, price: 50 }],
  staff: [{ id: 'p1', name: 'Amal', days: [1, 2, 3], start: '09:00', end: '12:00', breakStart: '10:30', breakEnd: '11:00', serviceIds: ['s1', 's2'] }],
  closed: ['2026-12-09'], appointments: [{ id: 'a1', serviceId: 's1', staffId: 'p1', date: '2026-12-08', start: 540, customer: 'Bob', status: 'booked' }] });
test('weekday helper (2026-12-07 is Monday)', () => { assert.strictEqual(K.dow('2026-12-07'), 1); assert.strictEqual(K.weekStart('2026-12-10'), '2026-12-07'); assert.strictEqual(K.addDaysISO('2026-12-31', 1), '2027-01-01'); });
test('slots respect hours, break and step', () => {
  const s = K.slots(S(), 's1', 'p1', '2026-12-07', TODAY, 0).map(K.hhmm);
  assert.deepStrictEqual(s, ['09:00', '09:15', '09:30', '09:45', '10:00', '11:00', '11:15', '11:30']);
});
test('slots exclude booked appointment overlaps', () => {
  const s = K.slots(S(), 's2', 'p1', '2026-12-08', TODAY, 0).map(K.hhmm);
  assert.ok(!s.includes('09:00') && !s.includes('09:15') && s.length === 0 || !s.includes('09:00'));
  assert.ok(K.slots(S(), 's1', 'p1', '2026-12-08', TODAY, 0).map(K.hhmm).indexOf('09:30') >= 0, 'right after the booking is free');
  assert.ok(K.slots(S(), 's1', 'p1', '2026-12-08', TODAY, 0).map(K.hhmm).indexOf('09:15') < 0, '09:15 overlaps 09:00-09:30');
});
test('no slots on non-working day, closed day, or the past', () => {
  assert.strictEqual(K.slots(S(), 's1', 'p1', '2026-12-10', TODAY, 0).length, 0);
  assert.strictEqual(K.slots(S(), 's1', 'p1', '2026-12-09', TODAY, 0).length, 0);
  assert.strictEqual(K.slots(S(), 's1', 'p1', '2026-12-01', TODAY, 0).length, 0);
});
test('today hides slots before now', () => {
  const s = K.slots(S(), 's1', 'p1', TODAY, TODAY, 601).map(K.hhmm); assert.strictEqual(s[0], '11:00');
});
test('cancelled appointments free the slot; ignoreId allows reschedule', () => {
  const st = S(); st.appointments[0].status = 'cancelled';
  assert.ok(K.slots(st, 's1', 'p1', '2026-12-08', TODAY, 0).map(K.hhmm).includes('09:00'));
  const st2 = S(); assert.ok(K.slots(st2, 's1', 'p1', '2026-12-08', TODAY, 0, 'a1').map(K.hhmm).includes('09:00'));
});
test('conflict detection', () => {
  assert.strictEqual(K.conflicts(S(), { serviceId: 's2', staffId: 'p1', date: '2026-12-08', start: 510 }).length, 1);
  assert.strictEqual(K.conflicts(S(), { serviceId: 's1', staffId: 'p1', date: '2026-12-08', start: 570 }).length, 0);
});
test('appointment validation', () => {
  const ok = { serviceId: 's1', staffId: 'p1', date: '2026-12-07', start: 540, customer: 'Eve', phone: '+212 600 111 222' };
  assert.ok(K.validateAppointment(S(), ok, TODAY, 0).ok);
  assert.ok(K.validateAppointment(S(), { ...ok, customer: 'E' }, TODAY, 0).errors.customer);
  assert.ok(K.validateAppointment(S(), { ...ok, phone: 'abc' }, TODAY, 0).errors.phone);
  assert.ok(K.validateAppointment(S(), { ...ok, date: '2026-12-01' }, TODAY, 0).errors.date);
  assert.match(K.validateAppointment(S(), { ...ok, date: '2026-12-08' }, TODAY, 0).errors.start, /not available/);
  assert.ok(K.validateAppointment(S(), { ...ok, serviceId: 'zz' }, TODAY, 0).errors.serviceId);
});
test('service and staff validation', () => {
  assert.ok(K.validateService({ id: 'x', name: 'Ab', minutes: 45, price: 0 }, []).ok);
  assert.ok(K.validateService({ id: 'x', name: 'Ab', minutes: 40, price: 0 }, []).errors.minutes);
  assert.ok(K.validateService({ id: 'x', name: 'cut', minutes: 30, price: 1 }, S().services).errors.name);
  assert.ok(K.validateStaff({ name: 'Al', days: [], start: '09:00', end: '09:30', serviceIds: [] }).errors.days);
});
test('stats', () => { const s = K.stats(K.seed(TODAY)); assert.strictEqual(s.cancelled, 1); assert.strictEqual(s.booked, 5); assert.strictEqual(s.noShowRate, 17); });
test('ICS has events, escapes text, skips cancelled', () => {
  const st = K.seed(TODAY); st.appointments[0].customer = 'A, B; C'; const ics = K.toICS(st, '20261207T000000Z');
  assert.strictEqual((ics.match(/BEGIN:VEVENT/g) || []).length, 5); assert.ok(ics.includes('A\\, B\\; C')); assert.ok(ics.startsWith('BEGIN:VCALENDAR')); assert.ok(/DTSTART:\d{8}T\d{6}/.test(ics));
});
test('seed is internally conflict free', () => { const st = K.seed(TODAY); st.appointments.filter(a => a.status !== 'cancelled').forEach(a => assert.strictEqual(K.conflicts(st, a, a.id).length, 0)); });
test('CSV rows and backup import', () => {
  const st = K.seed(TODAY); assert.strictEqual(K.toRows(st).length, 7);
  assert.strictEqual(K.importBackup(JSON.stringify(st)).appointments.length, 6);
  assert.throws(() => K.importBackup('x'), /valid JSON/); assert.throws(() => K.importBackup('{"services":[],"staff":[],"appointments":[{"id":"q"}]}'), /Appointment 1/);
});
