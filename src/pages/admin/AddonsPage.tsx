import { useState } from 'react';
import { Pencil, Plus } from 'lucide-react';
import { useRows, saveRow, deleteRow, persistOrder, errorMessage } from '@/services/adminApi';
import { formatBRL } from '@/lib/money';
import { groupHint } from '@/lib/pricing';
import { supabase } from '@/lib/supabase';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { MoneyField, TextField, Toggle } from '@/components/ui/Field';
import { Alert, EmptyState, Spinner, useToast } from '@/components/ui/Feedback';
import { DeleteButton, PageTitle, Pill, Segmented, SortButtons } from '@/components/admin/ui';
import type { Addon, AddonGroup } from '@/types/db';

export default function AddonsPage() {
  const toast = useToast();
  const groups = useRows<AddonGroup>('addon_groups', { order: [['sort_order'], ['name']] });
  const addons = useRows<Addon>('addons', { order: [['sort_order'], ['name']] });
  const [g, setG] = useState<Partial<AddonGroup> | null>(null);
  const [a, setA] = useState<Partial<Addon> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const saveGroup = async () => {
    if (!g?.name?.trim()) return setError('Informe o nome do grupo.');
    const single = g.selection_type === 'single';
    const max = single ? 1 : Math.max(1, g.max_select ?? 1);
    const min = Math.min(g.min_select ?? 0, max);
    setSaving(true);
    try {
      await saveRow<AddonGroup>('addon_groups', {
        id: g.id, name: g.name.trim(), description: g.description?.trim() || null, selection_type: single ? 'single' : 'multiple',
        min_select: g.is_required ? Math.max(1, min) : min, max_select: max, is_required: !!g.is_required, is_active: g.is_active ?? true,
        ...(g.id ? {} : { sort_order: (groups.rows.length + 1) * 10 })
      });
      setG(null);
      toast('Grupo salvo', 'success');
      void groups.reload();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  const saveAddon = async () => {
    if (!a?.name?.trim()) return setError('Informe o nome do adicional.');
    setSaving(true);
    try {
      await saveRow<Addon>('addons', {
        id: a.id, group_id: a.group_id, name: a.name.trim(), price_cents: a.price_cents ?? 0, max_quantity: Math.min(20, Math.max(1, a.max_quantity ?? 1)),
        is_active: a.is_active ?? true, is_available: a.is_available ?? true,
        ...(a.id ? {} : { sort_order: (addons.rows.filter((x) => x.group_id === a.group_id).length + 1) * 10 })
      });
      setA(null);
      toast('Adicional salvo', 'success');
      void addons.reload();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  const quick = async (x: Addon, patch: Partial<Addon>) => {
    addons.setRows((r) => r.map((y) => (y.id === x.id ? { ...y, ...patch } : y)));
    const { error: err } = await supabase.from('addons').update(patch).eq('id', x.id);
    if (err) toast(errorMessage(err), 'error');
  };

  const moveAddon = async (list: Addon[], i: number, dir: -1 | 1) => {
    const arr = [...list];
    [arr[i], arr[i + dir]] = [arr[i + dir], arr[i]];
    await persistOrder('addons', arr.map((x) => x.id));
    void addons.reload();
  };

  if (groups.loading || addons.loading) return <Spinner />;
  return (
    <div>
      <PageTitle
        title="Adicionais"
        subtitle="Crie grupos (ex.: Adicionais, Molhos, Escolha a bebida) e depois vincule aos produtos."
        actions={<Button onClick={() => { setError(null); setG({ selection_type: 'multiple', min_select: 0, max_select: 5, is_active: true }); }}><Plus className="h-4 w-4" />Novo grupo</Button>}
      />
      {groups.rows.length === 0 && <EmptyState title="Nenhum grupo de adicionais" text="Exemplo: “Adicionais” (múltipla, até 5) com Bacon, Cheddar, Catupiry." />}
      <div className="grid gap-4 lg:grid-cols-2">
        {groups.rows.map((grp) => {
          const list = addons.rows.filter((x) => x.group_id === grp.id);
          return (
            <section key={grp.id} className="rounded-2xl border border-zinc-200 bg-white">
              <div className="flex items-start justify-between gap-2 border-b border-zinc-100 p-3">
                <div>
                  <p className="font-extrabold">{grp.name} {!grp.is_active && <Pill on={false}>Inativo</Pill>}</p>
                  <p className="text-xs text-zinc-600">{grp.selection_type === 'single' ? 'Seleção única' : 'Seleção múltipla'} · {groupHint(grp)}</p>
                </div>
                <button onClick={() => { setError(null); setG(grp); }} aria-label={`Editar grupo ${grp.name}`} className="flex h-10 w-10 items-center justify-center rounded-lg hover:bg-zinc-100"><Pencil className="h-4 w-4" /></button>
              </div>
              <ul className="divide-y divide-zinc-100">
                {list.map((x, i) => (
                  <li key={x.id} className="flex items-center gap-2 px-2 py-1.5 text-sm">
                    <SortButtons first={i === 0} last={i === list.length - 1} onUp={() => void moveAddon(list, i, -1)} onDown={() => void moveAddon(list, i, 1)} />
                    <span className={`flex-1 ${x.is_available ? '' : 'text-zinc-500 line-through'}`}>{x.name}</span>
                    <span className="w-20 text-right font-semibold">{x.price_cents ? formatBRL(x.price_cents) : 'Grátis'}</span>
                    <label className="flex items-center gap-1 text-xs"><input type="checkbox" checked={x.is_available} onChange={(e) => void quick(x, { is_available: e.target.checked })} className="h-4 w-4" />disp.</label>
                    <button onClick={() => { setError(null); setA(x); }} aria-label={`Editar ${x.name}`} className="flex h-9 w-9 items-center justify-center rounded-lg hover:bg-zinc-100"><Pencil className="h-4 w-4" /></button>
                  </li>
                ))}
              </ul>
              <div className="p-2">
                <Button size="sm" variant="outline" onClick={() => { setError(null); setA({ group_id: grp.id, price_cents: 0, max_quantity: 1, is_active: true, is_available: true }); }}><Plus className="h-4 w-4" />Adicional</Button>
              </div>
            </section>
          );
        })}
      </div>

      {g && (
        <Modal open onClose={() => setG(null)} title={g.id ? 'Editar grupo' : 'Novo grupo'} footer={
          <div className="flex items-center justify-between pb-1">
            {g.id ? <DeleteButton onConfirm={async () => { try { await deleteRow('addon_groups', g.id!); setG(null); void groups.reload(); void addons.reload(); } catch (e) { setError(errorMessage(e)); } }} /> : <span />}
            <Button loading={saving} onClick={() => void saveGroup()}>Salvar</Button>
          </div>
        }>
          <div className="flex flex-col gap-3">
            <TextField label="Nome do grupo" value={g.name ?? ''} onChange={(e) => setG({ ...g, name: e.target.value })} placeholder="Ex.: Adicionais" maxLength={60} />
            <TextField label="Descrição" optional value={g.description ?? ''} onChange={(e) => setG({ ...g, description: e.target.value })} maxLength={140} />
            <div>
              <span className="label">Tipo de seleção</span>
              <Segmented label="Tipo de seleção" value={g.selection_type ?? 'multiple'} onChange={(v) => setG({ ...g, selection_type: v })} options={[{ value: 'multiple', label: 'Múltipla' }, { value: 'single', label: 'Única' }]} />
            </div>
            {g.selection_type !== 'single' && (
              <div className="grid grid-cols-2 gap-3">
                <TextField label="Mínimo" type="number" min={0} value={g.min_select ?? 0} onChange={(e) => setG({ ...g, min_select: Math.max(0, Number(e.target.value)) })} />
                <TextField label="Máximo" type="number" min={1} value={g.max_select ?? 1} onChange={(e) => setG({ ...g, max_select: Math.max(1, Number(e.target.value)) })} />
              </div>
            )}
            <Toggle label="Obrigatório" hint="O cliente precisa escolher ao menos 1" checked={!!g.is_required} onChange={(v) => setG({ ...g, is_required: v })} />
            <Toggle label="Ativo" checked={g.is_active ?? true} onChange={(v) => setG({ ...g, is_active: v })} />
            {error && <Alert kind="error">{error}</Alert>}
          </div>
        </Modal>
      )}

      {a && (
        <Modal open onClose={() => setA(null)} title={a.id ? 'Editar adicional' : 'Novo adicional'} footer={
          <div className="flex items-center justify-between pb-1">
            {a.id ? <DeleteButton onConfirm={async () => { try { await deleteRow('addons', a.id!); setA(null); void addons.reload(); } catch (e) { setError(errorMessage(e)); } }} /> : <span />}
            <Button loading={saving} onClick={() => void saveAddon()}>Salvar</Button>
          </div>
        }>
          <div className="flex flex-col gap-3">
            <TextField label="Nome" value={a.name ?? ''} onChange={(e) => setA({ ...a, name: e.target.value })} placeholder="Ex.: Bacon" maxLength={60} />
            <MoneyField label="Preço" hint="Deixe 0,00 para adicional gratuito" valueCents={a.price_cents ?? 0} onChangeCents={(v) => setA({ ...a, price_cents: v ?? 0 })} />
            <TextField label="Quantidade máxima por lanche" type="number" min={1} max={20} value={a.max_quantity ?? 1} onChange={(e) => setA({ ...a, max_quantity: Number(e.target.value) })} />
            <Toggle label="Disponível" hint="Desligado = esgotado hoje" checked={a.is_available ?? true} onChange={(v) => setA({ ...a, is_available: v })} />
            <Toggle label="Ativo" checked={a.is_active ?? true} onChange={(v) => setA({ ...a, is_active: v })} />
            {error && <Alert kind="error">{error}</Alert>}
          </div>
        </Modal>
      )}
    </div>
  );
}
