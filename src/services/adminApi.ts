import { useCallback, useEffect, useState } from 'react';
import { supabase, errorMessage } from '@/lib/supabase';

/** Carrega uma tabela inteira (painel) e oferece recarregar. */
export function useRows<T>(table: string, opts: { order?: [string, boolean?][]; select?: string } = {}) {
  const [rows, setRows] = useState<T[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const key = JSON.stringify([table, opts.order, opts.select]);

  const reload = useCallback(async () => {
    setLoading(true);
    let q = supabase.from(table).select(opts.select ?? '*');
    for (const [col, asc] of opts.order ?? []) q = q.order(col, { ascending: asc ?? true });
    const { data, error: err } = await q;
    if (err) setError(errorMessage(err));
    else {
      setRows((data ?? []) as T[]);
      setError(null);
    }
    setLoading(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  useEffect(() => {
    void reload();
  }, [reload]);
  return { rows, setRows, loading, error, reload };
}

export async function saveRow<T extends { id?: string }>(table: string, row: Partial<T>): Promise<T> {
  const { id, ...rest } = row as Record<string, unknown> & { id?: string };
  const q = id ? supabase.from(table).update(rest).eq('id', id).select().single() : supabase.from(table).insert(rest).select().single();
  const { data, error } = await q;
  if (error) throw error;
  return data as T;
}

export async function deleteRow(table: string, id: string) {
  const { error } = await supabase.from(table).delete().eq('id', id);
  if (error) throw error;
}

/** Troca a ordem de dois itens (botões subir/descer). */
export async function swapOrder(table: string, a: { id: string; sort_order: number }, b: { id: string; sort_order: number }) {
  const ao = a.sort_order === b.sort_order ? b.sort_order + 1 : b.sort_order;
  const r1 = await supabase.from(table).update({ sort_order: ao }).eq('id', a.id);
  const r2 = await supabase.from(table).update({ sort_order: a.sort_order }).eq('id', b.id);
  if (r1.error) throw r1.error;
  if (r2.error) throw r2.error;
}

/** Renumera a ordem (10, 20, 30…) depois de mover itens. */
export async function persistOrder(table: string, ids: string[]) {
  await Promise.all(ids.map((id, i) => supabase.from(table).update({ sort_order: (i + 1) * 10 }).eq('id', id)));
}

export { errorMessage };
