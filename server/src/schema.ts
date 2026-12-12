/** Idempotent schema, applied on cold start. Inlined so serverless bundles need no extra files. */
export const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS events (
  id SERIAL PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  venue TEXT NOT NULL,
  category TEXT NOT NULL,
  starts_at TIMESTAMPTZ NOT NULL,
  price NUMERIC(10, 2) NOT NULL CHECK (price >= 0),
  seats_available INTEGER NOT NULL CHECK (seats_available >= 0)
);

CREATE TABLE IF NOT EXISTS bookings (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  tickets INTEGER NOT NULL CHECK (tickets > 0),
  total_price NUMERIC(10, 2) NOT NULL,
  status TEXT NOT NULL DEFAULT 'confirmed' CHECK (status IN ('confirmed', 'cancelled')),
  booked_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Event details added after the first release.
ALTER TABLE events ADD COLUMN IF NOT EXISTS description TEXT NOT NULL DEFAULT '';
ALTER TABLE events ADD COLUMN IF NOT EXISTS image_url TEXT;
ALTER TABLE events ADD COLUMN IF NOT EXISTS max_per_order INTEGER NOT NULL DEFAULT 10 CHECK (max_per_order >= 1);

-- Short code printed on the QR ticket, e.g. 3F9A-C21B.
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS ticket_code TEXT NOT NULL
  DEFAULT upper(substr(md5(random()::text), 1, 4) || '-' || substr(md5(random()::text), 1, 4));
CREATE UNIQUE INDEX IF NOT EXISTS bookings_ticket_code ON bookings (ticket_code);

-- Set when staff scan the ticket at the door.
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS checked_in_at TIMESTAMPTZ;

CREATE TABLE IF NOT EXISTS promo_codes (
  id SERIAL PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  kind TEXT NOT NULL CHECK (kind IN ('percent', 'fixed')),
  amount NUMERIC(10, 2) NOT NULL CHECK (amount > 0),
  max_uses INTEGER CHECK (max_uses >= 1),
  uses INTEGER NOT NULL DEFAULT 0,
  expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS promo_code TEXT;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS discount NUMERIC(10, 2) NOT NULL DEFAULT 0;

-- Organizer branding and announcements.
ALTER TABLE events ADD COLUMN IF NOT EXISTS accent_color TEXT;
ALTER TABLE events ADD COLUMN IF NOT EXISTS tagline TEXT NOT NULL DEFAULT '';
CREATE TABLE IF NOT EXISTS event_messages (
  id SERIAL PRIMARY KEY,
  event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Ticket tiers: their own price and a seat cap within the event's seats.
CREATE TABLE IF NOT EXISTS ticket_types (
  id SERIAL PRIMARY KEY,
  event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  price NUMERIC(10, 2) NOT NULL CHECK (price >= 0),
  seats_available INTEGER NOT NULL CHECK (seats_available >= 0)
);
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS ticket_type_id INTEGER REFERENCES ticket_types(id) ON DELETE SET NULL;

-- Waitlist: confirmed automatically, oldest first, when seats free up.
CREATE TABLE IF NOT EXISTS waitlist (
  id SERIAL PRIMARY KEY,
  event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  ticket_type_id INTEGER REFERENCES ticket_types(id) ON DELETE CASCADE,
  tickets INTEGER NOT NULL CHECK (tickets > 0),
  status TEXT NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting', 'confirmed', 'left')),
  booking_id INTEGER REFERENCES bookings(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS waitlist_one_entry ON waitlist (event_id, user_id) WHERE status = 'waiting';

-- Custom registration questions, answered at booking.
CREATE TABLE IF NOT EXISTS questions (
  id SERIAL PRIMARY KEY,
  event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  label TEXT NOT NULL,
  required BOOLEAN NOT NULL DEFAULT false
);
CREATE TABLE IF NOT EXISTS booking_answers (
  booking_id INTEGER NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  question_id INTEGER NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  answer TEXT NOT NULL,
  PRIMARY KEY (booking_id, question_id)
);

-- Partner referral codes; bookings made via ?ref=CODE are credited to them.
CREATE TABLE IF NOT EXISTS affiliates (
  id SERIAL PRIMARY KEY,
  event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  UNIQUE (event_id, code)
);
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS affiliate_code TEXT;

-- The event's lineup: talks, sets and sessions.
CREATE TABLE IF NOT EXISTS schedule_items (
  id SERIAL PRIMARY KEY,
  event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  speaker TEXT NOT NULL DEFAULT '',
  starts_at TIMESTAMPTZ NOT NULL
);

-- Retried or double-clicked bookings carry the same key and resolve to one booking.
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS idempotency_key TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS bookings_user_idempotency_key ON bookings (user_id, idempotency_key);
`;
