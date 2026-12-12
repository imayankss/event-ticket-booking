# Test report

Generated on 2026-12-12 11:32 UTC by running `npm run test:coverage` against a real PostgreSQL 16 database.

**141 / 141 tests passing across 14 suites.**

## Coverage

```text
---------------|---------|----------|---------|---------|-------------------
File           | % Stmts | % Branch | % Funcs | % Lines | Uncovered Line #s 
---------------|---------|----------|---------|---------|-------------------
All files      |   93.94 |    83.83 |   91.75 |   96.21 |                   
 admin.ts      |     100 |       96 |     100 |     100 | 23                
 affiliates.ts |      88 |     62.5 |     100 |    90.9 | 33-34             
 app.ts        |     100 |      100 |     100 |     100 |                   
 auth.ts       |     100 |      100 |     100 |     100 |                   
 bookings.ts   |     100 |      100 |     100 |     100 |                   
 cache.ts      |   66.66 |    76.47 |      50 |   68.18 | 14-28             
 db.ts         |   95.45 |       75 |     100 |     100 | 11                
 errors.ts     |   83.33 |       75 |     100 |   77.77 | 15-16             
 events.ts     |   97.93 |     90.9 |     100 |   98.79 | 47                
 promos.ts     |   96.96 |       90 |     100 |   96.66 | 51                
 questions.ts  |   87.87 |    66.66 |      80 |   93.33 | 46-47             
 schedule.ts   |   83.33 |       25 |      75 |    90.9 | 34-35             
 schema.ts     |     100 |      100 |     100 |     100 |                   
 seats.ts      |   97.05 |    95.83 |     100 |     100 | 47                
 tiers.ts      |    87.5 |       50 |      80 |   93.33 | 36-37             
 validation.ts |   91.66 |       50 |     100 |     100 | 13                
 waitlist.ts   |   90.38 |    71.42 |     100 |   97.82 | 70                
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
- ✅ event-scoped check-in lists › refuses a ticket for a different event when the list is scoped

### `tests/affiliates.test.ts`

- ✅ affiliates › creates an affiliate with an upper-cased code
- ✅ affiliates › rejects a missing name and a duplicate code
- ✅ affiliates › credits bookings made with a ref and reports sales per affiliate
- ✅ affiliates › is admin only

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

### `tests/organizer.test.ts`

- ✅ GET /api/admin/events/:id/summary › reports sales, check-ins, badge counts, daily sales and promo usage for one event
- ✅ GET /api/admin/events/:id/summary › returns 404 for an unknown event
- ✅ GET /api/admin/events/:id/orders › lists orders with attendee details, filtered by status and search text
- ✅ POST /api/admin/bookings/:id/cancel › lets an admin cancel any booking and releases its seats
- ✅ POST /api/admin/bookings/:id/cancel › cannot cancel twice
- ✅ event announcements › lets admins post messages that any logged-in user can read, newest first
- ✅ event announcements › rejects an empty message and non-admins
- ✅ event branding › stores an accent colour and tagline for the event page and ticket
- ✅ event branding › rejects a colour that is not a hex code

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

### `tests/questions.test.ts`

- ✅ registration questions › lets admins add questions that attendees can list in order
- ✅ registration questions › rejects an empty label and lets admins delete a question
- ✅ registration questions › requires answers to required questions when booking
- ✅ registration questions › stores answers and shows them to admins on orders

### `tests/redis-features.test.ts`

- ✅ login rate limiting › blocks an email after 5 failed attempts, even with the right password
- ✅ login rate limiting › does not count successful logins
- ✅ upcoming events cache › serves the list from cache instead of hitting the database again
- ✅ upcoming events cache › refreshes after events or seats change through the API

### `tests/schedule.test.ts`

- ✅ lineup and schedule › lists schedule items in time order
- ✅ lineup and schedule › validates title and time
- ✅ lineup and schedule › lets admins delete an item, and only admins edit

### `tests/tiers.test.ts`

- ✅ ticket types (tiers) › lets an admin add tiers that anyone logged in can list
- ✅ ticket types (tiers) › lets an admin change a tier price or seats
- ✅ ticket types (tiers) › rejects an invalid tier { name: '', price: 10, seats: 5 }
- ✅ ticket types (tiers) › rejects an invalid tier { name: 'VIP', price: -1, seats: 5 }
- ✅ ticket types (tiers) › rejects an invalid tier { name: 'VIP', price: 10, seats: 0 }
- ✅ ticket types (tiers) › charges the tier price and takes seats from both the tier and the event
- ✅ ticket types (tiers) › requires a ticket type once an event has tiers
- ✅ ticket types (tiers) › rejects another event's ticket type
- ✅ ticket types (tiers) › rejects more tickets than the tier has, leaving seats untouched
- ✅ ticket types (tiers) › returns tier seats on cancellation
- ✅ ticket types (tiers) › never oversells a tier under contention

### `tests/waitlist.test.ts`

- ✅ joining the waitlist › queues a user when there are not enough seats
- ✅ joining the waitlist › refuses when seats are available
- ✅ joining the waitlist › refuses a second entry for the same event
- ✅ joining the waitlist › respects the per-order limit
- ✅ joining the waitlist › lets a user see and leave their waitlist entries
- ✅ automatic confirmation › confirms waiting entries in order when a booking is cancelled, skipping ones that do not fit
- ✅ automatic confirmation › confirms waiting entries when an admin adds seats
- ✅ automatic confirmation › shows admins the queue
