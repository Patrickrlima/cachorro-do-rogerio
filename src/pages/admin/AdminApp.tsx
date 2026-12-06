import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Navigate, NavLink, Route, Routes, useNavigate } from 'react-router-dom';
import {
  BarChart3, Bell, BellOff, Bike, ClipboardList, LayoutDashboard, LogOut, Menu, Package, Palette,
  PlusSquare, Settings, Tags, Users, Wallet, X, ExternalLink
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { beep, unlockAudio } from '@/lib/sound';
import { orderNumber } from '@/lib/format';
import { Spinner, useToast } from '@/components/ui/Feedback';
import { useAdminSession } from './useAdminSession';
import type { Order } from '@/types/db';
import Dashboard from './Dashboard';
import OrdersPage from './OrdersPage';
import ProductsPage from './ProductsPage';
import CategoriesPage from './CategoriesPage';
import AddonsPage from './AddonsPage';
import CustomersPage from './CustomersPage';
import FinancePage from './FinancePage';
import DeliveryPage from './DeliveryPage';
import ReportsPage from './ReportsPage';
import AppearancePage from './AppearancePage';
import SettingsPage from './SettingsPage';

// ---------- tempo real: novos pedidos, contador e alerta sonoro ----------
interface LiveCtx {
  pending: number;
  version: number; // muda a cada alteração de pedido → as telas recarregam
  highlighted: Set<string>;
  acknowledge: (id?: string) => void;
  soundOn: boolean;
  enableSound: () => void;
  disableSound: () => void;
}
const Live = createContext<LiveCtx | null>(null);
export const useLive = () => {
  const c = useContext(Live);
  if (!c) throw new Error('useLive fora do painel');
  return c;
};

function LiveProvider({ children }: { children: ReactNode }) {
  const toast = useToast();
  const [pending, setPending] = useState(0);
  const [version, setVersion] = useState(0);
  const [highlighted, setHighlighted] = useState<Set<string>>(new Set());
  const [soundOn, setSoundOn] = useState(false);
  const [storeSound, setStoreSound] = useState(true);
  const ring = useRef<ReturnType<typeof setInterval> | null>(null);

  const countPending = useCallback(async () => {
    const { count } = await supabase.from('orders').select('id', { count: 'exact', head: true }).in('status', ['new', 'awaiting_confirmation']);
    setPending(count ?? 0);
    return count ?? 0;
  }, []);

  useEffect(() => {
    void countPending();
    void supabase.from('store_settings').select('sound_enabled').eq('id', 1).single().then(({ data }) => setStoreSound(data?.sound_enabled ?? true));
    const channel = supabase
      .channel('painel-pedidos')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'orders' }, (payload) => {
        const o = payload.new as Order;
        setHighlighted((h) => new Set(h).add(o.id));
        setVersion((v) => v + 1);
        void countPending();
        toast(`Novo pedido ${orderNumber(o.number)} — ${o.customer_name}`, 'success');
        if (document.visibilityState !== 'visible' && 'Notification' in window && Notification.permission === 'granted') {
          new Notification(`Novo pedido ${orderNumber(o.number)}`, { body: o.customer_name, tag: o.id });
        }
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'orders' }, () => {
        setVersion((v) => v + 1);
        void countPending();
      })
      .subscribe();
    // se a conexão em tempo real cair, ainda assim atualiza a cada 60 s
    const poll = setInterval(() => {
      void countPending();
      setVersion((v) => v + 1);
    }, 60000);
    return () => {
      void supabase.removeChannel(channel);
      clearInterval(poll);
    };
  }, [countPending, toast]);

  // toca enquanto houver pedido novo destacado e não confirmado
  useEffect(() => {
    if (ring.current) clearInterval(ring.current);
    if (soundOn && storeSound && highlighted.size > 0 && pending > 0) {
      beep();
      ring.current = setInterval(() => beep(), 4000);
    }
    return () => {
      if (ring.current) clearInterval(ring.current);
    };
  }, [soundOn, storeSound, highlighted.size, pending]);

  useEffect(() => {
    if (pending === 0 && highlighted.size) setHighlighted(new Set());
  }, [pending, highlighted.size]);

  const value: LiveCtx = {
    pending,
    version,
    highlighted,
    soundOn,
    acknowledge: (id) =>
      setHighlighted((h) => {
        if (!id) return new Set();
        const n = new Set(h);
        n.delete(id);
        return n;
      }),
    enableSound: () => {
      setSoundOn(unlockAudio());
      if ('Notification' in window && Notification.permission === 'default') void Notification.requestPermission();
    },
    disableSound: () => setSoundOn(false)
  };
  return <Live.Provider value={value}>{children}</Live.Provider>;
}

