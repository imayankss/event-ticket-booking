# ticketly · Event Ticket Booking System

A full-stack event ticket booking app built test-first for the Incubyte TDD kata. Users sign up, browse and search upcoming events, book tickets and cancel bookings. Admins manage events and seats.

**Live demo:** https://event-ticket-booking-gamma.vercel.app

![Events dashboard](docs/screenshots/03-events.png)

## Features

**For attendees**
- Register and log in with JWT. Passwords are hashed with bcrypt, and five failed logins lock an email for 15 minutes.
- Browse upcoming events with category chips, a hero search, and filters for venue, date range and price range.
- Event pages with a cover image, description, live countdown, "selling fast" alerts, a map link and sharing.
- Event pages also show the **lineup & schedule** as a timeline and announcements from the organizer.
- Book with a **ticket tier** (e.g. VIP or General), answers to the organizer's **registration questions**, a live price breakdown and an optional promo code, up to the event's per-order limit.
- **Waitlist** for sold-out events: when seats free up, waiting guests are booked automatically, first come first served.
- My Bookings with upcoming and past tabs, your place on any waitlist, cancellation before the event, and printable **QR e-tickets**.

**For organizers (admin)**
- Add, edit, duplicate and delete events, and add seats. The admin account comes from env vars, so nobody can register as admin.
- **Dashboard:** revenue, tickets sold, bookings, and occupancy per event, plus an attendee **CSV export**.
- **Door check-in:** scan the ticket QR with a phone camera (or type the code). A ticket can only be admitted once.
- **Promo codes:** percent or fixed discounts with usage limits and expiry.
- **Per-event organizer area** with a sidebar, modelled on dedicated event platforms:
  - Overview: dashboard (revenue, sales, check-in progress, revenue per day) and reports.
  - Setup & design: event settings, homepage and ticket designers with live preview, lineup & schedule.
  - Ticketing & sales: ticket tiers, orders (search, filter, cancel, see answers), promo codes, registration questions, and **affiliates** with tracked `?ref=` links and sales per partner.
  - Guest management: attendees with CSV export, check-in list, waitlist, announcements and capacity.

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
  seats.ts        atomic seat reserve/release (event and tier)
  tiers.ts        ticket tiers (VIP, General...)
  waitlist.ts     waitlist and automatic FIFO promotion
  questions.ts    registration questions and answers
  affiliates.ts   affiliate codes and per-partner sales
  schedule.ts     lineup & schedule
  promos.ts       promo codes and atomic redemption
  admin.ts        dashboard, event summary, orders, check-in, CSV export, messages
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
| POST | `/api/events/:id/book` | user | `{ tickets, ticketTypeId?, promoCode?, answers?, ref? }`, optional `Idempotency-Key` header |
| POST | `/api/events/:id/add-seats` | admin | `{ seats }` |
| GET | `/api/bookings/me` | user | your bookings, newest first |
| POST | `/api/bookings/:id/cancel` | owner | only before the event starts |
| GET | `/api/promo-codes/:code` | user | preview a promo code |
| GET | `/api/admin/stats` | admin | revenue, tickets sold, occupancy |
| POST | `/api/admin/check-in` | admin | `{ ticketCode }`, rejects repeats and cancelled tickets |
| GET | `/api/admin/events/:id/attendees.csv` | admin | attendee export |
| GET, POST | `/api/admin/promo-codes` | admin | list or create `{ code, kind, amount, maxUses?, expiresAt? }` |
| GET | `/api/admin/events/:id/summary` | admin | revenue, sales, check-ins, daily sales, promo usage |
| GET | `/api/admin/events/:id/orders` | admin | `?status=&q=`, with question answers |
| POST | `/api/admin/bookings/:id/cancel` | admin | cancel any order; seats go to the waitlist first |
| GET, POST | `/api/events/:id/messages`, `/api/admin/events/:id/messages` | user, admin | announcements |
| GET | `/api/events/:id/ticket-types` | user | tiers with price and seats left |
| POST, PUT | `/api/admin/events/:id/ticket-types`, `/api/admin/ticket-types/:id` | admin | `{ name, price, seats }` |
| POST | `/api/events/:id/waitlist` | user | `{ tickets, ticketTypeId? }`, only when sold out |
| GET, DELETE | `/api/waitlist/me`, `/api/waitlist/:id` | user | your entries with position, or leave |
| GET | `/api/admin/events/:id/waitlist` | admin | everyone waiting, in order |
| GET | `/api/events/:id/questions` | user | registration questions |
| POST, DELETE | `/api/admin/events/:id/questions`, `/api/admin/questions/:id` | admin | `{ label, required }` |
| GET, POST | `/api/admin/events/:id/affiliates` | admin | create `{ code, name }`, or list with orders, tickets and revenue |
| GET | `/api/events/:id/schedule` | user | lineup in time order |
| POST, DELETE | `/api/admin/events/:id/schedule`, `/api/admin/schedule/:id` | admin | `{ title, speaker?, startsAt }` |

## Concurrency design

Seats are a count per event, so the booking path only needs to guarantee two things: never sell more seats than exist, and never book twice for one click.

1. **One atomic check-and-decrement.** A booking runs
   `UPDATE events SET seats_available = seats_available - $n WHERE id = $id AND seats_available >= $n AND starts_at > now()`
   inside a transaction with the booking insert. Postgres row-locks the event, so simultaneous buyers queue on that row, and each re-checks the seat count after the previous one commits. A `CHECK (seats_available >= 0)` constraint is the last line of defence.
