import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { useRows, saveRow, deleteRow, errorMessage } from '@/services/adminApi';
import { useAdminSettings } from '@/hooks/useAdminSettings';
import { formatBRL } from '@/lib/money';
import { WEEKDAYS } from '@/lib/hours';
import { Button } from '@/components/ui/Button';
import { MoneyField, TextField, Toggle } from '@/components/ui/Field';
import { Alert, Spinner, useToast } from '@/components/ui/Feedback';
import { Modal } from '@/components/ui/Modal';
import { DeleteButton, PageTitle, Panel, Pill, Segmented } from '@/components/admin/ui';
import { SaveBar } from '@/components/admin/SaveBar';
import type { BusinessHour, DeliveryZone, SpecialHour } from '@/types/db';

export default function DeliveryPage() {
  const toast = useToast();
  const { settings: s, set, save, saving, error, dirty } = useAdminSettings();
  const zones = useRows<DeliveryZone>('delivery_zones', { order: [['city'], ['sort_order'], ['neighborhood']] });
  const hours = useRows<BusinessHour>('business_hours', { order: [['weekday'], ['opens_at']] });
  const special = useRows<SpecialHour>('special_hours', { order: [['date']] });
  const [zone, setZone] = useState<Partial<DeliveryZone> | null>(null);
  const [sp, setSp] = useState<Partial<SpecialHour> | null>(null);
  const [err, setErr] = useState<string | null>(null);

  if (!s) return <Spinner />;

  const addHour = async (weekday: number) => {
    try {
      await saveRow<BusinessHour>('business_hours', { weekday, opens_at: '18:00', closes_at: '23:00' });
      void hours.reload();
    } catch (e) { toast(errorMessage(e), 'error'); }
  };
  const updateHour = async (h: BusinessHour, patch: Partial<BusinessHour>) => {
    hours.setRows((r) => r.map((x) => (x.id === h.id ? { ...x, ...patch } : x)));
    try { await saveRow<BusinessHour>('business_hours', { id: h.id, ...patch }); } catch (e) { toast(errorMessage(e), 'error'); }
  };
  const copyToAll = async (weekday: number) => {
    const src = hours.rows.filter((h) => h.weekday === weekday);
    try {
      for (let d = 0; d < 7; d++) {
        if (d === weekday) continue;
        for (const h of hours.rows.filter((x) => x.weekday === d)) await deleteRow('business_hours', h.id);
        for (const h of src) await saveRow<BusinessHour>('business_hours', { weekday: d, opens_at: h.opens_at, closes_at: h.closes_at });
      }
      toast('Horário copiado para todos os dias', 'success');
      void hours.reload();
    } catch (e) { toast(errorMessage(e), 'error'); }
  };

  const saveZone = async () => {
    if (!zone?.city?.trim() || !zone.neighborhood?.trim()) return setErr('Informe cidade e bairro.');
    try {
      await saveRow<DeliveryZone>('delivery_zones', { id: zone.id, city: zone.city.trim(), neighborhood: zone.neighborhood.trim(), fee_cents: zone.fee_cents ?? 0, min_order_cents: zone.min_order_cents ?? null, eta_minutes: zone.eta_minutes ?? null, is_active: zone.is_active ?? true });
      setZone(null);
      void zones.reload();
    } catch (e) {
      const m = errorMessage(e);
      setErr(m.includes('duplicate') ? 'Esse bairro já está cadastrado nesta cidade.' : m);
    }
  };
  const saveSpecial = async () => {
    if (!sp?.date) return setErr('Escolha a data.');
    if (!sp.is_closed && (!sp.opens_at || !sp.closes_at)) return setErr('Informe abertura e fechamento.');
    try {
      await saveRow<SpecialHour>('special_hours', { id: sp.id, date: sp.date, is_closed: !!sp.is_closed, opens_at: sp.is_closed ? null : sp.opens_at, closes_at: sp.is_closed ? null : sp.closes_at, note: sp.note?.trim() || null });
      setSp(null);
      void special.reload();
    } catch (e) {
      const m = errorMessage(e);
      setErr(m.includes('duplicate') ? 'Já existe um horário especial nessa data.' : m);
    }
  };

  return (
    <div className="flex flex-col gap-4 pb-24">
      <PageTitle title="Entregas e horários" />
      {error && <Alert kind="error">{error}</Alert>}

      <Panel title="Funcionamento agora">
        <Segmented label="Status da loja" value={s.manual_status} onChange={(v) => set({ manual_status: v })} options={[{ value: 'auto', label: 'Automático (pelos horários)' }, { value: 'open', label: 'Forçar aberto' }, { value: 'closed', label: 'Fechar agora' }]} />
        <div className="mt-3 max-w-xl"><TextField label="Mensagem quando fechado" optional value={s.closed_message ?? ''} onChange={(e) => set({ closed_message: e.target.value })} placeholder="Ex.: Voltamos amanhã às 18h!" maxLength={140} /></div>
      </Panel>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Delivery e retirada">
          <Toggle label="Delivery ativo" checked={s.delivery_enabled} onChange={(v) => set({ delivery_enabled: v })} />
          <Toggle label="Retirada no balcão ativa" checked={s.pickup_enabled} onChange={(v) => set({ pickup_enabled: v })} />
          <div className="mt-2 grid grid-cols-2 gap-3">
            <TextField label="Entrega: mínimo (min)" type="number" min={0} value={s.delivery_time_min ?? ''} onChange={(e) => set({ delivery_time_min: e.target.value ? Number(e.target.value) : null })} />
            <TextField label="Entrega: máximo (min)" type="number" min={0} value={s.delivery_time_max ?? ''} onChange={(e) => set({ delivery_time_max: e.target.value ? Number(e.target.value) : null })} />
            <TextField label="Retirada pronta em (min)" type="number" min={0} value={s.pickup_time_min ?? ''} onChange={(e) => set({ pickup_time_min: e.target.value ? Number(e.target.value) : null })} />
            <MoneyField label="Pedido mínimo" valueCents={s.min_order_cents} onChangeCents={(v) => set({ min_order_cents: v ?? 0 })} />
            <div className="col-span-2"><MoneyField label="Entrega grátis acima de" optional allowEmpty hint="Deixe vazio para não oferecer" valueCents={s.free_delivery_above_cents} onChangeCents={(v) => set({ free_delivery_above_cents: v })} /></div>
          </div>
        </Panel>

        <Panel title="Bairros atendidos e taxas" actions={<Button size="sm" onClick={() => { setErr(null); setZone({ city: zones.rows[0]?.city ?? s.city ?? '', fee_cents: 0, is_active: true }); }}><Plus className="h-4 w-4" />Bairro</Button>}>
          {zones.rows.length === 0 ? <p className="text-sm text-zinc-600">Cadastre os bairros: a taxa é calculada sozinha no checkout.</p> : (
            <ul className="divide-y divide-zinc-100 text-sm">
              {zones.rows.map((z) => (
                <li key={z.id} className="flex items-center justify-between gap-2 py-2">
                  <span><b>{z.neighborhood}</b> <span className="text-zinc-500">· {z.city}</span> {!z.is_active && <Pill on={false}>Inativo</Pill>}</span>
                  <span className="flex items-center gap-2">
                    <span className="font-semibold">{z.fee_cents ? formatBRL(z.fee_cents) : 'Grátis'}</span>
                    <button onClick={() => { setErr(null); setZone(z); }} className="h-9 rounded-lg px-2 font-bold text-brand hover:bg-red-50">Editar</button>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      <Panel title="Horários de funcionamento">
        <p className="mb-3 text-sm text-zinc-600">Pode ter mais de um intervalo por dia (ex.: almoço e noite). Fechamento menor que a abertura = passa da meia-noite.</p>
        <div className="flex flex-col divide-y divide-zinc-100">
          {WEEKDAYS.map((day, d) => {
            const list = hours.rows.filter((h) => h.weekday === d);
            return (
              <div key={day} className="flex flex-wrap items-center gap-2 py-2.5">
                <span className="w-24 font-bold">{day}</span>
                {list.length === 0 && <span className="text-sm text-zinc-500">Fechado</span>}
                {list.map((h) => (
                  <span key={h.id} className="flex items-center gap-1 rounded-xl bg-zinc-100 p-1">
                    <input type="time" aria-label={`${day} abre`} value={h.opens_at.slice(0, 5)} onChange={(e) => void updateHour(h, { opens_at: e.target.value })} className="h-9 rounded-lg border border-zinc-300 px-2" />
                    <span className="text-sm">às</span>
                    <input type="time" aria-label={`${day} fecha`} value={h.closes_at.slice(0, 5)} onChange={(e) => void updateHour(h, { closes_at: e.target.value })} className="h-9 rounded-lg border border-zinc-300 px-2" />
                    <button onClick={async () => { await deleteRow('business_hours', h.id); void hours.reload(); }} aria-label="Remover intervalo" className="flex h-9 w-9 items-center justify-center rounded-lg text-red-700 hover:bg-red-50"><Trash2 className="h-4 w-4" /></button>
                  </span>
                ))}
                <Button size="sm" variant="ghost" onClick={() => void addHour(d)}><Plus className="h-4 w-4" />Intervalo</Button>
                {list.length > 0 && <Button size="sm" variant="ghost" onClick={() => void copyToAll(d)}>Copiar p/ todos</Button>}
              </div>
            );
          })}
        </div>
      </Panel>

      <Panel title="Feriados e datas especiais" actions={<Button size="sm" onClick={() => { setErr(null); setSp({ is_closed: true }); }}><Plus className="h-4 w-4" />Data</Button>}>
        {special.rows.length === 0 ? <p className="text-sm text-zinc-600">Nenhuma data especial.</p> : (
          <ul className="divide-y divide-zinc-100 text-sm">
            {special.rows.map((x) => (
              <li key={x.id} className="flex items-center justify-between py-2">
                <span><b>{new Date(`${x.date}T12:00:00`).toLocaleDateString('pt-BR')}</b> — {x.is_closed ? 'Fechado' : `${x.opens_at?.slice(0, 5)} às ${x.closes_at?.slice(0, 5)}`}{x.note ? ` · ${x.note}` : ''}</span>
                <button onClick={() => { setErr(null); setSp(x); }} className="h-9 rounded-lg px-2 font-bold text-brand hover:bg-red-50">Editar</button>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      {zone && (
        <Modal open onClose={() => setZone(null)} title={zone.id ? 'Editar bairro' : 'Novo bairro'} footer={
          <div className="flex items-center justify-between pb-1">
            {zone.id ? <DeleteButton onConfirm={async () => { try { await deleteRow('delivery_zones', zone.id!); setZone(null); void zones.reload(); } catch (e) { setErr(errorMessage(e)); } }} /> : <span />}
            <Button onClick={() => void saveZone()}>Salvar</Button>
          </div>
        }>
          <div className="flex flex-col gap-3">
            <TextField label="Cidade" value={zone.city ?? ''} onChange={(e) => setZone({ ...zone, city: e.target.value })} />
            <TextField label="Bairro" value={zone.neighborhood ?? ''} onChange={(e) => setZone({ ...zone, neighborhood: e.target.value })} />
            <MoneyField label="Taxa de entrega" valueCents={zone.fee_cents ?? 0} onChangeCents={(v) => setZone({ ...zone, fee_cents: v ?? 0 })} />
            <MoneyField label="Pedido mínimo neste bairro" optional allowEmpty valueCents={zone.min_order_cents ?? null} onChangeCents={(v) => setZone({ ...zone, min_order_cents: v })} />
            <Toggle label="Ativo" checked={zone.is_active ?? true} onChange={(v) => setZone({ ...zone, is_active: v })} />
            {err && <Alert kind="error">{err}</Alert>}
          </div>
        </Modal>
      )}
      {sp && (
        <Modal open onClose={() => setSp(null)} title="Data especial" footer={
          <div className="flex items-center justify-between pb-1">
            {sp.id ? <DeleteButton onConfirm={async () => { await deleteRow('special_hours', sp.id!); setSp(null); void special.reload(); }} /> : <span />}
            <Button onClick={() => void saveSpecial()}>Salvar</Button>
          </div>
        }>
          <div className="flex flex-col gap-3">
            <TextField label="Data" type="date" value={sp.date ?? ''} onChange={(e) => setSp({ ...sp, date: e.target.value })} />
            <Toggle label="Fechado o dia todo" checked={!!sp.is_closed} onChange={(v) => setSp({ ...sp, is_closed: v })} />
            {!sp.is_closed && (
              <div className="grid grid-cols-2 gap-3">
                <TextField label="Abre" type="time" value={sp.opens_at?.slice(0, 5) ?? ''} onChange={(e) => setSp({ ...sp, opens_at: e.target.value })} />
                <TextField label="Fecha" type="time" value={sp.closes_at?.slice(0, 5) ?? ''} onChange={(e) => setSp({ ...sp, closes_at: e.target.value })} />
              </div>
            )}
            <TextField label="Observação" optional value={sp.note ?? ''} onChange={(e) => setSp({ ...sp, note: e.target.value })} placeholder="Ex.: Natal" />
            {err && <Alert kind="error">{err}</Alert>}
          </div>
        </Modal>
      )}
      <SaveBar dirty={dirty} saving={saving} onSave={async () => { if (await save()) toast('Configurações salvas', 'success'); }} />
    </div>
  );
}
