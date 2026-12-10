import { Link } from 'react-router-dom';
import { CATEGORIES, CATEGORY_STYLE } from '../api';

const perks = [
  ['⚡', 'Instant booking', 'Pick your seats count and you are in. No queue, no double bookings.'],
  ['📱', 'QR e-tickets', 'Show the code at the door or print it. Cancel anytime before the show.'],
  ['🔍', 'Find your vibe', 'Search by name, venue, category, dates or budget.'],
];

/** What logged-out visitors see first. */
export function LandingPage() {
  return (
    <div className="min-h-screen">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-4 py-5">
        <span className="text-xl font-bold tracking-tight">ticket<span className="text-accent">ly</span></span>
        <div className="flex gap-2">
          <Link to="/login" className="btn-ghost">Log in</Link>
          <Link to="/register" className="btn-primary">Sign up</Link>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4">
        <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-indigo-600 via-violet-600 to-fuchsia-500 px-8 py-16 text-white md:px-14 md:py-24">
          <div className="relative z-10 max-w-2xl space-y-6">
            <h1 className="text-4xl font-bold tracking-tight md:text-6xl">Live moments,<br />one tap away.</h1>
            <p className="text-lg text-white/85">Concerts, conferences, sports and theatre. Discover what is on and book tickets in seconds.</p>
            <Link to="/register" className="inline-flex rounded-xl bg-white px-6 py-3 font-semibold text-indigo-700 shadow-lg hover:bg-indigo-50">
              Get started, it's free →
            </Link>
          </div>
          <span className="pointer-events-none absolute -right-8 -bottom-16 text-[14rem] opacity-20 select-none">🎟️</span>
        </section>

        <section className="grid grid-cols-2 gap-4 py-10 md:grid-cols-4">
          {CATEGORIES.map((c) => (
            <Link key={c} to="/register"
              className={`rounded-2xl bg-gradient-to-br p-6 text-white capitalize transition hover:-translate-y-1 ${CATEGORY_STYLE[c].gradient}`}>
              <span className="text-4xl">{CATEGORY_STYLE[c].emoji}</span>
              <p className="mt-3 text-lg font-semibold">{c}</p>
            </Link>
          ))}
        </section>

        <section className="grid gap-4 pb-16 md:grid-cols-3">
          {perks.map(([icon, title, text]) => (
            <div key={title} className="card">
              <span className="text-3xl">{icon}</span>
              <h3 className="mt-3 font-semibold">{title}</h3>
              <p className="text-sm text-muted">{text}</p>
            </div>
          ))}
        </section>
      </main>
    </div>
  );
}