2. **Idempotency keys.** The UI sends a random `Idempotency-Key` per booking attempt. A unique index on `(user_id, idempotency_key)` means a retry or a double click returns the original booking instead of creating a new one, even when both requests arrive at the same instant.
3. **The same pattern everywhere it matters.** Tier seats, promo redemption (`uses < max_uses`) and door check-in (`checked_in_at IS NULL`) are also single conditional UPDATEs, so tier caps, usage limits and "admit once" hold under contention.
4. **An IRCTC-style waitlist.** When a booking is cancelled or seats are added, the same transaction promotes the oldest waiting entries that now fit, each inside a savepoint, so a guest who can no longer be booked is skipped without undoing the others.
5. **Proven by tests.** `server/tests/concurrency.test.ts` fires 50 buyers at 20 seats at once and asserts exactly 20 bookings and 0 seats left. It also sends 5 identical keyed requests at once and asserts a single booking, and `promo.test.ts` has 5 buyers race for a 2-use promo code.

**How this would grow (not built, by design).** With a payment step, a BookMyShow-style hold would fit in front of step 1: decrement seats into a `holds` row with an `expires_at`, keep a Redis key with the same TTL for fast lookups, and have a sweeper (or the next booking) return expired holds to the pool. It reuses the same atomic update and idempotency key.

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

141 / 141 tests pass across 14 suites, with about 96% line coverage. See the full report in [docs/test-report.md](docs/test-report.md).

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
| ![Mobile](docs/screenshots/12-mobile.png)<br>Mobile | ![Event lineup](docs/screenshots/31-event-lineup.png)<br>Event page with lineup |
| ![Booking with tiers and questions](docs/screenshots/32-book-tier-questions.png)<br>Booking with tiers and questions | ![Waitlist on My bookings](docs/screenshots/33-my-bookings-waitlist.png)<br>Waitlist on My bookings |

**Organizer area**

| | |
| --- | --- |
| ![Event dashboard](docs/screenshots/20-org-dashboard.png)<br>Event dashboard | ![Reports](docs/screenshots/21-org-reports.png)<br>Reports |
| ![Orders with answers](docs/screenshots/39-org-orders-answers.png)<br>Orders with answers | ![Attendees](docs/screenshots/23-org-attendees.png)<br>Attendees |
| ![Ticket tiers](docs/screenshots/34-org-tickets.png)<br>Ticket tiers | ![Waitlist](docs/screenshots/35-org-waitlist.png)<br>Waitlist |
| ![Registration questions](docs/screenshots/36-org-questions.png)<br>Registration questions | ![Affiliates](docs/screenshots/37-org-affiliates.png)<br>Affiliates |
| ![Lineup & schedule](docs/screenshots/38-org-schedule.png)<br>Lineup & schedule | ![Homepage designer](docs/screenshots/28-org-homepage-designer.png)<br>Homepage designer |
| ![Ticket designer](docs/screenshots/29-org-ticket-designer.png)<br>Ticket designer | ![Messages](docs/screenshots/25-org-messages.png)<br>Messages |

## My AI Usage

**Tool:** Claude Code (Anthropic), run in the cloud against this repository.

### What the AI did

Claude Code wrote most of this project. That includes:

- **Implementation:** the Express API, the Postgres schema and queries, JWT auth, Redis (Upstash) rate limiting and caching, the concurrency-safe booking logic, and every later feature (promo codes, check-in, ticket tiers, waitlist, registration questions, affiliates, lineup).
- **Tests:** all 141 Jest/Supertest tests. It worked test-first: each feature starts with a `test:` commit of failing tests, followed by the `feat:` commit that makes them pass.
- **Frontend:** the React + Vite + Tailwind app, including the organizer area.
- **Debugging:** for example, a connection-pool deadlock in the 50-buyer concurrency test, a Postgres type-inference error in the booking insert, a Tailwind v4 `@apply` build error, and promo codes leaking between tests.
- **Docs:** this README, the test report and the screenshots.

### What I did

- Chose the stack (Node + TypeScript + Express, Jest, Neon Postgres, React + Vite + Tailwind, Vercel).
- Approved every architecture decision and the scope before it was built. That covered the concurrency approach (an atomic conditional update plus Idempotency-Key, rather than seat holds), adding Redis via Upstash for rate limiting and caching, the visual theme, and which features to add in each round.
- Reviewed the plans, the code and the running app, and asked for changes.
- Set up the deployment myself: the Vercel project, the Neon database, and all secrets and environment variables. No keys were shared with the AI.

### Commit attribution

Commits for repetitive work (boilerplate, tests, debugging) carry a `Co-authored-by: Claude` trailer. Feature commits do not, but as described above, Claude Code wrote most of those too. Treat the trailers as a partial marker, not a full measure of AI involvement.

### Reflection

AI changed my role from writing code to directing and reviewing it. Most of my time went into deciding what to build, weighing trade-offs (such as how to stop overselling under concurrent bookings), and checking the output. The test-first loop helped a lot here: failing tests written up front made each AI change easy to verify, and the red-to-green commit history shows that it happened. The speed also made it easy to grow the scope, so I had to make deliberate calls about what to approve. The main risk is understanding the code less deeply than if I had typed it myself, which I tried to offset by reviewing each plan and design decision before implementation.

See [prompts/README.md](prompts/README.md) for where the full chat history lives.

## Notes

- Prices are shown in INR.
- Demo data uses fictional events.
