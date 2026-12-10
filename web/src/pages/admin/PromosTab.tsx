import { FormEvent, useEffect, useState } from 'react';
import { api, formatDate, formatPrice } from '../../api';
import { useToast } from '../../toast';

interface Promo { code: string; kind: 'percent' | 'fixed'; amount: number; maxUses: number | null; uses: number; expiresAt: string | null }

const blank = { code: '', kind: 'percent', amount: '', maxUses: '', expiresAt: '' };

export function PromosTab() {
  const toast = useToast();
  const [promos, setPromos] = useState<Promo[] | null>(null);
  const [form, setForm] = useState(blank);

  const load = () => api<Promo[]>('/admin/promo-codes').then(setPromos, (e) => toast(e.message, 'error'));
  useEffect(() => {
    load();
  }, []);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await api('/admin/promo-codes', 'POST', {
        code: form.code,
        kind: form.kind,
        amount: Number(form.amount),
        maxUses: form.maxUses ? Number(form.maxUses) : null,
        expiresAt: form.expiresAt ? new Date(form.expiresAt).toISOString() : null,
      });
      toast(`Promo ${form.code.toUpperCase()} created`);
      setForm(blank);
      load();
    } catch (err) {
      toast((err as Error).message, 'error');
    }
  };

  const field = (key: keyof typeof blank, label: string, type = 'text', required = false) => (
    <label className="block">
      <span className="label">{label}</span>
      <input className="input" type={type} required={required} value={form[key]}
        onChange={(e) => setForm({ ...form, [key]: e.target.value })} />
    </label>
  );

  return (
    <div className="grid gap-6 lg:grid-cols-[320px_1fr]">
      <form onSubmit={submit} className="card h-fit space-y-3">
        <h2 className="font-semibold">New promo code</h2>
        {field('code', 'Code', 'text', true)}
        <div className="grid grid-cols-2 gap-3">
          <label className="block">
            <span className="label">Type</span>
            <select className="input" value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })}>
              <option value="percent">% off</option>
              <option value="fixed">₹ off</option>
            </select>
          </label>
          {field('amount', 'Amount', 'number', true)}
        </div>
        {field('maxUses', 'Max uses (optional)', 'number')}
        {field('expiresAt', 'Expires (optional)', 'datetime-local')}
        <button className="btn-primary w-full">Create code</button>
      </form>

      <div className="space-y-3">
        {promos?.length === 0 && <p className="py-12 text-center text-muted">No promo codes yet.</p>}
        {promos?.map((p) => (
          <div key={p.code} className="card flex flex-wrap items-center gap-4 py-4">
            <span className="rounded-lg border-2 border-dashed border-accent px-3 py-1 font-mono font-bold text-accent">{p.code}</span>
            <span className="font-semibold">{p.kind === 'percent' ? `${p.amount}% off` : `${formatPrice(p.amount)} off`}</span>
            <span className="text-sm text-muted">Used {p.uses}{p.maxUses ? ` / ${p.maxUses}` : ''}</span>
            <span className="ml-auto text-sm text-muted">{p.expiresAt ? `Expires ${formatDate(p.expiresAt)}` : 'No expiry'}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
