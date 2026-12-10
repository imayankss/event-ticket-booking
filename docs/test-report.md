# Test report

Generated on 2026-12-10 18:37 UTC by running `npm run test:coverage` against a real PostgreSQL 16 database.

**101 / 101 tests passing across 8 suites.**

## Coverage

```text
---------------|---------|----------|---------|---------|-------------------
File           | % Stmts | % Branch | % Funcs | % Lines | Uncovered Line #s 
---------------|---------|----------|---------|---------|-------------------
All files      |   95.81 |    90.59 |   92.06 |   96.48 |                   
 admin.ts      |     100 |    92.85 |     100 |     100 | 21                
 app.ts        |     100 |      100 |     100 |     100 |                   
 auth.ts       |     100 |      100 |     100 |     100 |                   
 bookings.ts   |     100 |      100 |     100 |     100 |                   
 cache.ts      |   66.66 |    76.47 |      50 |   68.18 | 14-28             
 db.ts         |   95.45 |       75 |     100 |     100 | 11                
 errors.ts     |   83.33 |       75 |     100 |   77.77 | 15-16             
 events.ts     |    97.7 |       90 |     100 |   98.64 | 44                
 promos.ts     |   96.96 |       90 |     100 |   96.66 | 51                
 schema.ts     |     100 |      100 |     100 |     100 |                   
 validation.ts |   91.66 |       50 |     100 |     100 | 13                
---------------|---------|----------|---------|---------|-------------------
```

## Tests

### `tests/admin.test.ts`

- ✅ GET /api/admin/stats › summarises revenue, tickets sold and occupancy, ignoring cancelled bookings
- ✅ GET /api/admin/stats › is admin only
- ✅ POST /api/admin/check-in › checks a ticket in and returns who it belongs to
- ✅ POST /api/admin/check-in › refuses a second check-in of the same ticket
- ✅ POST /api/admin/check-in › refuses a cancelled ticket
- ✅ POST /api/admin/check-in › returns 404 for an unknown ticket
- ✅ POST /api/admin/check-in › is admin only
- ✅ GET /api/admin/events/:id/attendees.csv › exports confirmed and cancelled bookings as CSV
- ✅ GET /api/admin/events/:id/attendees.csv › escapes commas and quotes in names

### `tests/auth.test.ts`

- ✅ POST /api/auth/register › creates a user and returns a token
- ✅ POST /api/auth/register › never stores or returns the plain password
- ✅ POST /api/auth/register › rejects a duplicate email
- ✅ POST /api/auth/register › rejects invalid input { name: 'Alice', email: 'not-an-email', password: 'secret123' }
- ✅ POST /api/auth/register › rejects invalid input { name: 'Alice', email: 'alice@test.com', password: '123' }
- ✅ POST /api/auth/register › rejects invalid input { name: '', email: 'alice@test.com', password: 'secret123' }
- ✅ POST /api/auth/register › cannot be used to create an admin
- ✅ POST /api/auth/login › returns a token for valid credentials
- ✅ POST /api/auth/login › rejects wrong password
- ✅ POST /api/auth/login › rejects unknown email
- ✅ POST /api/auth/login › lets the seeded admin log in with the admin role

### `tests/bookings.test.ts`

- ✅ POST /api/events/:id/book › books tickets, stores the total price and reduces seats
- ✅ POST /api/events/:id/book › rejects 0 tickets without changing seats
- ✅ POST /api/events/:id/book › rejects -1 tickets without changing seats
- ✅ POST /api/events/:id/book › rejects 1.5 tickets without changing seats
- ✅ POST /api/events/:id/book › rejects "2" tickets without changing seats
- ✅ POST /api/events/:id/book › rejects undefined tickets without changing seats
- ✅ POST /api/events/:id/book › rejects more tickets than seats available
- ✅ POST /api/events/:id/book › rejects booking an event that has already started
- ✅ POST /api/events/:id/book › returns 404 for an unknown event
- ✅ POST /api/events/:id/book › keeps the price paid even if the ticket price changes later
- ✅ POST /api/events/:id/book › never oversells when people book the last seats at the same time
- ✅ POST /api/events/:id/add-seats › lets an admin add seats
- ✅ POST /api/events/:id/add-seats › rejects 0 seats
- ✅ POST /api/events/:id/add-seats › rejects -5 seats
- ✅ POST /api/events/:id/add-seats › rejects 2.5 seats
- ✅ POST /api/events/:id/add-seats › forbids normal users
- ✅ POST /api/events/:id/add-seats › returns 404 for an unknown event
- ✅ GET /api/bookings/me › lists only the logged-in user's bookings, newest first, with event details
- ✅ GET /api/bookings/me › requires a token
- ✅ POST /api/bookings/:id/cancel › cancels the booking and returns its tickets to the event
- ✅ POST /api/bookings/:id/cancel › cannot cancel the same booking twice
- ✅ POST /api/bookings/:id/cancel › forbids cancelling someone else's booking
- ✅ POST /api/bookings/:id/cancel › cannot cancel once the event has started
- ✅ POST /api/bookings/:id/cancel › returns 404 for an unknown booking
- ✅ per-order limit › rejects booking more tickets than the event allows per order
- ✅ ticket code › gives every booking a unique, human-friendly ticket code for its QR ticket

