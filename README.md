# ticketly · Event Ticket Booking System

A full-stack event ticket booking app built test-first for the Incubyte TDD kata. Users sign up, browse and search upcoming events, book tickets and cancel bookings. Admins manage events and seats.

**Live demo:** _coming soon_

![Events dashboard](docs/screenshots/03-events.png)

## Features

**For attendees**
- Register and log in with JWT. Passwords are hashed with bcrypt, and five failed logins lock an email for 15 minutes.
- Browse upcoming events with category chips, a hero search, and filters for venue, date range and price range.
- Event pages with a cover image, description, live countdown, "selling fast" alerts, a map link and sharing.
- Book with a live price breakdown and optional promo code, up to the event's per-order limit.
- My Bookings with upcoming and past tabs, cancellation before the event, and printable **QR e-tickets**.

**For organizers (admin)**
- Add, edit, duplicate and delete events, and add seats. The admin account comes from env vars, so nobody can register as admin.
- **Dashboard:** revenue, tickets sold, bookings, and occupancy per event, plus an attendee **CSV export**.
- **Door check-in:** scan the ticket QR with a phone camera (or type the code). A ticket can only be admitted once.
- **Promo codes:** percent or fixed discounts with usage limits and expiry.

**Under the hood**
- Simultaneous buyers can never oversell, double clicks never double book, and promo limits hold under load (see [Concurrency design](#concurrency-design)).
- Redis caches the event list and powers login rate limiting.
- A responsive SPA with dark mode by default and a light theme toggle.

## Tech stack

| Layer | Choice |
| --- | --- |
| API | Node.js, TypeScript, Express 5, zod validation |
| Database | PostgreSQL (Neon in production), plain SQL through `pg` |
| Cache / rate limit | Redis (Upstash), with an in-memory fallback for tests and local runs |
| Frontend | React 19, React Router, Tailwind CSS 4, Vite |
| Tests | Jest, ts-jest, Supertest against a real Postgres database |
| Hosting | Vercel (static SPA + Express as one serverless function) |

## Project structure

```text
server/src/
  app.ts          Express app: middleware and routers
  auth.ts         register, login, JWT middleware, login rate limiting
  events.ts       event CRUD, search, add-seats, cached upcoming list
  bookings.ts     book, my bookings, cancel
  promos.ts       promo codes and atomic redemption
  admin.ts        dashboard stats, check-in, CSV export
  cache.ts        KeyValueStore interface: Upstash Redis or in-memory
  db.ts           pool, transactions, schema + admin bootstrap
  schema.ts       SQL schema (idempotent)
  validation.ts   shared validators
server/tests/     Jest + Supertest suites, one per feature
api/index.ts      Vercel serverless entry (wraps the Express app)
web/src/          React SPA (pages, components, API client)
docs/             test report and screenshots
```

## API

All endpoints except auth need `Authorization: Bearer <token>`. Errors are `{ "error": "message" }`.

| Method | Path | Who | Notes |
| --- | --- | --- | --- |
| POST | `/api/auth/register` | anyone | `{ name, email, password }` |
| POST | `/api/auth/login` | anyone | `{ email, password }` |
| GET | `/api/events` | user | upcoming events, cached 60s |
| GET | `/api/events/search` | user | `?name=&venue=&category=&from=&to=&minPrice=&maxPrice=` |
| GET | `/api/events/:id` | user | one event |
| POST | `/api/events` | admin | `{ code, name, venue, category, startsAt, price, seatsAvailable, description?, imageUrl?, maxPerOrder? }` |
| PUT | `/api/events/:id` | admin | any subset of the fields above |
| DELETE | `/api/events/:id` | admin | |
| POST | `/api/events/:id/book` | user | `{ tickets, promoCode? }`, optional `Idempotency-Key` header |
| POST | `/api/events/:id/add-seats` | admin | `{ seats }` |
| GET | `/api/bookings/me` | user | your bookings, newest first |
| POST | `/api/bookings/:id/cancel` | owner | only before the event starts |
| GET | `/api/promo-codes/:code` | user | preview a promo code |
| GET | `/api/admin/stats` | admin | revenue, tickets sold, occupancy |
| POST | `/api/admin/check-in` | admin | `{ ticketCode }`, rejects repeats and cancelled tickets |
| GET | `/api/admin/events/:id/attendees.csv` | admin | attendee export |
| GET, POST | `/api/admin/promo-codes` | admin | list or create `{ code, kind, amount, maxUses?, expiresAt? }` |

## Concurrency design

Seats are a count per event, so the booking path only needs to guarantee two things: never sell more seats than exist, and never book twice for one click.

1. **One atomic check-and-decrement.** A booking runs
   `UPDATE events SET seats_available = seats_available - $n WHERE id = $id AND seats_available >= $n AND starts_at > now()`
   inside a transaction with the booking insert. Postgres row-locks the event, so simultaneous buyers queue on that row, and each re-checks the seat count after the previous one commits. A `CHECK (seats_available >= 0)` constraint is the last line of defence.
2. **Idempotency keys.** The UI sends a random `Idempotency-Key` per booking attempt. A unique index on `(user_id, idempotency_key)` means a retry or a double click returns the original booking instead of creating a new one, even when both requests arrive at the same instant.
3. **The same pattern everywhere it matters.** Promo redemption (`uses < max_uses`) and door check-in (`checked_in_at IS NULL`) are also single conditional UPDATEs, so usage limits and "admit once" hold under contention.
4. **Proven by tests.** `server/tests/concurrency.test.ts` fires 50 buyers at 20 seats at once and asserts exactly 20 bookings and 0 seats left. It also sends 5 identical keyed requests at once and asserts a single booking, and `promo.test.ts` has 5 buyers race for a 2-use promo code.

**How this would grow (not built, by design).** With a payment step, a BookMyShow-style hold would fit in front of step 1: decrement seats into a `holds` row with an `expires_at`, keep a Redis key with the same TTL for fast lookups, and have a sweeper (or the next booking) return expired holds to the pool. An IRCTC-style waitlist would add a `waitlisted` status and, inside the cancel transaction, confirm the oldest waitlisted bookings that now fit. Both reuse the same atomic update and idempotency key.

## Run it locally

Prerequisites: Node.js 20+ and PostgreSQL. Redis is optional.

```bash
git clone https://github.com/imayankss/event-ticket-booking.git
cd event-ticket-booking
npm install

createdb tickets          # app database
createdb tickets_test     # test database (wiped on every test)
cp .env.example .env      # then edit values if needed

npm run dev:api           # API on http://localhost:3000 (creates tables + admin on start)
npm run dev               # SPA on http://localhost:5173 (proxies /api to the API)
```

Log in with `ADMIN_EMAIL` / `ADMIN_PASSWORD` from `.env` to manage events, or sign up as a normal user.

### Environment variables

| Name | Purpose |
| --- | --- |
| `DATABASE_URL` | Postgres connection string |
| `TEST_DATABASE_URL` | Postgres used by tests (default `postgres://postgres@localhost:5432/tickets_test`) |
| `JWT_SECRET` | secret for signing tokens |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | the admin account created on startup |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | optional Redis (the `KV_REST_API_*` names from Vercel also work) |

### Tests

```bash
npm test                  # all suites
npm run test:coverage     # with coverage
npm run typecheck         # TypeScript across API and SPA
```

## Test report

101 / 101 tests pass, with about 96% line coverage. See the full report in [docs/test-report.md](docs/test-report.md).

## Deployment (Vercel)

1. Import the repo on Vercel. `vercel.json` builds the SPA and routes `/api/*` to `api/index.ts`.
2. Under Storage, add Neon (Postgres) and Upstash for Redis. Their env vars are injected automatically.
3. Set `JWT_SECRET`, `ADMIN_EMAIL` and `ADMIN_PASSWORD`, then redeploy. Tables and the admin user are created on the first request.

## Screenshots

| | |
| --- | --- |
| ![Landing page](docs/screenshots/01-landing.png)<br>Landing page | ![Events](docs/screenshots/03-events.png)<br>Events |
| ![Event page](docs/screenshots/04-event-detail.png)<br>Event page | ![Booking with promo code](docs/screenshots/05-book-modal.png)<br>Booking with promo code |
| ![My bookings](docs/screenshots/06-my-bookings.png)<br>My bookings | ![QR e-ticket](docs/screenshots/07-qr-ticket.png)<br>QR e-ticket |
| ![Organizer dashboard](docs/screenshots/13-dashboard.png)<br>Organizer dashboard | ![Door check-in](docs/screenshots/14-check-in.png)<br>Door check-in |
| ![Duplicate check-in blocked](docs/screenshots/15-check-in-duplicate.png)<br>Duplicate check-in blocked | ![Promo codes](docs/screenshots/16-promos.png)<br>Promo codes |
| ![Admin event controls](docs/screenshots/09-admin.png)<br>Admin event controls | ![Light theme](docs/screenshots/11-light-mode.png)<br>Light theme |
| ![Mobile](docs/screenshots/12-mobile.png)<br>Mobile | |

## My AI Usage

**Tool:** Claude (Claude Code, Anthropic).

**How I used it:**

- Generating boilerplate: project scaffold, Jest/Postgres test setup, Vite + Tailwind setup and the Vercel entry point.
- Writing tests: drafting the failing test suites for each business rule before implementation.
- Debugging: for example, tracking down a connection-pool deadlock in the 50-buyer concurrency test, a Postgres type-inference error in the booking insert, a Tailwind v4 `@apply` build error, and promo codes leaking between tests.
- Reviewing design options, such as the concurrency approach (atomic update and idempotency keys versus seat holds and waitlists), and studying an open-source event platform for feature ideas (no code was copied).

Commits where AI did this work carry a `Co-authored-by` trailer.

## Notes

- Prices are shown in INR.
- Demo data uses fictional events.
