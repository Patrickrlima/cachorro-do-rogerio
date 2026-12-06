import { useEffect, useMemo, useState } from 'react';
import { Copy, Pencil, Plus, Search, Archive, ArchiveRestore, Trash2 } from 'lucide-react';
import { supabase, errorMessage } from '@/lib/supabase';
import { useRows, persistOrder } from '@/services/adminApi';
import { formatBRL } from '@/lib/money';
import { slugify } from '@/lib/format';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { MoneyField, SelectField, TextArea, TextField, Toggle } from '@/components/ui/Field';
import { Alert, EmptyState, Spinner, useToast } from '@/components/ui/Feedback';
import { DeleteButton, ImageUpload, PageTitle, Pill, SortButtons } from '@/components/admin/ui';
import type { AddonGroup, Category, Product, ProductIngredient, ProductVariant } from '@/types/db';

type Draft = Partial<Product> & {
  variants: (Partial<ProductVariant> & { _key: string })[];
  ingredients: (Partial<ProductIngredient> & { _key: string })[];
  groupIds: string[];
};

const key = () => Math.random().toString(36).slice(2);
const blank = (categoryId: string | null): Draft => ({
  name: '', slug: '', short_description: '', description: '', image_url: null, price_cents: 0, promo_price_cents: null,
  category_id: categoryId, is_active: true, is_available: true, archived: false, is_featured: false, is_best_seller: false,
  variants: [], ingredients: [], groupIds: []
});

