# Slotly

**Appointment booking with availability.** A weekly calendar with availability-aware booking. Slots respect working days, hours, breaks, closed days and existing bookings, so double bookings cannot happen.

**Live demo:** https://ryadlagdim.github.io/slotly/

![calendar](screenshots/calendar.png)
![mobile](screenshots/mobile.png)

## Features
- Week calendar, booking dialog with free-slot picker (15 minute grid, service length aware)
- Reschedule, cancel (frees the slot), mark done, restore (re-checked for conflicts)
- Services CRUD, staff CRUD (days, hours, break, services offered), closed days
- Conflict detection for overlapping bookings of different lengths
- Stats: upcoming, completed, cancel rate, revenue
- Export CSV, calendar file (.ics with escaped text), JSON backup and validated restore, print

## Tests
13 unit tests (slot generation, breaks, closed days, today cutoff, overlaps, validation, ICS, stats, backup) and a browser flow test (booking, validation, slot disappears after booking, cancel frees it, closed day, service CRUD, persistence).

```bash
npm install      # only needed for the browser test (puppeteer-core)
npm test         # unit tests, Node 20+
python3 -m http.server 8080 &   # then:
npm run e2e -- http://localhost:8080/
```

## Run locally
No build step. Serve the folder with any static server and open `index.html`.

## Security notes (honest)
- Data lives in your browser (`localStorage`). There is no login, no server and no sync, so it is a single-device demo. A real product needs a backend with authentication, authorization and a database.
- All user text is rendered with `textContent` (never `innerHTML`); a test checks that HTML in a field shows as text.
- A Content-Security-Policy meta tag blocks inline scripts and remote resources. A meta tag is weaker than real response headers.
- CSV export neutralises spreadsheet formulas. Imported backups are validated before they replace data.

## Structure
js/core.js logic, js/app.js UI; `tests/` unit and browser tests.

## License
MIT
