import { useState } from 'react';
import { Pencil, Plus } from 'lucide-react';
import { useRows, saveRow, deleteRow, persistOrder, errorMessage } from '@/services/adminApi';
import { slugify } from '@/lib/format';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { TextField, Toggle } from '@/components/ui/Field';
import { Alert, EmptyState, Spinner, useToast } from '@/components/ui/Feedback';
import { DeleteButton, PageTitle, Pill, SortButtons } from '@/components/admin/ui';
import { supabase } from '@/lib/supabase';
import type { Category } from '@/types/db';

export default function CategoriesPage() {
  const toast = useToast();
  const { rows, setRows, loading, reload } = useRows<Category>('categories', { order: [['sort_order'], ['name']] });
  const [edit, setEdit] = useState<Partial<Category> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const move = async (i: number, dir: -1 | 1) => {
    const arr = [...rows];
    [arr[i], arr[i + dir]] = [arr[i + dir], arr[i]];
    setRows(arr);
    await persistOrder('categories', arr.map((c) => c.id));
  };

  const save = async () => {
    if (!edit?.name?.trim()) return setError('Informe o nome.');
    setSaving(true);
    setError(null);
    try {
      await saveRow<Category>('categories', {
        id: edit.id, name: edit.name.trim(), slug: edit.slug || slugify(edit.name), description: edit.description?.trim() || null,
        is_active: edit.is_active ?? true, ...(edit.id ? {} : { sort_order: (rows.length + 1) * 10 })
      });
      toast('Categoria salva', 'success');
      setEdit(null);
      void reload();
    } catch (e) {
      const m = errorMessage(e);
      setError(m.includes('duplicate') ? 'Já existe uma categoria com esse nome/endereço.' : m);
    } finally {
      setSaving(false);
    }
  };

  const remove = async (c: Category) => {
    const { count } = await supabase.from('products').select('id', { count: 'exact', head: true }).eq('category_id', c.id);
    if (count) {
      setError(`Mova ou arquive os ${count} produto(s) desta categoria antes de excluir. Ou apenas desative a categoria.`);
      return;
    }
    try {
      await deleteRow('categories', c.id);
      setEdit(null);
      void reload();
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  if (loading) return <Spinner />;
  return (
    <div>
      <PageTitle title="Categorias" subtitle="A ordem aqui é a ordem do cardápio." actions={<Button onClick={() => { setError(null); setEdit({ is_active: true }); }}><Plus className="h-4 w-4" />Nova categoria</Button>} />
      {rows.length === 0 ? (
        <EmptyState title="Nenhuma categoria" />
      ) : (
        <ul className="flex flex-col gap-2">
          {rows.map((c, i) => (
            <li key={c.id} className="flex items-center gap-3 rounded-2xl border border-zinc-200 bg-white p-2.5">
              <SortButtons first={i === 0} last={i === rows.length - 1} onUp={() => void move(i, -1)} onDown={() => void move(i, 1)} />
              <div className="flex-1">
                <p className="font-bold">{c.name}</p>
                {c.description && <p className="text-xs text-zinc-600">{c.description}</p>}
              </div>
              <Pill on={c.is_active}>{c.is_active ? 'Ativa' : 'Oculta'}</Pill>
              <button onClick={() => { setError(null); setEdit(c); }} aria-label={`Editar ${c.name}`} className="flex h-10 w-10 items-center justify-center rounded-lg hover:bg-zinc-100"><Pencil className="h-4 w-4" /></button>
            </li>
          ))}
        </ul>
      )}
      {edit && (
        <Modal
          open
          onClose={() => setEdit(null)}
          title={edit.id ? 'Editar categoria' : 'Nova categoria'}
          footer={
            <div className="flex items-center justify-between pb-1">
              {edit.id ? <DeleteButton onConfirm={() => remove(edit as Category)} /> : <span />}
              <Button loading={saving} onClick={() => void save()}>Salvar</Button>
            </div>
          }
        >
          <div className="flex flex-col gap-3">
            <TextField label="Nome" value={edit.name ?? ''} onChange={(e) => setEdit({ ...edit, name: e.target.value, ...(edit.id ? {} : { slug: slugify(e.target.value) }) })} maxLength={60} />
            <TextField label="Descrição" optional value={edit.description ?? ''} onChange={(e) => setEdit({ ...edit, description: e.target.value })} maxLength={160} />
            <Toggle label="Visível no cardápio" checked={edit.is_active ?? true} onChange={(v) => setEdit({ ...edit, is_active: v })} />
            {error && <Alert kind="error">{error}</Alert>}
          </div>
        </Modal>
      )}
    </div>
  );
}
