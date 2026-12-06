import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { loadCatalog, type Catalog } from '@/services/catalog';
import { isStoreOpen, todayHoursLabel } from '@/lib/hours';
import { applyTheme } from '@/lib/theme';
import { setFavicon } from '@/lib/seo';
import { errorMessage, isSupabaseConfigured } from '@/lib/supabase';

interface StoreContextValue {
  catalog: Catalog | null;
  loading: boolean;
  error: string | null;
  isOpen: boolean;
  todayHours: string | null;
  reload: () => Promise<void>;
}

const StoreContext = createContext<StoreContextValue | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);

  const reload = useCallback(async () => {
    if (!isSupabaseConfigured) {
      setError('Supabase não configurado. Preencha o arquivo .env.local (veja o README).');
      setLoading(false);
      return;
    }
    try {
      const c = await loadCatalog();
      setCatalog(c);
      setError(null);
      applyTheme(c.settings);
      setFavicon(c.settings.favicon_url);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload();
    // reavalia aberto/fechado a cada minuto e recarrega preços ao voltar para a aba
    const t = setInterval(() => setTick((n) => n + 1), 60_000);
    const onFocus = () => document.visibilityState === 'visible' && void reload();
    document.addEventListener('visibilitychange', onFocus);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', onFocus);
    };
  }, [reload]);

  const value = useMemo<StoreContextValue>(() => {
    const open = catalog ? isStoreOpen(catalog.settings, catalog.hours, catalog.special) : false;
    const today = catalog ? todayHoursLabel(catalog.settings, catalog.hours, catalog.special) : null;
    return { catalog, loading, error, isOpen: open, todayHours: today, reload };
    // tick força o recálculo do horário
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [catalog, loading, error, reload, tick]);

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore fora do StoreProvider');
  return ctx;
}
