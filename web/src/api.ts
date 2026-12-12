export type Category = 'concert' | 'conference' | 'sports' | 'theatre';
export const CATEGORIES: Category[] = ['concert', 'conference', 'sports', 'theatre'];

export interface User { id: number; name: string; email: string; role: 'user' | 'admin' }

export interface Event {
  id: number;
  code: string;
  name: string;
  venue: string;
  category: Category;
  startsAt: string;
  price: number;
  seatsAvailable: number;
  description: string;
  imageUrl: string | null;
  maxPerOrder: number;
  accentColor: string | null;
  tagline: string;
}

export interface Booking {
  id: number;
  ticketCode: string;
  tickets: number;
  totalPrice: number;
  discount: number;
  promoCode: string | null;
  checkedInAt: string | null;
  status: 'confirmed' | 'cancelled';
  bookedAt: string;
  event: Pick<Event, 'id' | 'name' | 'venue' | 'category' | 'startsAt' | 'accentColor'>;
  ticketType: { id: number; name: string } | null;
}

export interface TicketType { id: number; name: string; price: number; seatsAvailable: number }
export interface Question { id: number; label: string; required: boolean }
export interface ScheduleItem { id: number; title: string; speaker: string; startsAt: string }
export interface Affiliate { id: number; code: string; name: string; orders: number; tickets: number; revenue: number }
export interface WaitlistEntry {
  id: number;
  tickets: number;
  status: 'waiting' | 'confirmed' | 'left';
  joinedAt: string;
  position: number;
  event?: { id: number; name: string; startsAt: string };
  user?: { name: string; email: string };
}

/** Calls the API with the stored token and turns `{ error }` responses into thrown Errors. */
export async function api<T>(path: string, method = 'GET', body?: unknown, headers: Record<string, string> = {}): Promise<T> {
  const token = localStorage.getItem('token');
  const res = await fetch(`/api${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token && { Authorization: `Bearer ${token}` }),
      ...headers,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? 'Something went wrong');
  return data;
}

export const hasStarted = (startsAt: string) => new Date(startsAt) <= new Date();

export const formatDate = (iso: string) =>
  new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });

export const formatPrice = (amount: number) =>
  amount.toLocaleString(undefined, { style: 'currency', currency: 'INR' });

/** A colourful fallback cover per category when an event has no image. */
export const CATEGORY_STYLE: Record<Category, { emoji: string; gradient: string }> = {
  concert: { emoji: '🎸', gradient: 'from-fuchsia-500 to-indigo-600' },
  conference: { emoji: '🎤', gradient: 'from-sky-500 to-indigo-600' },
  sports: { emoji: '🏟️', gradient: 'from-emerald-500 to-teal-600' },
  theatre: { emoji: '🎭', gradient: 'from-amber-500 to-rose-600' },
};

export interface Order extends Omit<Booking, 'event'> {
  attendee: { name: string; email: string };
  answers: { label: string; answer: string }[];
}

export interface EventSummary {
  event: Event;
  revenue: number;
  ticketsSold: number;
  checkedIn: number;
  orders: number;
  attendees: number;
  dailySales: { day: string; tickets: number; revenue: number }[];
  promoUsage: { code: string; bookings: number; discount: number }[];
}

export interface Message { id: number; body: string; createdAt: string }

/** Fetches a CSV/file with the auth header and saves it; a plain link can't send the token. */
export async function download(path: string, filename: string) {
  const res = await fetch(`/api${path}`, { headers: { Authorization: `Bearer ${localStorage.getItem('token')}` } });
  saveBlob(await res.blob(), filename);
}

export function saveBlob(blob: Blob, filename: string) {
  const link = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: filename });
  link.click();
  URL.revokeObjectURL(link.href);
}
