# SLOTSYNC — Recruiter Portal

**SLOTSYNC — Recruiter Portal** is a full-stack interview and meeting slot-scheduling application enforced strictly in **`Asia/Colombo` (`UTC+05:30`)** time. It provides atomic conflict prevention, holiday-aware calendar inspection, real-time reminders, and a post-meeting session workspace with direct document and screenshot uploads.

---

## Tech Stack

| Layer | Technology |
| --- | --- |
| **Frontend** | React 18, TypeScript, Vite, Tailwind CSS, `lucide-react` |
| **Backend** | Java 17+, Spring Boot 3.3.5 (Spring Web, Spring Data JPA, Bean Validation, Springdoc OpenAPI), Embedded Tomcat |
| **Database & Storage** | H2 Database (file-based local persistence at `./data/bookingsdb`; in-memory `testdb` for tests) + disk storage under `./uploads/` (up to `25MB` per file, served via `/uploads/**`) |

---

## Key Features

- **Atomic Conflict Detection (`409 Conflict`):** Prevents overlapping bookings on the same date using `existing.startTime < new.endTime && existing.endTime > new.startTime` wrapped in a per-date pessimistic lock (`BookingDateLock` with `LockModeType.PESSIMISTIC_WRITE`), allows back-to-back slots, and returns up to 3 suggested available time windows.
- **Timezone & Past-Date/Time Enforcement (`Asia/Colombo`):** Pins JVM, Jackson, Hibernate JDBC, and frontend date/time utilities to `Asia/Colombo` (`UTC+05:30`). Blocks bookings on past dates and elapsed same-day time windows (`400 Bad Request`) while keeping historical schedules viewable in read-only mode.
- **Interactive Calendar & Completion Tracking:** Built-in monthly calendar displaying Full Moon Poya Days and Public Holidays (`2026`–`2027`), right-hand daily agenda inspection, per-booking completion toggles (`PATCH /api/bookings/{id}/complete`), and automatic full-day `Completed` badges when all scheduled slots on a date are marked complete.
- **Real-Time Reminder Center:** Header notification bell showing the count of today's upcoming or live uncompleted slots, countdown badges (`Starts in Xm`, `Live Now`), browser Web Notifications API alerts, and an in-app banner with Web Audio chime 15 minutes before and at start time.
- **Post-Meeting Workspace:** Attach optional recording links, document notes/URLs, meeting takeaways, and direct PDF/document or screenshot image uploads (click, drag-and-drop, or `Ctrl+V` clipboard paste, max `25MB` per file / `30MB` per request) stored cleanly on disk under `./uploads/docs/` and `./uploads/screenshots/` with lightweight `/uploads/...` references saved in H2.

---

## Repository Structure

```text
Booking-Platform/
├── backend/                  # Spring Boot REST API, H2 persistence, Swagger UI, JUnit 5 integration tests
├── frontend/                 # React + TypeScript + Vite recruiter portal UI
├── test-evidence/            # Automated test report and API verification scripts (Bash & PowerShell)
├── .gitignore                # Excludes node_modules/, dist/, target/, backend/data/, uploads/, *.mv.db, .env
└── README.md                 # Project setup, API reference, and testing guide
```

---

## Prerequisites

- **Java 17+** (or use the included Maven Wrapper `./mvnw` / `.\mvnw.cmd`)
- **Node.js 18+**
- **npm**

---

## Quick Start

### 1. Start the Backend (`http://localhost:8080`)

```bash
cd backend
./mvnw spring-boot:run
```

On Windows PowerShell:

```powershell
cd backend
.\mvnw.cmd spring-boot:run
```

Local backend endpoints once running:
- **API Base URL:** `http://localhost:8080/api/bookings`
- **Swagger UI:** `http://localhost:8080/swagger-ui.html`
- **H2 Console:** `http://localhost:8080/h2-console`
  - **JDBC URL:** `jdbc:h2:file:./data/bookingsdb`
  - **Username:** `sa`
  - **Password:** *(leave empty)*

### 2. Start the Frontend (`http://localhost:5173`)

```bash
cd frontend
npm install
npm run dev
```

To point the frontend to a custom backend URL, create `frontend/.env.local` (from `frontend/.env.example`) and set `VITE_API_BASE_URL`.

---

## API Reference

| Method & Endpoint | Description |
| --- | --- |
| `GET /api/bookings` | Fetch bookings for a date (`?date=YYYY-MM-DD`, defaults to today in `Asia/Colombo`), sorted ascending by `startTime` |
| `GET /api/bookings/all` | Fetch all bookings across dates for Workspace and Calendar views |
| `GET /api/bookings/next-slot` | Find the earliest open slot within `08:00`–`18:00` `Asia/Colombo` (`?date=YYYY-MM-DD&durationMinutes=30`) |
| `POST /api/bookings` | Create a booking with field, `Asia/Colombo` past-date/time, URL, and atomic overlap checks (`201`, `400`, or `409`) |
| `PATCH /api/bookings/{id}/complete` | Toggle the `completed` status of a booking (`200 OK` or `404 Not Found`) |
| `DELETE /api/bookings/{id}` | Cancel and delete a booking (`204 No Content` or `404 Not Found`) |
| `PUT /api/bookings/{id}/artifacts` | Save optional recording URL, document notes/links JSON, screenshot links JSON, and summary takeaways |
| `POST /api/bookings/{id}/documents` | Upload a PDF/document file (`multipart/form-data`, max `25MB`) to `./uploads/docs/` and attach to `docLinksJson` |
| `DELETE /api/bookings/{id}/documents/{itemId}` | Remove a document artifact and delete its uploaded file from disk |
| `POST /api/bookings/{id}/screenshots` | Upload a PNG/JPG/JPEG/WEBP screenshot (`multipart/form-data`, max `25MB`) to `./uploads/screenshots/` |
| `DELETE /api/bookings/{id}/screenshots/{itemId}` | Remove a screenshot artifact and delete its uploaded image from disk |
| `GET /uploads/{subDir}/{filename}` | Static resource route serving uploaded Workspace files (`docs/` and `screenshots/`) |

---

## Testing

### Backend JUnit 5 Integration Suite

Run all 11 integration tests in `BookingIntegrationTest.java` against an isolated in-memory H2 database (`jdbc:h2:mem:testdb`):

```bash
cd backend
./mvnw test
```

On Windows PowerShell:

```powershell
cd backend
.\mvnw.cmd test
```

The test suite verifies chronological sorting, `409 Conflict` overlap rejection with `suggestedSlots`, back-to-back bookings, `400 Bad Request` range/field validation, simultaneous 5-thread concurrency locking, video URL & `next-slot` checks, past-date and same-day past-time rejection, completion toggling, workspace artifact updates, and multipart upload/static retrieval/deletion.

### Frontend Production Typecheck & Build

```bash
cd frontend
npm run build
```

### Live API Verification Scripts

With the backend running on `http://localhost:8080`, you can also execute the verification scripts in `test-evidence/`:

```bash
# macOS / Linux / Git Bash
chmod +x test-evidence/verify-api.sh
./test-evidence/verify-api.sh
```

```powershell
# Windows PowerShell
.\test-evidence\verify-api.ps1
```

See [test-evidence/TEST_EVIDENCE.md](test-evidence/TEST_EVIDENCE.md) for recorded API test cases and payloads.
