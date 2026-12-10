import { useState } from 'react';
import { CheckInTab } from './CheckInTab';
import { PromosTab } from './PromosTab';
import { StatsTab } from './StatsTab';

const TABS = { dashboard: ['📊 Dashboard', StatsTab], checkin: ['🎫 Check-in', CheckInTab], promos: ['🏷️ Promo codes', PromosTab] } as const;

export function AdminPage() {
  const [tab, setTab] = useState<keyof typeof TABS>('dashboard');
  const Tab = TABS[tab][1];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-3xl font-bold tracking-tight">Organizer</h1>
        <div className="flex rounded-xl border border-line bg-surface p-1">
          {Object.entries(TABS).map(([key, [label]]) => (
            <button key={key} onClick={() => setTab(key as keyof typeof TABS)}
              className={`rounded-lg px-4 py-1.5 text-sm font-medium ${tab === key ? 'bg-accent text-accent-ink' : 'text-muted'}`}>
              {label}
            </button>
          ))}
        </div>
      </div>
      <Tab />
    </div>
  );
}
