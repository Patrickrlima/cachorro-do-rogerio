import { useState } from 'react';
import { Plus, Pencil } from 'lucide-react';
import { useAdminSettings } from '@/hooks/useAdminSettings';
import { useRows, saveRow, deleteRow, persistOrder, errorMessage } from '@/services/adminApi';
import { applyTheme, readableOn } from '@/lib/theme';
import { onlyDigits } from '@/lib/format';
import { Button } from '@/components/ui/Button';
import { TextArea, TextField, Toggle } from '@/components/ui/Field';
import { Alert, Spinner, useToast } from '@/components/ui/Feedback';
import { Modal } from '@/components/ui/Modal';
import { DeleteButton, ImageUpload, PageTitle, Panel, Pill, SortButtons } from '@/components/admin/ui';
import { SaveBar } from '@/components/admin/SaveBar';
import type { Banner, StoreSettings } from '@/types/db';

const WEEKDAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

function ColorField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="flex items-center gap-3">
      <input type="color" value={value} onChange={(e) => onChange(e.target.value.toUpperCase())} className="h-12 w-14 cursor-pointer rounded-xl border border-zinc-300 bg-white p-1" />
      <span className="flex flex-col">
        <span className="text-sm font-bold">{label}</span>
        <span className="font-mono text-xs text-zinc-600">{value}</span>
      </span>
    </label>
  );
}

