import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Menu, ShoppingCart, X, MapPin, Clock } from 'lucide-react';
import { useStore } from '@/store/StoreProvider';
import { useCart } from '@/store/CartProvider';
import { whatsappUrl } from '@/lib/whatsapp';
import { InstagramIcon, WhatsAppIcon } from './icons';

/** Barra superior vermelha: logo, Instagram, WhatsApp, carrinho e menu lateral no celular. */
export function Header({ transparentHero = false }: { transparentHero?: boolean }) {
  const { catalog } = useStore();
  const { count } = useCart();
  const [open, setOpen] = useState(false);
  const s = catalog?.settings;
  const wa = s?.whatsapp_number ? whatsappUrl(s.whatsapp_number, `Olá! Vim pelo cardápio do ${s.name}.`) : null;

  return (
    <header className={`${transparentHero ? '' : 'shadow-sm'} sticky top-0 z-30 bg-brand text-white`}>
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-2 px-3 lg:px-6">
        <div className="flex items-center gap-1">
          <button onClick={() => setOpen(true)} aria-label="Abrir menu" className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-white/10 lg:hidden">
            <Menu className="h-6 w-6" />
          </button>
          <Link to="/" className="flex items-center gap-2.5" aria-label={`${s?.name ?? 'Início'} — início`}>
            <img src={s?.logo_url || '/brand/logo.webp'} alt="" width={44} height={45} className="h-11 w-11 rounded-xl border-2 border-accent object-cover" />
            <span className="hidden font-display text-[22px] leading-none sm:block">{s?.name ?? 'Cachorro do Rogério'}</span>
          </Link>
        </div>
        <nav aria-label="Atalhos" className="flex items-center gap-1">
          {s?.instagram_url && (
            <a href={s.instagram_url} target="_blank" rel="noopener noreferrer" aria-label="Instagram" className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-white/10">
              <InstagramIcon />
            </a>
          )}
          {wa && (
            <a href={wa} target="_blank" rel="noopener noreferrer" className="flex h-11 items-center gap-2 rounded-full px-3 hover:bg-white/10" aria-label="Atendimento pelo WhatsApp">
              <WhatsAppIcon />
              <span className="hidden text-sm font-bold md:inline">Atendimento</span>
            </a>
          )}
          <Link to="/carrinho" aria-label={`Carrinho, ${count} ${count === 1 ? 'item' : 'itens'}`} className="relative flex h-11 w-11 items-center justify-center rounded-full hover:bg-white/10">
            <ShoppingCart className="h-6 w-6" />
            {count > 0 && (
              <span className="absolute right-0.5 top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-accent px-1 text-[12px] font-extrabold text-ink">{count}</span>
            )}
          </Link>
        </nav>
      </div>

      {open && (
        <div className="fixed inset-0 z-50 bg-black/50 lg:hidden" onClick={() => setOpen(false)}>
          <aside className="h-full w-[82%] max-w-xs overflow-y-auto bg-white text-ink" onClick={(e) => e.stopPropagation()} aria-label="Menu">
            <div className="flex items-center justify-between bg-brand px-4 py-3 text-white">
              <span className="font-display text-xl">{s?.name}</span>
              <button onClick={() => setOpen(false)} aria-label="Fechar menu" className="flex h-11 w-11 items-center justify-center">
                <X className="h-6 w-6" />
              </button>
            </div>
            <nav className="flex flex-col p-2 text-[15px] font-semibold">
              <Link to="/" onClick={() => setOpen(false)} className="rounded-xl px-3 py-3 hover:bg-zinc-100">Cardápio</Link>
              <Link to="/carrinho" onClick={() => setOpen(false)} className="rounded-xl px-3 py-3 hover:bg-zinc-100">Meu carrinho {count > 0 && `(${count})`}</Link>
              {wa && <a href={wa} target="_blank" rel="noopener noreferrer" className="rounded-xl px-3 py-3 hover:bg-zinc-100">Falar no WhatsApp</a>}
              {s?.instagram_url && <a href={s.instagram_url} target="_blank" rel="noopener noreferrer" className="rounded-xl px-3 py-3 hover:bg-zinc-100">Instagram</a>}
            </nav>
            {(s?.address || s?.maps_url) && (
              <div className="mx-4 mt-2 border-t border-zinc-100 pt-4 text-sm text-zinc-700">
                <p className="flex gap-2"><MapPin className="h-4 w-4 shrink-0 text-brand" />{s?.address}{s?.city ? `, ${s.city}` : ''}</p>
                {s?.maps_url && <a href={s.maps_url} target="_blank" rel="noopener noreferrer" className="mt-2 inline-block font-bold text-brand underline">Ver no mapa</a>}
              </div>
            )}
            {catalog && catalog.hours.length > 0 && (
              <div className="mx-4 mt-4 text-sm text-zinc-700">
                <p className="mb-1 flex items-center gap-2 font-bold"><Clock className="h-4 w-4 text-brand" />Horários</p>
                <HoursList />
              </div>
            )}
          </aside>
        </div>
      )}
    </header>
  );
}

export function HoursList() {
  const { catalog } = useStore();
  if (!catalog) return null;
  const days = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
  const fmt = (t: string) => t.slice(0, 5).replace(':00', 'h').replace(':', 'h');
  return (
    <ul className="space-y-0.5">
      {days.map((d, i) => {
        const list = catalog.hours.filter((h) => h.weekday === i);
        return (
          <li key={d} className="flex justify-between gap-3">
            <span>{d}</span>
            <span>{list.length ? list.map((h) => `${fmt(h.opens_at)}–${fmt(h.closes_at)}`).join(', ') : 'Fechado'}</span>
          </li>
        );
      })}
    </ul>
  );
}