export default function ProductsPage() {
  const toast = useToast();
  const products = useRows<Product>('products', { order: [['sort_order'], ['name']] });
  const categories = useRows<Category>('categories', { order: [['sort_order']] });
  const groups = useRows<AddonGroup>('addon_groups', { order: [['sort_order']] });
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('');
  const [showArchived, setShowArchived] = useState(false);
  const [editing, setEditing] = useState<Draft | null>(null);

  const list = useMemo(() => {
    const term = q.trim().toLowerCase();
    return products.rows.filter((p) => (showArchived ? p.archived : !p.archived) && (!cat || p.category_id === cat) && (!term || p.name.toLowerCase().includes(term)));
  }, [products.rows, q, cat, showArchived]);

  const quick = async (p: Product, patch: Partial<Product>) => {
    products.setRows((rows) => rows.map((r) => (r.id === p.id ? { ...r, ...patch } : r)));
    const { error } = await supabase.from('products').update(patch).eq('id', p.id);
    if (error) {
      toast(errorMessage(error), 'error');
      void products.reload();
    }
  };

  const move = async (idx: number, dir: -1 | 1) => {
    const arr = [...list];
    const j = idx + dir;
    if (j < 0 || j >= arr.length) return;
    [arr[idx], arr[j]] = [arr[j], arr[idx]];
    const ids = arr.map((p) => p.id);
    products.setRows((rows) => {
      const order = new Map(ids.map((id, i) => [id, (i + 1) * 10]));
      return [...rows].map((r) => (order.has(r.id) ? { ...r, sort_order: order.get(r.id)! } : r)).sort((a, b) => a.sort_order - b.sort_order);
    });
    await persistOrder('products', ids);
  };

  const openEditor = async (p: Product | null, duplicate = false) => {
    if (!p) return setEditing(blank(cat || categories.rows[0]?.id || null));
    const [v, i, g] = await Promise.all([
      supabase.from('product_variants').select('*').eq('product_id', p.id).order('sort_order'),
      supabase.from('product_ingredients').select('*').eq('product_id', p.id).order('sort_order'),
      supabase.from('product_addon_groups').select('group_id').eq('product_id', p.id).order('sort_order')
    ]);
    const d: Draft = {
      ...p,
      variants: ((v.data ?? []) as ProductVariant[]).map((x) => ({ ...x, _key: key() })),
      ingredients: ((i.data ?? []) as ProductIngredient[]).map((x) => ({ ...x, _key: key() })),
      groupIds: ((g.data ?? []) as { group_id: string }[]).map((x) => x.group_id)
    };
    if (duplicate) {
      delete d.id;
      d.name = `${p.name} (cópia)`;
      d.slug = `${p.slug}-copia-${key().slice(0, 4)}`;
      d.variants = d.variants.map(({ id: _id, product_id: _p, ...rest }) => ({ ...rest, _key: key() }));
      d.ingredients = d.ingredients.map(({ id: _id, product_id: _p, ...rest }) => ({ ...rest, _key: key() }));
    }
    setEditing(d);
  };

  if (products.loading || categories.loading) return <Spinner />;

  return (
    <div>
      <PageTitle title="Produtos" subtitle={`${products.rows.filter((p) => !p.archived).length} no cardápio`} actions={<Button onClick={() => void openEditor(null)}><Plus className="h-4 w-4" />Novo produto</Button>} />
      {categories.rows.length === 0 && <div className="mb-3"><Alert kind="warning">Cadastre ao menos uma categoria antes dos produtos.</Alert></div>}
      <div className="mb-3 flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" aria-hidden />
          <input aria-label="Buscar produto" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar produto" className="field pl-9" />
        </div>
        <select aria-label="Categoria" value={cat} onChange={(e) => setCat(e.target.value)} className="field sm:w-56">
          <option value="">Todas as categorias</option>
          {categories.rows.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <Button variant="outline" onClick={() => setShowArchived((v) => !v)}>{showArchived ? 'Ver ativos' : 'Ver arquivados'}</Button>
      </div>

      {list.length === 0 ? (
        <EmptyState title={showArchived ? 'Nenhum produto arquivado' : 'Nenhum produto aqui'} text="Use “Novo produto” para cadastrar." />
      ) : (
        <ul className="flex flex-col gap-2">
          {list.map((p, idx) => (
            <li key={p.id} className="flex flex-wrap items-center gap-3 rounded-2xl border border-zinc-200 bg-white p-2.5">
              {!q && !showArchived && <SortButtons first={idx === 0} last={idx === list.length - 1} onUp={() => void move(idx, -1)} onDown={() => void move(idx, 1)} />}
              <div className="h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-accent">{p.image_url && <img src={p.image_url} alt="" className="h-full w-full object-cover" loading="lazy" />}</div>
              <div className="min-w-[160px] flex-1">
                <p className="font-bold">{p.name}</p>
                <p className="text-xs text-zinc-600">
                  {categories.rows.find((c) => c.id === p.category_id)?.name ?? 'Sem categoria'} ·{' '}
                  {p.promo_price_cents != null ? <><s>{formatBRL(p.price_cents)}</s> <b className="text-brand">{formatBRL(p.promo_price_cents)}</b></> : formatBRL(p.price_cents)}
                </p>
                <div className="mt-1 flex flex-wrap gap-1">
                  {!p.is_active && <Pill on={false}>Oculto</Pill>}
                  {p.is_featured && <Pill on>Destaque</Pill>}
                  {p.is_best_seller && <Pill on>Mais vendido</Pill>}
                </div>
              </div>
              <label className="flex items-center gap-2 text-sm font-semibold">
                <input type="checkbox" checked={p.is_available} onChange={(e) => void quick(p, { is_available: e.target.checked })} className="h-5 w-5 accent-[#18794E]" />
                {p.is_available ? 'Disponível' : 'Esgotado'}
              </label>
              <div className="flex gap-1">
                <button onClick={() => void openEditor(p)} aria-label={`Editar ${p.name}`} className="flex h-10 w-10 items-center justify-center rounded-lg hover:bg-zinc-100"><Pencil className="h-4 w-4" /></button>
                <button onClick={() => void openEditor(p, true)} aria-label={`Duplicar ${p.name}`} className="flex h-10 w-10 items-center justify-center rounded-lg hover:bg-zinc-100"><Copy className="h-4 w-4" /></button>
                <button onClick={() => void quick(p, { archived: !p.archived })} aria-label={p.archived ? 'Restaurar' : 'Arquivar'} className="flex h-10 w-10 items-center justify-center rounded-lg hover:bg-zinc-100">{p.archived ? <ArchiveRestore className="h-4 w-4" /> : <Archive className="h-4 w-4" />}</button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {editing && (
        <ProductEditor
          draft={editing}
          categories={categories.rows}
          groups={groups.rows}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            void products.reload();
          }}
        />
      )}
    </div>
  );
}

function ProductEditor({ draft, categories, groups, onClose, onSaved }: { draft: Draft; categories: Category[]; groups: AddonGroup[]; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const [d, setD] = useState<Draft>(draft);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [slugTouched, setSlugTouched] = useState(!!draft.id);
  const set = (p: Partial<Draft>) => setD((x) => ({ ...x, ...p }));

  useEffect(() => {
    if (!slugTouched) set({ slug: slugify(d.name ?? '') });
  }, [d.name, slugTouched]);

  const save = async () => {
    setError(null);
    if (!d.name?.trim()) return setError('Informe o nome.');
    if (!d.slug || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(d.slug)) return setError('Endereço (slug) inválido: use letras minúsculas, números e hífens.');
    if (d.promo_price_cents != null && d.promo_price_cents >= (d.price_cents ?? 0)) return setError('O preço promocional deve ser menor que o preço normal.');
    for (const v of d.variants) {
      if (!v.name?.trim()) return setError('Dê um nome para cada tamanho.');
      if (v.promo_price_cents != null && v.promo_price_cents >= (v.price_cents ?? 0)) return setError(`Promoção do tamanho "${v.name}" deve ser menor que o preço.`);
    }
    setSaving(true);
    try {
      const row = {
        category_id: d.category_id || null, name: d.name.trim(), slug: d.slug, short_description: d.short_description?.trim() || null,
        description: d.description?.trim() || null, image_url: d.image_url ?? null, price_cents: d.price_cents ?? 0,
        promo_price_cents: d.promo_price_cents ?? null, is_active: d.is_active ?? true, is_available: d.is_available ?? true,
        archived: d.archived ?? false, is_featured: d.is_featured ?? false, is_best_seller: d.is_best_seller ?? false,
        ...(d.id ? {} : { sort_order: 9999 })
      };
      const res = d.id ? await supabase.from('products').update(row).eq('id', d.id).select().single() : await supabase.from('products').insert(row).select().single();
      if (res.error) throw res.error;
      const id = (res.data as Product).id;

      // tamanhos
      const keepV = d.variants.filter((v) => v.id).map((v) => v.id!);
      const delV = supabase.from('product_variants').delete().eq('product_id', id);
      const r1 = keepV.length ? await delV.not('id', 'in', `(${keepV.join(',')})`) : await delV;
      if (r1.error) throw r1.error;
      for (const [i, v] of d.variants.entries()) {
        const vr = { product_id: id, name: v.name!.trim(), price_cents: v.price_cents ?? 0, promo_price_cents: v.promo_price_cents ?? null, is_active: v.is_active ?? true, sort_order: i };
        const r = v.id ? await supabase.from('product_variants').update(vr).eq('id', v.id) : await supabase.from('product_variants').insert(vr);
        if (r.error) throw r.error;
      }
      // ingredientes
      const keepI = d.ingredients.filter((x) => x.id).map((x) => x.id!);
      const delI = supabase.from('product_ingredients').delete().eq('product_id', id);
      const r2 = keepI.length ? await delI.not('id', 'in', `(${keepI.join(',')})`) : await delI;
      if (r2.error) throw r2.error;
      for (const [i, x] of d.ingredients.entries()) {
        if (!x.name?.trim()) continue;
        const ir = { product_id: id, name: x.name.trim(), is_removable: x.is_removable ?? true, sort_order: i };
        const r = x.id ? await supabase.from('product_ingredients').update(ir).eq('id', x.id) : await supabase.from('product_ingredients').insert(ir);
        if (r.error) throw r.error;
      }
      // grupos de adicionais
      const r3 = await supabase.from('product_addon_groups').delete().eq('product_id', id);
      if (r3.error) throw r3.error;
      if (d.groupIds.length) {
        const r4 = await supabase.from('product_addon_groups').insert(d.groupIds.map((g, i) => ({ product_id: id, group_id: g, sort_order: i })));
        if (r4.error) throw r4.error;
      }
      toast('Produto salvo', 'success');
      onSaved();
    } catch (e) {
      const msg = errorMessage(e);
      setError(msg.includes('duplicate key') ? 'Já existe um produto com esse endereço (slug). Mude o nome ou o slug.' : msg);
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    const { count } = await supabase.from('order_items').select('id', { count: 'exact', head: true }).eq('product_id', d.id!);
    if (count) {
      setError('Este produto já tem pedidos. Arquive em vez de excluir, para manter o histórico.');
      return;
    }
    const { error: err } = await supabase.from('products').delete().eq('id', d.id!);
    if (err) setError(errorMessage(err));
    else {
      toast('Produto excluído', 'success');
      onSaved();
    }
  };

  return (
    <Modal
      open
      wide
      onClose={onClose}
      title={d.id ? 'Editar produto' : 'Novo produto'}
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2 pb-1">
          {d.id ? <DeleteButton onConfirm={remove} /> : <span />}
          <div className="flex gap-2">
            <Button variant="ghost" onClick={onClose}>Cancelar</Button>
            <Button loading={saving} onClick={() => void save()}>Salvar</Button>
          </div>
        </div>
      }
    >
      <div className="grid gap-5 md:grid-cols-[240px_minmax(0,1fr)]">
        <div className="flex flex-col gap-3">
          <ImageUpload label="Foto" value={d.image_url ?? null} onChange={(url) => set({ image_url: url })} folder="produtos" />
          <Toggle label="Aparece no cardápio" checked={!!d.is_active} onChange={(v) => set({ is_active: v })} />
          <Toggle label="Disponível" hint="Desligado = esgotado" checked={!!d.is_available} onChange={(v) => set({ is_available: v })} />
          <Toggle label="Destaque" checked={!!d.is_featured} onChange={(v) => set({ is_featured: v })} />
          <Toggle label="Selo “Mais vendido”" checked={!!d.is_best_seller} onChange={(v) => set({ is_best_seller: v })} />
        </div>
        <div className="flex flex-col gap-3">
          <TextField label="Nome" value={d.name ?? ''} onChange={(e) => set({ name: e.target.value })} maxLength={80} />
          <TextField label="Endereço da página" hint={`/produto/${d.slug || '...'}`} value={d.slug ?? ''} onChange={(e) => { setSlugTouched(true); set({ slug: slugify(e.target.value) }); }} />
          <SelectField label="Categoria" value={d.category_id ?? ''} onChange={(e) => set({ category_id: e.target.value || null })}>
            <option value="">Sem categoria</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </SelectField>
          <div className="grid grid-cols-2 gap-3">
            <MoneyField label="Preço" valueCents={d.price_cents ?? 0} onChangeCents={(v) => set({ price_cents: v ?? 0 })} />
            <MoneyField label="Preço promocional" optional allowEmpty valueCents={d.promo_price_cents ?? null} onChangeCents={(v) => set({ promo_price_cents: v })} />
          </div>
          <TextField label="Descrição resumida" hint="Aparece no card do cardápio" value={d.short_description ?? ''} onChange={(e) => set({ short_description: e.target.value })} maxLength={140} />
          <TextArea label="Descrição completa" optional value={d.description ?? ''} onChange={(e) => set({ description: e.target.value })} maxLength={800} />

          <fieldset className="rounded-xl border border-zinc-200 p-3">
            <legend className="px-1 text-sm font-extrabold">Tamanhos</legend>
            <p className="mb-2 text-xs text-zinc-600">Se cadastrar tamanhos, o cliente escolhe um e o preço vem do tamanho.</p>
            {d.variants.map((v, i) => (
              <div key={v._key} className="mb-2 grid grid-cols-[minmax(0,1fr)_110px_110px_40px] items-end gap-2">
                <TextField label="Nome" value={v.name ?? ''} onChange={(e) => set({ variants: d.variants.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)) })} />
                <MoneyField label="Preço" valueCents={v.price_cents ?? 0} onChangeCents={(val) => set({ variants: d.variants.map((x, j) => (j === i ? { ...x, price_cents: val ?? 0 } : x)) })} />
                <MoneyField label="Promo" allowEmpty valueCents={v.promo_price_cents ?? null} onChangeCents={(val) => set({ variants: d.variants.map((x, j) => (j === i ? { ...x, promo_price_cents: val } : x)) })} />
                <button type="button" aria-label="Remover tamanho" onClick={() => set({ variants: d.variants.filter((_, j) => j !== i) })} className="flex h-12 w-10 items-center justify-center rounded-lg text-red-700 hover:bg-red-50"><Trash2 className="h-4 w-4" /></button>
              </div>
            ))}
            <Button size="sm" variant="outline" onClick={() => set({ variants: [...d.variants, { _key: key(), name: '', price_cents: d.price_cents ?? 0, is_active: true }] })}><Plus className="h-4 w-4" />Tamanho</Button>
          </fieldset>

          <fieldset className="rounded-xl border border-zinc-200 p-3">
            <legend className="px-1 text-sm font-extrabold">Ingredientes</legend>
            <p className="mb-2 text-xs text-zinc-600">Marque “removível” para o cliente poder pedir sem.</p>
            {d.ingredients.map((x, i) => (
              <div key={x._key} className="mb-2 flex items-center gap-2">
                <input aria-label="Ingrediente" className="field" value={x.name ?? ''} onChange={(e) => set({ ingredients: d.ingredients.map((y, j) => (j === i ? { ...y, name: e.target.value } : y)) })} />
                <label className="flex shrink-0 items-center gap-1.5 text-sm"><input type="checkbox" checked={x.is_removable ?? true} onChange={(e) => set({ ingredients: d.ingredients.map((y, j) => (j === i ? { ...y, is_removable: e.target.checked } : y)) })} className="h-4 w-4" />removível</label>
                <button type="button" aria-label="Remover ingrediente" onClick={() => set({ ingredients: d.ingredients.filter((_, j) => j !== i) })} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-red-700 hover:bg-red-50"><Trash2 className="h-4 w-4" /></button>
              </div>
            ))}
            <Button size="sm" variant="outline" onClick={() => set({ ingredients: [...d.ingredients, { _key: key(), name: '', is_removable: true }] })}><Plus className="h-4 w-4" />Ingrediente</Button>
          </fieldset>

          <fieldset className="rounded-xl border border-zinc-200 p-3">
            <legend className="px-1 text-sm font-extrabold">Grupos de adicionais</legend>
            {groups.length === 0 ? (
              <p className="text-sm text-zinc-600">Nenhum grupo criado. Crie em Adicionais.</p>
            ) : (
              <div className="grid gap-1 sm:grid-cols-2">
                {groups.map((g) => (
                  <label key={g.id} className="flex min-h-10 items-center gap-2 text-sm">
                    <input type="checkbox" className="h-4 w-4" checked={d.groupIds.includes(g.id)} onChange={(e) => set({ groupIds: e.target.checked ? [...d.groupIds, g.id] : d.groupIds.filter((x) => x !== g.id) })} />
                    {g.name}{!g.is_active && ' (inativo)'}
                  </label>
                ))}
              </div>
            )}
          </fieldset>
          {error && <Alert kind="error">{error}</Alert>}
        </div>
      </div>
    </Modal>
  );
}
