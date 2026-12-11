# Test Evidence Report — Gamage Recruiters (Team 405)

**Application:** Interview & Meeting Slot Booking System  
**Timezone Enforcement:** `Asia/Colombo` (`UTC+05:30`)  
**Persistence:** File-based H2 (`jdbc:h2:file:./data/bookingsdb`) for runtime; isolated in-memory H2 (`jdbc:h2:mem:testdb`) for automated tests.

---

## 1. Automated Integration Test Suite (`BookingIntegrationTest.java`)

**Command Executed:**
```powershell
cd backend
.\mvnw.cmd -o test
```

**Observed Output:**
```text
[INFO] Running com.gamagerecruiters.booking.BookingIntegrationTest
[PASS] Test 1: Successful booking & chronological sorting verified.
[PASS] Test 4: Invalid time range and blank field rejections (400 Bad Request) verified.
[PASS] Test 6: Video URL validation, next-slot discovery, and DELETE verified.
[PASS] Test 2: Overlap rejection (409 Conflict) and suggestedSlots verified.
[PASS] Test 5: Concurrency race test (5 simultaneous requests -> 1x 201, 4x 409) verified.
[PASS] Test 3: Back-to-back bookings (09:30-10:00, 10:00-10:30, 10:30-11:00) verified.
[INFO] Tests run: 6, Failures: 0, Errors: 0, Skipped: 0, Time elapsed: 20.11 s -- in com.gamagerecruiters.booking.BookingIntegrationTest
[INFO] BUILD SUCCESS
```

---

## 2. Live Server API Verification (`verify-api.ps1`)

**Command Executed:**
```powershell
.\test-evidence\verify-api.ps1
```
*(Executed against packaged Spring Boot server `target/booking-system-1.0.0.jar` on `http://localhost:8080` with target date `2026-12-20` in `Asia/Colombo`.)*

### Case 1: Successful Booking (`201 Created`)
- **Request:** `POST /api/bookings` (`10:00` – `10:30`, `INTERVIEW`, Zoom link)
- **Observed Status:** `HTTP 201`
- **Observed Payload:**
```json
{
  "id": 1,
  "title": "Backend Engineer Technical Interview",
  "type": "INTERVIEW",
  "bookingDate": "2026-12-20",
  "startTime": "10:00",
  "endTime": "10:30",
  "meetingPlatform": "ZOOM",
  "meetingUrl": "https://zoom.us/j/912345678",
  "attendeeName": "Kavinda Perera",
  "notes": "System design and Spring Boot concurrency round",
  "createdAt": "2026-12-09T09:13:39.1041691+05:30"
}
```

### Case 2: Overlapping Booking Rejected (`409 Conflict`)
- **Request:** `POST /api/bookings` (`10:15` – `10:45` overlapping `10:00` – `10:30`)
- **Observed Status:** `HTTP 409`
- **Observed Payload:**
```json
{
  "status": 409,
  "error": "Conflict",
  "message": "Time slot conflicts with an existing booking (10:00 - 10:30).",
  "suggestedSlots": [
    { "startTime": "10:30", "endTime": "11:00" },
    { "startTime": "11:00", "endTime": "11:30" },
    { "startTime": "11:30", "endTime": "12:00" }
  ]
}
```

### Case 3: Back-to-Back Booking Allowed (`201 Created`)
- **Request:** `POST /api/bookings` (`10:30` – `11:00`, `INTERVIEW`, Google Meet link)
- **Observed Status:** `HTTP 201`
- **Observed Payload:**
```json
{
  "id": 2,
  "title": "HR Screening Call",
  "type": "INTERVIEW",
  "bookingDate": "2026-12-20",
  "startTime": "10:30",
  "endTime": "11:00",
  "meetingPlatform": "GOOGLE_MEET",
  "meetingUrl": "https://meet.google.com/abc-defg-hij",
  "attendeeName": "Dilshan Fernando",
  "notes": null,
  "createdAt": "2026-12-09T09:13:39.2689505+05:30"
}
```

### Case 4: Invalid Time Range Rejected (`400 Bad Request`)
- **Request:** `POST /api/bookings` (`11:30` – `11:00`, end before start)
- **Observed Status:** `HTTP 400`
- **Observed Payload:**
```json
{
  "status": 400,
  "error": "Validation Error",
  "message": "End time must be strictly after start time on the same date."
}
```

### Additional Live Endpoint Checks
- `GET /api/bookings?date=2026-12-20` -> `HTTP 200` (returned bookings #1 and #2 sorted ascending by `startTime`).
- `GET /api/bookings/next-slot?date=2026-12-20&durationMinutes=30` -> `HTTP 200` (`{"startTime":"08:00","endTime":"08:30"}`).
- `GET /swagger-ui/index.html` -> `HTTP 200`
- `GET /v3/api-docs` -> `HTTP 200`
- `GET /h2-console/` -> `HTTP 200`

**Verification Summary:** `6 passed, 0 failed`

---

## 3. Frontend TypeScript & Production Bundle Verification

**Command Executed:**
```powershell
cd frontend
npm run build
```

**Observed Output:**
```text
> gamage-recruiters-booking-frontend@1.0.0 build
> tsc && vite build

vite v5.4.21 building for production...
transforming...
✓ 1582 modules transformed.
dist/index.html                   0.50 kB │ gzip:  0.35 kB
dist/assets/index-CUum8mHf.css   21.59 kB │ gzip:  4.68 kB
dist/assets/index-BSaXnSCR.js   188.89 kB │ gzip: 56.86 kB
✓ built in 9.73s
```

---

## 4. UI Screenshot Evidence

- **Captured Visual Evidence PDF:** [`SCREENSHOT_EVIDENCE.pdf`](SCREENSHOT_EVIDENCE.pdf) (Dashboard empty state, Case 1 `201 Created`, Case 2 `409 Conflict` with suggested slots & toast, Case 3 Back-to-Back `201 Created`, Case 4 Invalid time range validation, Swagger UI, and H2 Console)

Reference checklist ([`test-evidence/screenshots/`](screenshots/README.md)):

| Test Case / View | Expected Evidence | Placeholder File |
| :--- | :--- | :--- |
| Main Dashboard | Header with live `Asia/Colombo` clock, schedule list, and side booking form | `test-evidence/screenshots/01-dashboard-schedule-and-form.png` |
| Case 1: Successful Booking (`201`) | Slot `10:00–10:30` rendered with Join Meeting, Copy Link, `.ics` export | `test-evidence/screenshots/02-booking-created-201.png` |
| Case 2: Overlap Conflict (`409`) | Inline alert banner + clickable `Use 10:30 – 11:00` suggested slot chips | `test-evidence/screenshots/03-overlap-conflict-409-suggestions.png` |
| Case 3: Back-to-Back (`201`) | Slot `10:30–11:00` displayed immediately after `10:00–10:30` | `test-evidence/screenshots/04-back-to-back-allowed-201.png` |
| Case 4: Invalid Range (`400`) | Inline validation error for `endTime <= startTime` | `test-evidence/screenshots/05-invalid-time-range-400.png` |
| Swagger UI & H2 Console | `/swagger-ui.html` and `/h2-console` accessible | `test-evidence/screenshots/06-swagger-ui-and-h2-console.png` |
