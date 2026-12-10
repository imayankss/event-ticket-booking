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
  event: Pick<Event, 'id' | 'name' | 'venue' | 'category' | 'startsAt'>;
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