export default function AppearancePage() {
  const toast = useToast();
  const { settings: s, set, save, saving, error, dirty } = useAdminSettings();
  const banners = useRows<Banner>('banners', { order: [['sort_order']] });
  const [b, setB] = useState<Partial<Banner> | null>(null);
  const [err, setErr] = useState<string | null>(null);

  if (!s) return <Spinner />;
  const setColor = (k: keyof Pick<StoreSettings, 'color_primary' | 'color_secondary' | 'color_button' | 'color_background'>, v: string) => {
    set({ [k]: v });
    applyTheme({ ...s, [k]: v }); // pré-visualização imediata
  };

  const saveBanner = async () => {
    if (!b?.image_mobile_url && !b?.image_desktop_url) return setErr('Envie ao menos uma imagem.');
    try {
      await saveRow<Banner>('banners', { id: b.id, title: b.title?.trim() || null, subtitle: b.subtitle?.trim() || null, cta_label: b.cta_label?.trim() || null, cta_url: b.cta_url?.trim() || null, image_desktop_url: b.image_desktop_url ?? null, image_mobile_url: b.image_mobile_url ?? null, weekdays: b.weekdays?.length ? [...b.weekdays].sort() : null, is_active: b.is_active ?? true, ...(b.id ? {} : { sort_order: (banners.rows.length + 1) * 10 }) });
      setB(null);
      void banners.reload();
    } catch (e) { setErr(errorMessage(e)); }
  };
  const move = async (i: number, dir: -1 | 1) => {
    const arr = [...banners.rows];
    [arr[i], arr[i + dir]] = [arr[i + dir], arr[i]];
    banners.setRows(arr);
    await persistOrder('banners', arr.map((x) => x.id));
  };

  const contrastWarn = readableOn(s.color_button) !== '#FFFFFF';

  return (
    <div className="flex flex-col gap-4 pb-24">
      <PageTitle title="Aparência" subtitle="Mude a identidade visual sem mexer no código." />
      {error && <Alert kind="error">{error}</Alert>}
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Identidade">
          <div className="flex flex-col gap-3">
            <TextField label="Nome do estabelecimento" value={s.name} onChange={(e) => set({ name: e.target.value })} maxLength={60} />
            <TextField label="Slogan" optional value={s.slogan ?? ''} onChange={(e) => set({ slogan: e.target.value })} maxLength={90} />
            <TextArea label="Descrição institucional" optional hint="Usada no rodapé e no Google." value={s.description ?? ''} onChange={(e) => set({ description: e.target.value })} maxLength={300} />
          </div>
        </Panel>
        <Panel title="Cores">
          <div className="grid grid-cols-2 gap-4">
            <ColorField label="Cor principal" value={s.color_primary} onChange={(v) => setColor('color_primary', v)} />
            <ColorField label="Cor secundária" value={s.color_secondary} onChange={(v) => setColor('color_secondary', v)} />
            <ColorField label="Cor dos botões" value={s.color_button} onChange={(v) => setColor('color_button', v)} />
            <ColorField label="Cor de fundo" value={s.color_background} onChange={(v) => setColor('color_background', v)} />
          </div>
          {contrastWarn && <div className="mt-3"><Alert kind="warning">A cor dos botões está clara demais para texto branco. Escolha um tom mais escuro.</Alert></div>}
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <span className="rounded-xl px-4 py-2.5 font-bold text-white" style={{ background: s.color_primary }}>Topo</span>
            <span className="rounded-xl px-4 py-2.5 font-bold" style={{ background: s.color_secondary, color: readableOn(s.color_secondary) }}>Destaque</span>
            <span className="rounded-xl px-4 py-2.5 font-bold text-white" style={{ background: s.color_button }}>Botão</span>
          </div>
        </Panel>
      </div>
      <Panel title="Imagens da marca">
        <div className="grid gap-4 sm:grid-cols-3">
          <ImageUpload label="Logotipo" folder="marca" maxSize={600} aspect="aspect-square" value={s.logo_url} onChange={(url) => set({ logo_url: url })} />
          <ImageUpload label="Favicon (ícone da aba)" folder="marca" maxSize={192} aspect="aspect-square" value={s.favicon_url} onChange={(url) => set({ favicon_url: url })} />
          <ImageUpload label="Imagem de compartilhamento (1200×630)" folder="marca" maxSize={1200} aspect="aspect-[1200/630]" value={s.og_image_url} onChange={(url) => set({ og_image_url: url })} />
        </div>
        <p className="mt-3 text-xs text-zinc-600">O ícone do app instalado (PWA) fica em /public/icons-*.png — troque os arquivos se mudar o logotipo.</p>
      </Panel>
      <Panel title="Banners" actions={<Button size="sm" onClick={() => { setErr(null); setB({ is_active: true }); }}><Plus className="h-4 w-4" />Banner</Button>}>
        {banners.rows.length === 0 ? <p className="text-sm text-zinc-600">Sem banners: o topo mostra o logo e o slogan.</p> : (
          <ul className="flex flex-col gap-2">
            {banners.rows.map((x, i) => (
              <li key={x.id} className="flex items-center gap-3 rounded-xl border border-zinc-200 p-2">
                <SortButtons first={i === 0} last={i === banners.rows.length - 1} onUp={() => void move(i, -1)} onDown={() => void move(i, 1)} />
                <img src={x.image_mobile_url || x.image_desktop_url || ''} alt="" className="h-14 w-20 rounded-lg object-cover" />
                <span className="flex-1 text-sm font-bold">{x.title || 'Sem título'}<span className="block text-xs font-medium text-zinc-600">{x.weekdays?.length ? x.weekdays.map((d) => WEEKDAYS[d]).join(', ') : 'Todos os dias'}</span></span>
                <Pill on={x.is_active}>{x.is_active ? 'Ativo' : 'Inativo'}</Pill>
                <button onClick={() => { setErr(null); setB(x); }} aria-label="Editar banner" className="flex h-10 w-10 items-center justify-center rounded-lg hover:bg-zinc-100"><Pencil className="h-4 w-4" /></button>
              </li>
            ))}
          </ul>
        )}
      </Panel>
      <Panel title="Contato e endereço">
        <div className="grid gap-3 sm:grid-cols-2">
          <TextField label="Instagram (link)" value={s.instagram_url ?? ''} onChange={(e) => set({ instagram_url: e.target.value.trim() || null })} placeholder="https://www.instagram.com/..." />
          <TextField label="WhatsApp da loja" hint="Com DDD. Ex.: 51 99961-0658" value={s.whatsapp_number ?? ''} onChange={(e) => { const d = onlyDigits(e.target.value); set({ whatsapp_number: d ? (d.startsWith('55') && d.length >= 12 ? d : `55${d}`) : null }); }} />
          <TextField label="Endereço" value={s.address ?? ''} onChange={(e) => set({ address: e.target.value })} />
          <div className="grid grid-cols-[1fr_80px] gap-3">
            <TextField label="Cidade" value={s.city ?? ''} onChange={(e) => set({ city: e.target.value })} />
            <TextField label="UF" value={s.state ?? ''} onChange={(e) => set({ state: e.target.value.toUpperCase().slice(0, 2) })} />
          </div>
          <div className="sm:col-span-2"><TextField label="Link do Google Maps" optional value={s.maps_url ?? ''} onChange={(e) => set({ maps_url: e.target.value.trim() || null })} placeholder="https://maps.app.goo.gl/..." /></div>
        </div>
      </Panel>

      {b && (
        <Modal open wide onClose={() => setB(null)} title={b.id ? 'Editar banner' : 'Novo banner'} footer={
          <div className="flex items-center justify-between pb-1">
            {b.id ? <DeleteButton onConfirm={async () => { await deleteRow('banners', b.id!); setB(null); void banners.reload(); }} /> : <span />}
            <Button onClick={() => void saveBanner()}>Salvar</Button>
          </div>
        }>
          <div className="grid gap-4 sm:grid-cols-2">
            <ImageUpload label="Imagem para celular" folder="banners" maxSize={900} aspect="aspect-square" value={b.image_mobile_url ?? null} onChange={(url) => setB({ ...b, image_mobile_url: url })} />
            <ImageUpload label="Imagem para computador" folder="banners" maxSize={1600} aspect="aspect-[16/10]" value={b.image_desktop_url ?? null} onChange={(url) => setB({ ...b, image_desktop_url: url })} />
            <TextField label="Título" optional value={b.title ?? ''} onChange={(e) => setB({ ...b, title: e.target.value })} maxLength={70} />
            <TextField label="Subtítulo" optional value={b.subtitle ?? ''} onChange={(e) => setB({ ...b, subtitle: e.target.value })} maxLength={120} />
            <TextField label="Texto do botão" optional value={b.cta_label ?? ''} onChange={(e) => setB({ ...b, cta_label: e.target.value })} placeholder="Ex.: Pedir agora" maxLength={30} />
            <TextField label="Link do botão" optional hint="Ex.: #cardapio ou /produto/combo-familia" value={b.cta_url ?? ''} onChange={(e) => setB({ ...b, cta_url: e.target.value })} />
            <fieldset className="sm:col-span-2">
              <legend className="mb-1.5 text-sm font-bold text-zinc-800">Dias em que aparece</legend>
              <p className="mb-2 text-xs text-zinc-600">Nenhum marcado = aparece todos os dias. Ex.: marque só Segunda para a Segunda da Ressaca.</p>
              <div className="flex flex-wrap gap-2">
                {WEEKDAYS.map((label, d) => {
                  const on = b.weekdays?.includes(d) ?? false;
                  return (
                    <button key={d} type="button" aria-pressed={on}
                      onClick={() => setB({ ...b, weekdays: on ? (b.weekdays ?? []).filter((x) => x !== d) : [...(b.weekdays ?? []), d] })}
                      className={`h-10 min-w-[52px] rounded-lg border px-3 text-sm font-bold ${on ? 'border-brand bg-brand text-white' : 'border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-50'}`}>
                      {label}
                    </button>
                  );
                })}
              </div>
            </fieldset>
            <Toggle label="Ativo" checked={b.is_active ?? true} onChange={(v) => setB({ ...b, is_active: v })} />
          </div>
          {err && <div className="mt-3"><Alert kind="error">{err}</Alert></div>}
        </Modal>
      )}
      <SaveBar dirty={dirty} saving={saving} onSave={async () => { if (await save()) toast('Aparência salva', 'success'); }} />
    </div>
  );
}
