/* Slotly core: scheduling logic. Times are minutes from midnight, dates are YYYY-MM-DD strings. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Core = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var STEP = 15;
  function hhmm(m) { return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); }
  function toMin(s) { var p = String(s).split(':'); return (+p[0]) * 60 + (+p[1]); }
  function dow(dateISO) { var p = dateISO.split('-'); return new Date(Date.UTC(+p[0], +p[1] - 1, +p[2])).getUTCDay(); }
  function byId(list, id) { return list.filter(function (x) { return x.id === id; })[0]; }
  function overlaps(aStart, aLen, bStart, bLen) { return aStart < bStart + bLen && bStart < aStart + aLen; }
  function activeFor(state, staffId, dateISO, ignoreId) {
    return state.appointments.filter(function (a) { return a.staffId === staffId && a.date === dateISO && a.status !== 'cancelled' && a.id !== ignoreId; });
  }
  function conflicts(state, a, ignoreId) {
    var svc = byId(state.services, a.serviceId); if (!svc) return [];
    return activeFor(state, a.staffId, a.date, ignoreId).filter(function (o) { var os = byId(state.services, o.serviceId); return overlaps(a.start, svc.minutes, o.start, os ? os.minutes : 30); });
  }
  /* free start times for a service with a staff member on a date. nowMin applies only if date is today. */
  function slots(state, serviceId, staffId, dateISO, todayISO, nowMin, ignoreId) {
    var svc = byId(state.services, serviceId), st = byId(state.staff, staffId), out = [];
    if (!svc || !st || st.serviceIds.indexOf(serviceId) < 0) return out;
    if (st.days.indexOf(dow(dateISO)) < 0) return out;
    if ((state.closed || []).indexOf(dateISO) >= 0) return out;
    if (dateISO < todayISO) return out;
    var s = toMin(st.start), e = toMin(st.end);
    for (var t = s; t + svc.minutes <= e; t += STEP) {
      if (dateISO === todayISO && t < nowMin) continue;
      if (st.breakStart !== undefined && st.breakStart !== '' && overlaps(t, svc.minutes, toMin(st.breakStart), toMin(st.breakEnd) - toMin(st.breakStart))) continue;
      if (conflicts(state, { serviceId: serviceId, staffId: staffId, date: dateISO, start: t }, ignoreId).length) continue;
      out.push(t);
    }
    return out;
  }
  function validateAppointment(state, a, todayISO, nowMin, ignoreId) {
    var e = {};
    if (!byId(state.services, a.serviceId)) e.serviceId = 'Choose a service.';
    var st = byId(state.staff, a.staffId);
    if (!st) e.staffId = 'Choose a staff member.';
    else if (a.serviceId && st.serviceIds.indexOf(a.serviceId) < 0) e.staffId = st.name + ' does not offer this service.';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(a.date || '')) e.date = 'Pick a date.';
    else if (a.date < todayISO) e.date = 'Date is in the past.';
    if (typeof a.start !== 'number' || isNaN(a.start)) e.start = 'Pick a time slot.';
    if (String(a.customer || '').trim().length < 2) e.customer = 'Customer name needs at least 2 characters.';
    if (a.phone && !/^[+\d][\d\s().-]{5,18}$/.test(a.phone)) e.phone = 'Phone looks invalid.';
    if (!e.serviceId && !e.staffId && !e.date && !e.start) {
      if (slots(state, a.serviceId, a.staffId, a.date, todayISO, nowMin, ignoreId).indexOf(a.start) < 0) e.start = 'That time is not available (closed, outside hours, in the past or already booked).';
    }
    return { ok: Object.keys(e).length === 0, errors: e };
  }
  function validateService(s, list) {
    var e = {};
    if (String(s.name || '').trim().length < 2) e.name = 'Name needs at least 2 characters.';
    if (!(Number(s.minutes) >= 15 && Number(s.minutes) <= 480 && Number(s.minutes) % 15 === 0)) e.minutes = 'Duration must be 15 to 480 minutes in steps of 15.';
    if (!(Number(s.price) >= 0)) e.price = 'Price must be 0 or more.';
    (list || []).forEach(function (x) { if (x.id !== s.id && x.name.toLowerCase() === String(s.name).trim().toLowerCase()) e.name = 'A service with this name exists.'; });
    return { ok: Object.keys(e).length === 0, errors: e };
  }
  function validateStaff(s) {
    var e = {};
    if (String(s.name || '').trim().length < 2) e.name = 'Name needs at least 2 characters.';
    if (!s.days || !s.days.length) e.days = 'Pick at least one working day.';
    if (!s.start || !s.end || toMin(s.end) - toMin(s.start) < 60) e.end = 'Working hours must span at least 1 hour.';
    if (!s.serviceIds || !s.serviceIds.length) e.serviceIds = 'Pick at least one service.';
    return { ok: Object.keys(e).length === 0, errors: e };
  }
  function weekStart(dateISO) { var p = dateISO.split('-'), d = new Date(Date.UTC(+p[0], +p[1] - 1, +p[2])); var off = (d.getUTCDay() + 6) % 7; d.setUTCDate(d.getUTCDate() - off); return d.toISOString().slice(0, 10); }
  function addDaysISO(dateISO, n) { var p = dateISO.split('-'), d = new Date(Date.UTC(+p[0], +p[1] - 1, +p[2])); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
  function stats(state) {
    var s = { booked: 0, done: 0, cancelled: 0, revenue: 0, byService: {}, noShowRate: 0 };
    state.appointments.forEach(function (a) {
      var svc = byId(state.services, a.serviceId); s[a.status]++;
      if (a.status !== 'cancelled' && svc) { s.byService[svc.name] = (s.byService[svc.name] || 0) + 1; if (a.status === 'done') s.revenue += Number(svc.price); }
    });
    var total = s.booked + s.done + s.cancelled; s.noShowRate = total ? Math.round(s.cancelled / total * 100) : 0;
    return s;
  }
  function icsEscape(t) { return String(t).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n'); }
  function toICS(state, nowStamp) {
    var L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Slotly//EN', 'CALSCALE:GREGORIAN'];
    state.appointments.filter(function (a) { return a.status !== 'cancelled'; }).forEach(function (a) {
      var svc = byId(state.services, a.serviceId), st = byId(state.staff, a.staffId), d = a.date.replace(/-/g, '');
      var f = function (m) { return d + 'T' + String(Math.floor(m / 60)).padStart(2, '0') + String(m % 60).padStart(2, '0') + '00'; };
      L.push('BEGIN:VEVENT', 'UID:' + a.id + '@slotly', 'DTSTAMP:' + nowStamp, 'DTSTART:' + f(a.start), 'DTEND:' + f(a.start + (svc ? svc.minutes : 30)),
        'SUMMARY:' + icsEscape((svc ? svc.name : 'Appointment') + ' - ' + a.customer), 'DESCRIPTION:' + icsEscape('With ' + (st ? st.name : '') + (a.notes ? '. ' + a.notes : '')), 'END:VEVENT');
    });
    L.push('END:VCALENDAR'); return L.join('\r\n');
  }
  function toRows(state) {
    return [['date', 'start', 'end', 'service', 'staff', 'customer', 'phone', 'status']].concat(state.appointments.slice().sort(function (a, b) { return (a.date + hhmm(a.start)) < (b.date + hhmm(b.start)) ? -1 : 1; }).map(function (a) {
      var svc = byId(state.services, a.serviceId), st = byId(state.staff, a.staffId);
      return [a.date, hhmm(a.start), hhmm(a.start + (svc ? svc.minutes : 30)), svc ? svc.name : '', st ? st.name : '', a.customer, a.phone || '', a.status];
    }));
  }
  function seed(todayISO) {
    var services = [{ id: 's1', name: 'Consultation', minutes: 30, price: 40 }, { id: 's2', name: 'Deep tissue massage', minutes: 60, price: 90 }, { id: 's3', name: 'Full treatment', minutes: 90, price: 140 }];
    var staff = [
      { id: 'p1', name: 'Dr. Amal', days: [1, 2, 3, 4, 5], start: '09:00', end: '17:00', breakStart: '12:00', breakEnd: '13:00', serviceIds: ['s1', 's2', 's3'] },
      { id: 'p2', name: 'Youssef', days: [1, 3, 5, 6], start: '10:00', end: '18:00', breakStart: '', breakEnd: '', serviceIds: ['s2', 's3'] }];
    var ws = weekStart(todayISO), ap = function (n, svc, st, day, start, who, status) { return { id: 'a' + n, serviceId: svc, staffId: st, date: addDaysISO(ws, day), start: toMin(start), customer: who, phone: '+212 600 000 0' + n + '0', notes: '', status: status || 'booked' }; };
    return { services: services, staff: staff, closed: [], appointments: [ap(1, 's1', 'p1', 0, '09:30', 'Salma B.'), ap(2, 's2', 'p2', 2, '11:00', 'Karim T.'), ap(3, 's3', 'p1', 2, '14:00', 'Nadia O.'), ap(4, 's1', 'p1', 3, '10:00', 'Hamza L.'), ap(5, 's2', 'p2', 4, '15:00', 'Imane R.'), ap(6, 's1', 'p1', 1, '15:30', 'Omar Z.', 'cancelled')] };
  }
  function importBackup(json) {
    var d; try { d = JSON.parse(json); } catch (e) { throw new Error('File is not valid JSON.'); }
    if (!d || !Array.isArray(d.services) || !Array.isArray(d.staff) || !Array.isArray(d.appointments)) throw new Error('Backup must contain services, staff and appointments.');
    d.services.forEach(function (s, i) { if (typeof s.id !== 'string' || !validateService(s).ok) throw new Error('Service ' + (i + 1) + ' is invalid.'); });
    d.staff.forEach(function (s, i) { if (typeof s.id !== 'string' || !validateStaff(s).ok) throw new Error('Staff member ' + (i + 1) + ' is invalid.'); });
    d.appointments.forEach(function (a, i) { if (typeof a.id !== 'string' || !byId(d.services, a.serviceId) || !byId(d.staff, a.staffId) || typeof a.start !== 'number' || ['booked', 'done', 'cancelled'].indexOf(a.status) < 0) throw new Error('Appointment ' + (i + 1) + ' is invalid.'); });
    d.closed = Array.isArray(d.closed) ? d.closed.filter(function (x) { return /^\d{4}-\d{2}-\d{2}$/.test(x); }) : [];
    return d;
  }
  return { STEP: STEP, hhmm: hhmm, toMin: toMin, dow: dow, byId: byId, overlaps: overlaps, conflicts: conflicts, slots: slots, validateAppointment: validateAppointment, validateService: validateService, validateStaff: validateStaff, weekStart: weekStart, addDaysISO: addDaysISO, stats: stats, toICS: toICS, toRows: toRows, seed: seed, importBackup: importBackup };
});
