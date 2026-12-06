(function () {
  'use strict';
  var h = C.h, $ = Core, KEY = 'slotly.v1', today = C.iso(new Date());
  function nowMin() { var d = new Date(); return d.getHours() * 60 + d.getMinutes(); }
  var state = C.load(KEY, function () { return $.seed(today); });
  var ui = { view: 'calendar', week: $.weekStart(today) };
  var viewEl = document.getElementById('view'), dlg = document.getElementById('dlg');
  var DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  function persist() { if (!C.save(KEY, state)) C.toast('Could not save (storage blocked).', 'bad'); }
  function svc(id) { return $.byId(state.services, id); } function stf(id) { return $.byId(state.staff, id); }
  function nav() { var n = C.clear(document.getElementById('nav')); [['calendar', 'Calendar'], ['services', 'Services'], ['team', 'Team'], ['data', 'Data']].forEach(function (v) { n.appendChild(h('button', { text: v[1], 'aria-current': ui.view === v[0] ? 'page' : null, onclick: function () { ui.view = v[0]; render(); } })); }); }
  function errSlot(k) { return h('div', { class: 'err', dataset: { err: k } }); }
  function setErrs(root, errs) { root.querySelectorAll('.err').forEach(function (n) { n.textContent = ''; }); Object.keys(errs).forEach(function (k) { var n = root.querySelector('[data-err=' + k + ']'); if (n) n.textContent = errs[k]; }); }
  function calendar() {
    var s = $.stats(state), end = $.addDaysISO(ui.week, 6);
    viewEl.appendChild(h('div', { class: 'grid' },
      h('div', { class: 'panel' }, h('h2', { text: 'Upcoming' }), h('div', { class: 'kpi', text: String(s.booked) })),
      h('div', { class: 'panel' }, h('h2', { text: 'Completed' }), h('div', { class: 'kpi', text: String(s.done) })),
      h('div', { class: 'panel' }, h('h2', { text: 'Cancel rate' }), h('div', { class: 'kpi', text: s.noShowRate + '%' })),
      h('div', { class: 'panel' }, h('h2', { text: 'Revenue (completed)' }), h('div', { class: 'kpi', text: C.money(s.revenue) }))));
    viewEl.appendChild(h('div', { class: 'bar' }, h('button', { class: 'btn', text: '‹ Prev', onclick: function () { ui.week = $.addDaysISO(ui.week, -7); render(); } }), h('b', { id: 'weekLabel', text: ui.week + ' to ' + end }), h('button', { class: 'btn', text: 'Next ›', onclick: function () { ui.week = $.addDaysISO(ui.week, 7); render(); } }), h('button', { class: 'btn', text: 'This week', onclick: function () { ui.week = $.weekStart(today); render(); } }), h('button', { class: 'btn', text: 'Print', onclick: function () { window.print(); } })));
    var wk = h('div', { class: 'week' });
    for (var i = 0; i < 7; i++) {
      var d = $.addDaysISO(ui.week, i), closed = state.closed.indexOf(d) >= 0;
      var list = state.appointments.filter(function (a) { return a.date === d; }).sort(function (a, b) { return a.start - b.start; });
      wk.appendChild(h('section', { class: 'day' + (d === today ? ' today' : '') + (closed ? ' off' : ''), 'aria-label': d },
        h('h3', {}, h('b', { text: DAYS[$.dow(d)] + ' ' + d.slice(8) }), h('span', { text: closed ? 'Closed' : list.filter(function (a) { return a.status !== 'cancelled'; }).length + ' booked' })),
        list.length ? list.map(function (a) { var sv = svc(a.serviceId), st = stf(a.staffId);
          return h('button', { class: 'appt ' + a.status, dataset: { id: a.id }, onclick: function () { openDetail(a.id); } }, h('b', { text: $.hhmm(a.start) + ' ' + a.customer }), h('small', { text: (sv ? sv.name : '?') + ' · ' + (st ? st.name : '?') })); }) : h('div', { class: 'empty', text: closed ? 'Day off' : 'Free' })));
    }
    viewEl.appendChild(wk);
  }
  function services() {
    viewEl.appendChild(h('div', { class: 'bar' }, h('button', { class: 'btn primary', text: '+ New service', onclick: function () { openService(null); } })));
    viewEl.appendChild(h('div', { class: 'panel tablewrap' }, h('table', {}, h('thead', {}, h('tr', {}, ['Service', 'Duration', 'Price', 'Upcoming', ''].map(function (x) { return h('th', { text: x }); }))),
      h('tbody', {}, state.services.map(function (s) { var n = state.appointments.filter(function (a) { return a.serviceId === s.id && a.status === 'booked'; }).length;
        return h('tr', {}, h('td', { text: s.name }), h('td', { text: s.minutes + ' min' }), h('td', { text: C.money(s.price) }), h('td', { text: String(n) }), h('td', {}, h('button', { class: 'btn sm', text: 'Edit', onclick: function () { openService(s.id); } }))); })))));
  }
  function team() {
    viewEl.appendChild(h('div', { class: 'bar' }, h('button', { class: 'btn primary', text: '+ New staff member', onclick: function () { openStaff(null); } })));
    viewEl.appendChild(h('div', { class: 'panel tablewrap' }, h('table', {}, h('thead', {}, h('tr', {}, ['Name', 'Days', 'Hours', 'Services', ''].map(function (x) { return h('th', { text: x }); }))),
      h('tbody', {}, state.staff.map(function (s) { return h('tr', {}, h('td', { text: s.name }), h('td', { text: s.days.map(function (d) { return DAYS[d]; }).join(' ') }), h('td', { text: s.start + ' to ' + s.end + (s.breakStart ? ' (break ' + s.breakStart + '-' + s.breakEnd + ')' : '') }), h('td', { text: s.serviceIds.map(function (i) { var v = svc(i); return v ? v.name : ''; }).join(', ') }), h('td', {}, h('button', { class: 'btn sm', text: 'Edit', onclick: function () { openStaff(s.id); } }))); })))));
    var inp = h('input', { type: 'date', 'aria-label': 'Closed date', min: today }), err = h('div', { class: 'err' });
    viewEl.appendChild(h('div', { class: 'panel' }, h('h2', { text: 'Closed days' }), h('div', { class: 'bar' }, inp, h('button', { class: 'btn', text: 'Close this day', onclick: function () {
      if (!inp.value) { err.textContent = 'Pick a date.'; return; } if (state.closed.indexOf(inp.value) >= 0) { err.textContent = 'Already closed.'; return; }
      var n = state.appointments.filter(function (a) { return a.date === inp.value && a.status === 'booked'; }).length; if (n && !confirm(n + ' booked appointment(s) fall on this day. Close anyway? They stay on the calendar so you can reschedule them.')) return;
      state.closed.push(inp.value); state.closed.sort(); persist(); render(); } })), err,
      state.closed.length ? h('div', {}, state.closed.map(function (d, i) { return h('span', { class: 'chip' }, d + ' ', h('button', { class: 'btn sm', 'aria-label': 'Reopen ' + d, text: '×', onclick: function () { state.closed.splice(i, 1); persist(); render(); } })); })) : h('div', { class: 'empty', text: 'No closed days.' })));
  }
  function data() {
    var file = h('input', { type: 'file', accept: '.json,application/json', 'aria-label': 'Restore backup', onchange: function (e) { var f = e.target.files[0]; if (!f) return; var r = new FileReader(); r.onload = function () { try { state = $.importBackup(String(r.result)); persist(); render(); C.toast('Backup restored'); } catch (x) { C.toast(x.message, 'bad'); } }; r.readAsText(f); } });
    viewEl.appendChild(h('div', { class: 'panel' }, h('h2', { text: 'Export and backup' }), h('div', { class: 'bar' },
      h('button', { class: 'btn', text: 'Export CSV', onclick: function () { C.download('appointments.csv', C.toCSV($.toRows(state)), 'text/csv'); } }),
      h('button', { class: 'btn', text: 'Export calendar (.ics)', onclick: function () { C.download('slotly.ics', $.toICS(state, new Date().toISOString().replace(/[-:]|\.\d+/g, '')), 'text/calendar'); } }),
      h('button', { class: 'btn', text: 'JSON backup', onclick: function () { C.download('slotly-backup.json', JSON.stringify(state, null, 2), 'application/json'); } })),
      h('label', { text: 'Restore from JSON backup' }), file,
      h('div', { class: 'bar', style: 'margin-top:16px' }, h('button', { class: 'btn danger', text: 'Reset demo data', onclick: function () { if (confirm('Replace all data with the demo set?')) { state = $.seed(today); persist(); render(); } } }))));
    var s = $.stats(state), keys = Object.keys(s.byService);
    viewEl.appendChild(h('div', { class: 'panel' }, h('h2', { text: 'Bookings per service' }), keys.length ? keys.map(function (k) { return h('div', { text: k + ': ' + s.byService[k] }); }) : h('div', { class: 'empty', text: 'No bookings yet.' })));
  }
  function openBook(existingId, preset) {
    var ex = existingId ? $.byId(state.appointments, existingId) : null;
    var a = ex ? Object.assign({}, ex) : Object.assign({ id: C.uid('a'), serviceId: state.services[0] ? state.services[0].id : '', staffId: '', date: today, start: NaN, customer: '', phone: '', notes: '', status: 'booked' }, preset || {});
    var sSel = h('select', { 'aria-label': 'Service' }, state.services.map(function (s) { return h('option', { value: s.id, text: s.name + ' (' + s.minutes + ' min)', selected: s.id === a.serviceId }); }));
    var pSel = h('select', { 'aria-label': 'Staff member' }), dIn = h('input', { type: 'date', value: a.date, min: today, 'aria-label': 'Date' });
    var cIn = h('input', { value: a.customer, 'aria-label': 'Customer name' }), phIn = h('input', { value: a.phone, 'aria-label': 'Phone', type: 'tel' }), nIn = h('textarea', { 'aria-label': 'Notes' }); nIn.value = a.notes || '';
    var slotBox = h('div', { class: 'slots', role: 'group', 'aria-label': 'Available times' });
    function fillStaff() { C.clear(pSel); var ok = state.staff.filter(function (s) { return s.serviceIds.indexOf(sSel.value) >= 0; }); if (!ok.length) pSel.appendChild(h('option', { value: '', text: 'No staff offers this service' })); ok.forEach(function (s) { pSel.appendChild(h('option', { value: s.id, text: s.name, selected: s.id === a.staffId })); }); a.staffId = pSel.value; }
    function drawSlots() {
      a.serviceId = sSel.value; a.staffId = pSel.value; a.date = dIn.value; C.clear(slotBox);
      var list = a.date ? $.slots(state, a.serviceId, a.staffId, a.date, today, nowMin(), ex ? ex.id : null) : [];
      if (!list.length) { slotBox.appendChild(h('div', { class: 'empty', text: 'No free times for this choice. Try another day or staff member.' })); a.start = NaN; return; }
      if (list.indexOf(a.start) < 0) a.start = NaN;
      list.forEach(function (t) { slotBox.appendChild(h('button', { type: 'button', class: 'slot', text: $.hhmm(t), 'aria-pressed': t === a.start ? 'true' : 'false', onclick: function () { a.start = t; drawSlots(); } })); });
    }
    fillStaff(); drawSlots();
    sSel.addEventListener('change', function () { a.serviceId = sSel.value; a.staffId = ''; fillStaff(); drawSlots(); }); pSel.addEventListener('change', drawSlots); dIn.addEventListener('change', drawSlots);
    var form = h('form', { novalidate: true }, h('div', { class: 'dlg' }, h('h2', { text: ex ? 'Edit booking' : 'New booking' }),
      h('label', { text: 'Service' }), sSel, errSlot('serviceId'), h('div', { class: 'row2' }, h('div', {}, h('label', { text: 'Staff' }), pSel, errSlot('staffId')), h('div', {}, h('label', { text: 'Date' }), dIn, errSlot('date'))),
      h('label', { text: 'Time' }), slotBox, errSlot('start'),
      h('div', { class: 'row2' }, h('div', {}, h('label', { text: 'Customer' }), cIn, errSlot('customer')), h('div', {}, h('label', { text: 'Phone (optional)' }), phIn, errSlot('phone'))),
      h('label', { text: 'Notes' }), nIn,
      h('div', { class: 'actions' }, h('button', { type: 'button', class: 'btn', text: 'Cancel', onclick: function () { dlg.close(); } }), h('button', { type: 'submit', class: 'btn primary', text: ex ? 'Save changes' : 'Confirm booking' }))));
    form.addEventListener('submit', function (e) {
      e.preventDefault(); a.customer = cIn.value.trim(); a.phone = phIn.value.trim(); a.notes = nIn.value.trim();
      var r = $.validateAppointment(state, a, today, nowMin(), ex ? ex.id : null); setErrs(form, r.errors); if (!r.ok) return;
      if (ex) Object.assign(ex, a); else state.appointments.push(a);
      if (a.date < ui.week || a.date > $.addDaysISO(ui.week, 6)) ui.week = $.weekStart(a.date);
      persist(); dlg.close(); ui.view = 'calendar'; render(); C.toast(ex ? 'Booking updated' : 'Booked for ' + a.date + ' at ' + $.hhmm(a.start));
    });
    C.clear(dlg).appendChild(form); if (!dlg.open) dlg.showModal(); cIn.focus();
  }
  function openDetail(id) {
    var a = $.byId(state.appointments, id), sv = svc(a.serviceId), st = stf(a.staffId);
    function setStatus(s) { a.status = s; persist(); dlg.close(); render(); C.toast('Marked ' + s); }
    var body = h('div', { class: 'dlg' }, h('h2', { text: a.customer }), h('p', { text: (sv ? sv.name : '?') + ' with ' + (st ? st.name : '?') }), h('p', { text: a.date + ' · ' + $.hhmm(a.start) + ' to ' + $.hhmm(a.start + (sv ? sv.minutes : 30)) }), a.phone ? h('p', { text: 'Phone: ' + a.phone }) : null, a.notes ? h('p', { text: a.notes }) : null, h('span', { class: 'chip', text: a.status }),
      h('div', { class: 'actions' },
        h('button', { class: 'btn danger', text: 'Delete', onclick: function () { if (confirm('Delete this booking?')) { state.appointments = state.appointments.filter(function (x) { return x.id !== id; }); persist(); dlg.close(); render(); } } }),
        a.status === 'booked' ? h('button', { class: 'btn', text: 'Cancel booking', onclick: function () { setStatus('cancelled'); } }) : null,
        a.status === 'booked' ? h('button', { class: 'btn', text: 'Mark done', onclick: function () { setStatus('done'); } }) : null,
        a.status === 'cancelled' ? h('button', { class: 'btn', text: 'Restore', onclick: function () { var r = $.conflicts(state, a, a.id); if (r.length) { C.toast('Slot was taken meanwhile. Use Reschedule.', 'bad'); return; } setStatus('booked'); } }) : null,
        h('button', { class: 'btn', text: 'Reschedule', onclick: function () { openBook(id); } }), h('button', { class: 'btn', text: 'Close', onclick: function () { dlg.close(); } })));
    C.clear(dlg).appendChild(body); dlg.showModal();
  }
  function openService(id) {
    var s = id ? svc(id) : { id: C.uid('s'), name: '', minutes: 30, price: 0 }, isNew = !id;
    var n = h('input', { value: s.name, 'aria-label': 'Service name' }), m = h('input', { type: 'number', step: 15, min: 15, value: s.minutes, 'aria-label': 'Duration minutes' }), p = h('input', { type: 'number', step: '0.01', min: 0, value: s.price, 'aria-label': 'Price' });
    var form = h('form', { novalidate: true }, h('div', { class: 'dlg' }, h('h2', { text: isNew ? 'New service' : 'Edit service' }), h('label', { text: 'Name' }), n, errSlot('name'), h('div', { class: 'row2' }, h('div', {}, h('label', { text: 'Duration (min)' }), m, errSlot('minutes')), h('div', {}, h('label', { text: 'Price' }), p, errSlot('price'))),
      h('div', { class: 'actions' }, !isNew && h('button', { type: 'button', class: 'btn danger', text: 'Delete', onclick: function () { if (state.appointments.some(function (a) { return a.serviceId === id; })) { C.toast('Service has appointments. Delete those first.', 'bad'); return; } state.services = state.services.filter(function (x) { return x.id !== id; }); state.staff.forEach(function (t) { t.serviceIds = t.serviceIds.filter(function (x) { return x !== id; }); }); persist(); dlg.close(); render(); } }), h('button', { type: 'button', class: 'btn', text: 'Cancel', onclick: function () { dlg.close(); } }), h('button', { type: 'submit', class: 'btn primary', text: 'Save' }))));
    form.addEventListener('submit', function (e) { e.preventDefault(); var v = { id: s.id, name: n.value.trim(), minutes: Number(m.value), price: Number(p.value) }, r = $.validateService(v, state.services); setErrs(form, r.errors); if (!r.ok) return; if (isNew) state.services.push(v); else Object.assign(s, v); persist(); dlg.close(); render(); C.toast('Service saved'); });
    C.clear(dlg).appendChild(form); dlg.showModal(); n.focus();
  }
  function openStaff(id) {
    var s = id ? stf(id) : { id: C.uid('p'), name: '', days: [1, 2, 3, 4, 5], start: '09:00', end: '17:00', breakStart: '', breakEnd: '', serviceIds: [] }, isNew = !id;
    var n = h('input', { value: s.name, 'aria-label': 'Staff name' }), st = h('input', { type: 'time', value: s.start, 'aria-label': 'Start time' }), en = h('input', { type: 'time', value: s.end, 'aria-label': 'End time' }), bs = h('input', { type: 'time', value: s.breakStart, 'aria-label': 'Break start' }), be = h('input', { type: 'time', value: s.breakEnd, 'aria-label': 'Break end' });
    var days = DAYS.map(function (d, i) { return h('label', {}, h('input', { type: 'checkbox', checked: s.days.indexOf(i) >= 0, dataset: { v: i } }), d); });
    var svs = state.services.map(function (x) { return h('label', {}, h('input', { type: 'checkbox', checked: s.serviceIds.indexOf(x.id) >= 0, dataset: { v: x.id } }), x.name); });
    var form = h('form', { novalidate: true }, h('div', { class: 'dlg' }, h('h2', { text: isNew ? 'New staff member' : 'Edit staff member' }), h('label', { text: 'Name' }), n, errSlot('name'),
      h('label', { text: 'Working days' }), h('div', { class: 'days' }, days), errSlot('days'),
      h('div', { class: 'row2' }, h('div', {}, h('label', { text: 'Starts' }), st), h('div', {}, h('label', { text: 'Ends' }), en)), errSlot('end'),
      h('div', { class: 'row2' }, h('div', {}, h('label', { text: 'Break from (optional)' }), bs), h('div', {}, h('label', { text: 'Break to' }), be)),
      h('label', { text: 'Services offered' }), h('div', { class: 'days' }, svs), errSlot('serviceIds'),
      h('div', { class: 'actions' }, !isNew && h('button', { type: 'button', class: 'btn danger', text: 'Delete', onclick: function () { if (state.appointments.some(function (a) { return a.staffId === id; })) { C.toast('Staff member has appointments. Delete those first.', 'bad'); return; } state.staff = state.staff.filter(function (x) { return x.id !== id; }); persist(); dlg.close(); render(); } }), h('button', { type: 'button', class: 'btn', text: 'Cancel', onclick: function () { dlg.close(); } }), h('button', { type: 'submit', class: 'btn primary', text: 'Save' }))));
    form.addEventListener('submit', function (e) {
      e.preventDefault(); var v = { id: s.id, name: n.value.trim(), start: st.value, end: en.value, breakStart: bs.value && be.value ? bs.value : '', breakEnd: bs.value && be.value ? be.value : '',
        days: days.map(function (l) { return l.firstChild; }).filter(function (c) { return c.checked; }).map(function (c) { return +c.dataset.v; }), serviceIds: svs.map(function (l) { return l.firstChild; }).filter(function (c) { return c.checked; }).map(function (c) { return c.dataset.v; }) };
      var r = $.validateStaff(v); setErrs(form, r.errors); if (!r.ok) return; if (isNew) state.staff.push(v); else Object.assign(s, v); persist(); dlg.close(); render(); C.toast('Staff saved');
    });
    C.clear(dlg).appendChild(form); dlg.showModal(); n.focus();
  }
  function render() { nav(); C.clear(viewEl); ({ calendar: calendar, services: services, team: team, data: data })[ui.view](); }
  document.getElementById('newBtn').addEventListener('click', function () { if (!state.services.length || !state.staff.length) { C.toast('Add a service and a staff member first.', 'bad'); return; } openBook(null); });
  dlg.addEventListener('click', function (e) { if (e.target === dlg) dlg.close(); });
  render();
})();
