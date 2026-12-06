import { useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase, isSupabaseConfigured } from '@/lib/supabase';

type Status = 'loading' | 'anon' | 'forbidden' | 'admin';

/** Sessão do Supabase Auth + verificação de papel administrativo no banco. */
export function useAdminSession() {
  const [session, setSession] = useState<Session | null>(null);
  const [status, setStatus] = useState<Status>('loading');

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setStatus('anon');
      return;
    }
    let alive = true;
    const check = async (s: Session | null) => {
      setSession(s);
      if (!s) return alive && setStatus('anon');
      const { data } = await supabase.rpc('is_admin');
      if (alive) setStatus(data ? 'admin' : 'forbidden');
    };
    void supabase.auth.getSession().then(({ data }) => check(data.session));
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => void check(s));
    return () => {
      alive = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  return { session, status };
}
