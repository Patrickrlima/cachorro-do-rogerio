import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

/** true quando o .env foi preenchido. Sem isso o app mostra instruções em vez de quebrar. */
export const isSupabaseConfigured = Boolean(url && anonKey && !url.includes('SEU-PROJETO'));

// Somente a chave pública (anon). A service_role NUNCA vai para o navegador.
export const supabase = createClient(url ?? 'http://localhost:54321', anonKey ?? 'public-anon-key', {
  auth: { persistSession: true, autoRefreshToken: true, storageKey: 'cdr-admin-auth' }
});

/** Converte erro do Supabase/Postgres em mensagem amigável. */
export function errorMessage(err: unknown): string {
  if (!err) return 'Algo deu errado.';
  const e = err as { message?: string; code?: string };
  if (e.message?.includes('Failed to fetch') || e.message?.includes('NetworkError')) {
    return 'Sem conexão com o servidor. Verifique sua internet e tente de novo.';
  }
  if (e.code === '42501' || e.message?.includes('row-level security')) return 'Sem permissão para esta ação.';
  return e.message ?? 'Algo deu errado.';
}
