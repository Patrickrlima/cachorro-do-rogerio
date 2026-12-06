import { MapPin } from 'lucide-react';
import { useStore } from '@/store/StoreProvider';
import { HoursList } from './Header';

export function Footer() {
  const { catalog } = useStore();
  const s = catalog?.settings;
  if (!s) return null;
  return (
    <footer className="mt-10 bg-ink text-zinc-200">
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 sm:grid-cols-3 lg:px-6">
        <div>
          <p className="font-display text-2xl text-white">{s.name}</p>
          {s.description && <p className="mt-2 text-sm text-zinc-300">{s.description}</p>}
        </div>
        {(s.address || s.maps_url) && (
          <div className="text-sm">
            <p className="mb-2 font-bold text-white">Onde estamos</p>
            <p className="flex gap-2"><MapPin className="h-4 w-4 shrink-0 text-accent" aria-hidden />{s.address}{s.city ? `, ${s.city}` : ''}{s.state ? ` — ${s.state}` : ''}</p>
            {s.maps_url && <a href={s.maps_url} target="_blank" rel="noopener noreferrer" className="mt-2 inline-block font-bold text-accent underline">Abrir no Google Maps</a>}
          </div>
        )}
        {catalog.hours.length > 0 && (
          <div className="text-sm">
            <p className="mb-2 font-bold text-white">Horários</p>
            <HoursList />
          </div>
        )}
      </div>
      <div className="checker h-3" aria-hidden />
    </footer>
  );
}
