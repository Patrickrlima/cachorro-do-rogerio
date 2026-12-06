import { useCallback, useEffect, useState } from 'react';
import { supabase, errorMessage } from '@/lib/supabase';
import type { StoreSettings } from '@/types/db';

/** Lê e salva a linha única de configurações da loja. */
export function useAdminSettings() {
  const [settings, setSettings] = useState<StoreSettings | null>(null);
  const [draft, setDraft] = useState<Partial<StoreSettings>>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void supabase.from('store_settings').select('*').eq('id', 1).single().then(({ data, error: err }) => {
      if (err) setError(errorMessage(err));
      setSettings(data as StoreSettings);
    });
  }, []);

  const value = { ...(settings ?? {}), ...draft } as StoreSettings;
  const set = useCallback((p: Partial<StoreSettings>) => setDraft((d) => ({ ...d, ...p })), []);
  const dirty = Object.keys(draft).length > 0;

  const save = useCallback(async () => {
    setSaving(true);
    setError(null);
    const { data, error: err } = await supabase.from('store_settings').update(draft).eq('id', 1).select().single();
    setSaving(false);
    if (err) {
      setError(errorMessage(err));
      return false;
    }
    setSettings(data as StoreSettings);
    setDraft({});
    return true;
  }, [draft]);

  return { settings: settings ? value : null, set, save, saving, error, dirty };
}