// ---------- navegação ----------
const NAV = [
  { to: '/admin', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/admin/pedidos', label: 'Pedidos', icon: ClipboardList, badge: true },
  { to: '/admin/produtos', label: 'Produtos', icon: Package },
  { to: '/admin/categorias', label: 'Categorias', icon: Tags },
  { to: '/admin/adicionais', label: 'Adicionais', icon: PlusSquare },
  { to: '/admin/clientes', label: 'Clientes', icon: Users },
  { to: '/admin/financeiro', label: 'Financeiro', icon: Wallet },
  { to: '/admin/entregas', label: 'Entregas e horários', icon: Bike },
  { to: '/admin/relatorios', label: 'Relatórios', icon: BarChart3 },
  { to: '/admin/aparencia', label: 'Aparência', icon: Palette },
  { to: '/admin/configuracoes', label: 'Configurações', icon: Settings }
];

function SideNav({ onNavigate }: { onNavigate?: () => void }) {
  const { pending } = useLive();
  return (
    <nav aria-label="Painel" className="flex flex-col gap-0.5 p-2">
      {NAV.map(({ to, label, icon: Icon, end, badge }) => (
        <NavLink
          key={to}
          to={to}
          end={end}
          onClick={onNavigate}
          className={({ isActive }) => `flex h-11 items-center gap-3 rounded-xl px-3 text-[14.5px] font-semibold ${isActive ? 'bg-brand text-white' : 'text-zinc-700 hover:bg-zinc-100'}`}
        >
          <Icon className="h-5 w-5 shrink-0" aria-hidden />
          <span className="flex-1">{label}</span>
          {badge && pending > 0 && <span className="flex h-6 min-w-6 items-center justify-center rounded-full bg-accent px-1.5 text-xs font-extrabold text-ink">{pending}</span>}
        </NavLink>
      ))}
    </nav>
  );
}

function SoundButton() {
  const { soundOn, enableSound, disableSound } = useLive();
  return soundOn ? (
    <button onClick={disableSound} className="flex h-10 items-center gap-2 rounded-xl bg-green-100 px-3 text-sm font-bold text-green-800">
      <Bell className="h-4 w-4" aria-hidden /> Som ativo
    </button>
  ) : (
    <button onClick={enableSound} className="flex h-10 items-center gap-2 rounded-xl bg-amber-100 px-3 text-sm font-bold text-amber-900">
      <BellOff className="h-4 w-4" aria-hidden /> Ativar som
    </button>
  );
}

function Layout() {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const { pending } = useLive();
  useEffect(() => {
    document.title = pending ? `(${pending}) Painel — pedidos` : 'Painel administrativo';
    let meta = document.querySelector('meta[name="robots"]');
    if (!meta) {
      meta = document.createElement('meta');
      meta.setAttribute('name', 'robots');
      document.head.appendChild(meta);
    }
    meta.setAttribute('content', 'noindex, nofollow');
  }, [pending]);
  const logout = async () => {
    await supabase.auth.signOut();
    navigate('/admin/login', { replace: true });
  };
  return (
    <div className="min-h-screen bg-zinc-100 lg:grid lg:grid-cols-[250px_minmax(0,1fr)]">
      <aside className="sticky top-0 hidden h-screen flex-col border-r border-zinc-200 bg-white lg:flex">
        <div className="flex items-center gap-2.5 border-b border-zinc-100 px-4 py-3">
          <img src="/brand/logo.webp" alt="" className="h-10 w-10 rounded-xl border-2 border-accent object-cover" />
          <span className="font-display text-lg leading-tight">Painel</span>
        </div>
        <div className="flex-1 overflow-y-auto"><SideNav /></div>
        <div className="flex flex-col gap-1 border-t border-zinc-100 p-2">
          <a href="/" target="_blank" rel="noopener noreferrer" className="flex h-10 items-center gap-2 rounded-xl px-3 text-sm font-semibold text-zinc-700 hover:bg-zinc-100"><ExternalLink className="h-4 w-4" />Ver cardápio</a>
          <button onClick={() => void logout()} className="flex h-10 items-center gap-2 rounded-xl px-3 text-sm font-semibold text-zinc-700 hover:bg-zinc-100"><LogOut className="h-4 w-4" />Sair</button>
        </div>
      </aside>

      <div className="min-w-0">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-2 border-b border-zinc-200 bg-white px-3 lg:px-6">
          <button onClick={() => setOpen(true)} aria-label="Abrir menu do painel" className="flex h-11 w-11 items-center justify-center rounded-xl hover:bg-zinc-100 lg:hidden"><Menu className="h-6 w-6" /></button>
          <NavLink to="/admin/pedidos" className="flex items-center gap-2 text-sm font-bold">
            {pending > 0 ? <span className="pulse-new rounded-full bg-brand px-3 py-1.5 text-white">{pending} {pending === 1 ? 'pedido aguardando' : 'pedidos aguardando'}</span> : <span className="text-zinc-500">Nenhum pedido aguardando</span>}
          </NavLink>
          <SoundButton />
        </header>
        <main className="mx-auto max-w-7xl p-3 sm:p-4 lg:p-6">
          <Routes>
            <Route index element={<Dashboard />} />
            <Route path="pedidos" element={<OrdersPage />} />
            <Route path="produtos" element={<ProductsPage />} />
            <Route path="categorias" element={<CategoriesPage />} />
            <Route path="adicionais" element={<AddonsPage />} />
            <Route path="clientes" element={<CustomersPage />} />
            <Route path="financeiro" element={<FinancePage />} />
            <Route path="entregas" element={<DeliveryPage />} />
            <Route path="relatorios" element={<ReportsPage />} />
            <Route path="aparencia" element={<AppearancePage />} />
            <Route path="configuracoes" element={<SettingsPage />} />
            <Route path="*" element={<Navigate to="/admin" replace />} />
          </Routes>
        </main>
      </div>

      {open && (
        <div className="fixed inset-0 z-50 bg-black/50 lg:hidden" onClick={() => setOpen(false)}>
          <aside className="h-full w-72 overflow-y-auto bg-white" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-zinc-100 px-4 py-2">
              <span className="font-display text-lg">Painel</span>
              <button onClick={() => setOpen(false)} aria-label="Fechar menu" className="flex h-11 w-11 items-center justify-center"><X className="h-6 w-6" /></button>
            </div>
            <SideNav onNavigate={() => setOpen(false)} />
            <div className="border-t border-zinc-100 p-2">
              <a href="/" target="_blank" rel="noopener noreferrer" className="flex h-11 items-center gap-2 rounded-xl px-3 text-sm font-semibold"><ExternalLink className="h-4 w-4" />Ver cardápio</a>
              <button onClick={() => void logout()} className="flex h-11 w-full items-center gap-2 rounded-xl px-3 text-sm font-semibold"><LogOut className="h-4 w-4" />Sair</button>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}

export default function AdminApp() {
  const { status } = useAdminSession();
  if (status === 'loading') return <Spinner label="Verificando acesso…" />;
  if (status !== 'admin') return <Navigate to="/admin/login" replace />;
  return (
    <LiveProvider>
      <Layout />
    </LiveProvider>
  );
}