### `tests/concurrency.test.ts`

- ✅ booking under heavy contention › sells exactly the available seats when 50 people book at once
- ✅ Idempotency-Key › returns the original booking when the same request is retried
- ✅ Idempotency-Key › books only once when a double click sends both requests at the same time
- ✅ Idempotency-Key › keeps keys separate per user

### `tests/events.test.ts`

- ✅ POST /api/events › lets an admin add an event
- ✅ POST /api/events › requires a valid token
- ✅ POST /api/events › forbids normal users
- ✅ POST /api/events › rejects a duplicate event code
- ✅ POST /api/events › rejects invalid input { category: 'circus' }
- ✅ POST /api/events › rejects invalid input { price: -1 }
- ✅ POST /api/events › rejects invalid input { seatsAvailable: 1.5 }
- ✅ POST /api/events › rejects invalid input { startsAt: 'tomorrow' }
- ✅ POST /api/events › rejects invalid input { code: '' }
- ✅ GET /api/events › lists upcoming events in date order, hiding past ones
- ✅ GET /api/events › requires a token
- ✅ GET /api/events/search › matches part of the name, ignoring case
- ✅ GET /api/events/search › filters by venue and category
- ✅ GET /api/events/search › filters by date range
- ✅ GET /api/events/search › filters by price range
- ✅ GET /api/events/search › combines filters
- ✅ GET /api/events/search › returns every upcoming event with no filters
- ✅ GET /api/events/search › rejects an invalid price filter
- ✅ PUT /api/events/:id › lets an admin update event details
- ✅ PUT /api/events/:id › rejects changing to an event code that already exists
- ✅ PUT /api/events/:id › returns 404 for an unknown event
- ✅ PUT /api/events/:id › rejects invalid input
- ✅ PUT /api/events/:id › forbids normal users
- ✅ DELETE /api/events/:id › lets an admin delete an event
- ✅ DELETE /api/events/:id › returns 404 for an unknown event
- ✅ DELETE /api/events/:id › forbids normal users
- ✅ event details › defaults description, image and per-order limit when omitted
- ✅ event details › rejects invalid details { imageUrl: 'not a url' }
- ✅ event details › rejects invalid details { maxPerOrder: 0 }
- ✅ event details › GET /api/events/:id returns one event
- ✅ event details › GET /api/events/:id returns 404 for an unknown event

### `tests/health.test.ts`

- ✅ reports the API is up

### `tests/promo.test.ts`

- ✅ admin promo codes › creates and lists promo codes, normalising the code to upper case
- ✅ admin promo codes › rejects a duplicate code
- ✅ admin promo codes › rejects invalid promo { code: 'X', kind: 'percent', amount: 120 }
- ✅ admin promo codes › rejects invalid promo { code: 'X', kind: 'bogus', amount: 10 }
- ✅ admin promo codes › rejects invalid promo { code: 'X', kind: 'fixed', amount: 0 }
- ✅ admin promo codes › rejects invalid promo { code: 'X', kind: 'fixed', amount: 10, maxUses: 0 }
- ✅ admin promo codes › is admin only
- ✅ GET /api/promo-codes/:code › previews a valid code for the booking dialog
- ✅ GET /api/promo-codes/:code › returns 404 for expired or unknown codes
- ✅ booking with a promo code › applies a percentage discount
- ✅ booking with a promo code › applies a fixed discount but never below zero
- ✅ booking with a promo code › rejects an unknown code without booking or taking seats
- ✅ booking with a promo code › rejects an expired code without booking or taking seats
- ✅ booking with a promo code › never lets a code be used more than its limit, even under contention
- ✅ booking with a promo code › books at full price when no code is given

### `tests/redis-features.test.ts`

- ✅ login rate limiting › blocks an email after 5 failed attempts, even with the right password
- ✅ login rate limiting › does not count successful logins
- ✅ upcoming events cache › serves the list from cache instead of hitting the database again
- ✅ upcoming events cache › refreshes after events or seats change through the API

