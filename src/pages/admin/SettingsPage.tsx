import { useMemo, useState } from 'react';
import { Pencil, Plus } from 'lucide-react';
import { useAdminSettings } from '@/hooks/useAdminSettings';
import { useRows, saveRow, deleteRow, persistOrder, errorMessage } from '@/services/adminApi';
import { supabase } from '@/lib/supabase';
import { buildOrderMessage } from '@/lib/whatsapp';
import { formatBRL } from '@/lib/money';
import { formatDateTime, maskPhone, onlyDigits } from '@/lib/format';
import { Button } from '@/components/ui/Button';
import { MoneyField, SelectField, TextArea, TextField, Toggle } from '@/components/ui/Field';
import { Alert, Spinner, useToast } from '@/components/ui/Feedback';
import { Modal } from '@/components/ui/Modal';
import { DeleteButton, PageTitle, Panel, Pill, SortButtons } from '@/components/admin/ui';
import { SaveBar } from '@/components/admin/SaveBar';
import type { Coupon, OrderMode, PaymentMethod } from '@/types/db';

const MODES: { value: OrderMode; title: string; text: string }[] = [
  { value: 'whatsapp', title: 'Somente WhatsApp', text: 'O cliente monta o pedido e é levado ao WhatsApp com a mensagem pronta. Nada é registrado no painel.' },
  { value: 'panel', title: 'Somente painel', text: 'O pedido é registrado e aparece na hora no painel. O cliente vê a página de acompanhamento.' },
  { value: 'both', title: 'WhatsApp + painel', text: 'O pedido é registrado como “Aguardando confirmação” e depois o WhatsApp abre com a mensagem. Você confirma pelo painel.' }
];

interface Profile { id: string; email: string | null; full_name: string | null; role: 'admin' | 'staff' | 'none'; created_at: string }

export default function SettingsPage() {
  const toast = useToast();
  const { settings: s, set, save, saving, error, dirty } = useAdminSettings();
  const payments = useRows<PaymentMethod>('payment_methods', { order: [['sort_order']] });
  const coupons = useRows<Coupon>('coupons', { order: [['created_at', false]] });
  const team = useRows<Profile>('profiles', { order: [['created_at']] });
  const [pm, setPm] = useState<Partial<PaymentMethod> | null>(null);
  const [cp, setCp] = useState<Partial<Coupon> | null>(null);
  const [err, setErr] = useState<string | null>(null);

  // pré-visualização com um pedido de EXEMPLO (não é salvo em lugar nenhum)
  const preview = useMemo(() => s && buildOrderMessage({
    number: 42, storeName: s.name, header: s.whatsapp_message_header, footer: s.whatsapp_message_footer,
    customer: { name: 'Nome do cliente', phone: '51999999999' },
    items: [{ quantity: 1, name: 'Produto de exemplo', addons: [{ name: 'Adicional', quantity: 1, price_cents: 500 }], removed: ['Cebola'], notes: 'bem passado', line_total_cents: 2700 }],
    subtotal_cents: 2700, discount_cents: 0, delivery_fee_cents: 500, total_cents: 3200, fulfillment: 'delivery',
    address: { street: 'Rua Exemplo', number: '100', neighborhood: 'Bairro', city: s.city ?? '' }, payment_label: 'Dinheiro', change_for_cents: 5000, notes: ''
  }), [s]);

  if (!s) return <Spinner />;

  const savePm = async () => {
    if (!pm?.label?.trim()) return setErr('Informe o nome.');
    const code = pm.code || pm.label.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
    try {
      await saveRow<PaymentMethod>('payment_methods', { id: pm.id, code, label: pm.label.trim(), allows_change: !!pm.allows_change, is_active: pm.is_active ?? true, ...(pm.id ? {} : { sort_order: (payments.rows.length + 1) * 10 }) });
      setPm(null);
      void payments.reload();
    } catch (e) { setErr(errorMessage(e)); }
  };
  const saveCp = async () => {
    const code = (cp?.code ?? '').toUpperCase().trim();
    if (!/^[A-Z0-9_-]{3,30}$/.test(code)) return setErr('Código: de 3 a 30 letras, números, - ou _.');
    if (cp?.discount_type === 'percent' && !((cp.discount_value ?? 0) >= 1 && (cp.discount_value ?? 0) <= 100)) return setErr('Percentual entre 1 e 100.');
    try {
      await saveRow<Coupon>('coupons', { id: cp!.id, code, description: cp!.description?.trim() || null, discount_type: cp!.discount_type ?? 'percent', discount_value: cp!.discount_value ?? 0, min_order_cents: cp!.min_order_cents ?? 0, max_uses: cp!.max_uses || null, starts_at: cp!.starts_at || null, expires_at: cp!.expires_at || null, is_active: cp!.is_active ?? true });
      setCp(null);
      void coupons.reload();
    } catch (e) {
      const m = errorMessage(e);
      setErr(m.includes('duplicate') ? 'Já existe um cupom com esse código.' : m);
    }
  };
  const movePm = async (i: number, dir: -1 | 1) => {
    const arr = [...payments.rows];
    [arr[i], arr[i + dir]] = [arr[i + dir], arr[i]];
    payments.setRows(arr);
    await persistOrder('payment_methods', arr.map((x) => x.id));
  };
  const setRole = async (p: Profile, role: Profile['role']) => {
    const { error: e } = await supabase.from('profiles').update({ role }).eq('id', p.id);
    if (e) toast(errorMessage(e), 'error');
    else { toast('Acesso atualizado', 'success'); void team.reload(); }
  };

  return (
    <div className="flex flex-col gap-4 pb-24">
      <PageTitle title="Configurações" />
      {error && <Alert kind="error">{error}</Alert>}

      <Panel title="Recebimento de pedidos">
        <div role="radiogroup" aria-label="Modalidade de recebimento" className="grid gap-3 md:grid-cols-3">
          {MODES.map((m) => (
            <label key={m.value} className={`flex cursor-pointer flex-col gap-1 rounded-2xl border-2 p-3 ${s.order_mode === m.value ? 'border-brand bg-brand/5' : 'border-zinc-200'}`}>
              <span className="flex items-center gap-2 font-extrabold">
                <input type="radio" name="modo" checked={s.order_mode === m.value} onChange={() => set({ order_mode: m.value })} className="h-4 w-4 accent-[rgb(var(--c-primary))]" />
                {m.title}
              </span>
              <span className="text-sm text-zinc-700">{m.text}</span>
            </label>
          ))}
        </div>
        {s.order_mode !== 'panel' && !s.whatsapp_number && <div className="mt-3"><Alert kind="warning">Cadastre o número do WhatsApp para receber os pedidos.</Alert></div>}
        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <div className="flex flex-col gap-3">
            <TextField label="Número do WhatsApp que recebe os pedidos" hint="Com DDD. Ex.: 51 99961-0658" value={s.whatsapp_number ? maskPhone(s.whatsapp_number.replace(/^55/, '')) : ''} onChange={(e) => { const d = onlyDigits(e.target.value); set({ whatsapp_number: d ? `55${d.replace(/^55(?=\d{10,11}$)/, '')}` : null }); }} />
            <TextArea label="Texto no início da mensagem" optional value={s.whatsapp_message_header ?? ''} onChange={(e) => set({ whatsapp_message_header: e.target.value })} maxLength={200} rows={2} />
            <TextArea label="Texto no final da mensagem" optional value={s.whatsapp_message_footer ?? ''} onChange={(e) => set({ whatsapp_message_footer: e.target.value })} maxLength={200} rows={2} />
            <Toggle label="Página de acompanhamento do pedido" hint="O cliente vê o status pelo link" checked={s.tracking_enabled} onChange={(v) => set({ tracking_enabled: v })} />
            <Toggle label="Alerta sonoro de novos pedidos" checked={s.sound_enabled} onChange={(v) => set({ sound_enabled: v })} />
            <Toggle label="Pedidos agendados" hint="O cliente pode escolher dia e horário (modos com painel)" checked={s.scheduled_orders_enabled} onChange={(v) => set({ scheduled_orders_enabled: v })} />
          </div>
          <div>
            <span className="label">Pré-visualização da mensagem (pedido de exemplo)</span>
            <pre className="max-h-[440px] overflow-auto whitespace-pre-wrap rounded-2xl bg-[#E7FFDB] p-4 font-sans text-[13px] leading-relaxed text-zinc-900">{preview}</pre>
          </div>
        </div>
      </Panel>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Formas de pagamento" actions={<Button size="sm" onClick={() => { setErr(null); setPm({ is_active: true }); }}><Plus className="h-4 w-4" />Forma</Button>}>
          <p className="mb-2 text-xs text-zinc-600">Nesta versão não há pagamento online: é a forma que o cliente vai usar na entrega/retirada.</p>
          <ul className="divide-y divide-zinc-100">
            {payments.rows.map((p, i) => (
              <li key={p.id} className="flex items-center gap-2 py-1.5 text-sm">
                <SortButtons first={i === 0} last={i === payments.rows.length - 1} onUp={() => void movePm(i, -1)} onDown={() => void movePm(i, 1)} />
                <span className="flex-1 font-semibold">{p.label}{p.allows_change && <span className="ml-1 text-xs text-zinc-500">(com troco)</span>}</span>
                <Pill on={p.is_active}>{p.is_active ? 'Ativa' : 'Inativa'}</Pill>
                <button onClick={() => { setErr(null); setPm(p); }} aria-label={`Editar ${p.label}`} className="flex h-9 w-9 items-center justify-center rounded-lg hover:bg-zinc-100"><Pencil className="h-4 w-4" /></button>
              </li>
            ))}
          </ul>
        </Panel>

        <Panel title="Cupons de desconto" actions={<Button size="sm" onClick={() => { setErr(null); setCp({ discount_type: 'percent', discount_value: 10, min_order_cents: 0, is_active: true }); }}><Plus className="h-4 w-4" />Cupom</Button>}>
          {coupons.rows.length === 0 ? <p className="text-sm text-zinc-600">Nenhum cupom.</p> : (
            <ul className="divide-y divide-zinc-100 text-sm">
              {coupons.rows.map((c) => (
                <li key={c.id} className="flex items-center justify-between gap-2 py-2">
                  <span>
                    <b className="font-mono">{c.code}</b> — {c.discount_type === 'percent' ? `${c.discount_value}%` : c.discount_type === 'fixed' ? formatBRL(c.discount_value) : 'entrega grátis'}
                    <span className="block text-xs text-zinc-500">usado {c.used_count}{c.max_uses ? `/${c.max_uses}` : ''}x{c.expires_at ? ` · até ${formatDateTime(c.expires_at)}` : ''}</span>
                  </span>
                  <span className="flex items-center gap-1"><Pill on={c.is_active}>{c.is_active ? 'Ativo' : 'Inativo'}</Pill><button onClick={() => { setErr(null); setCp(c); }} aria-label={`Editar ${c.code}`} className="flex h-9 w-9 items-center justify-center rounded-lg hover:bg-zinc-100"><Pencil className="h-4 w-4" /></button></span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      <Panel title="Equipe com acesso ao painel">
        <p className="mb-2 text-xs text-zinc-600">Novos usuários são criados no Supabase (Authentication › Add user) e aparecem aqui sem acesso. Libere como Administrador ou Atendente.</p>
        <ul className="divide-y divide-zinc-100 text-sm">
          {team.rows.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <span>{p.email ?? p.id}</span>
              <select aria-label={`Acesso de ${p.email}`} value={p.role} onChange={(e) => void setRole(p, e.target.value as Profile['role'])} className="field h-10 w-auto">
                <option value="admin">Administrador</option>
                <option value="staff">Atendente</option>
                <option value="none">Sem acesso</option>
              </select>
            </li>
          ))}
        </ul>
      </Panel>

      {pm && (
        <Modal open onClose={() => setPm(null)} title={pm.id ? 'Editar forma de pagamento' : 'Nova forma de pagamento'} footer={
          <div className="flex items-center justify-between pb-1">
            {pm.id ? <DeleteButton onConfirm={async () => { try { await deleteRow('payment_methods', pm.id!); setPm(null); void payments.reload(); } catch (e) { setErr(errorMessage(e)); } }} /> : <span />}
            <Button onClick={() => void savePm()}>Salvar</Button>
          </div>
        }>
          <div className="flex flex-col gap-3">
            <TextField label="Nome" value={pm.label ?? ''} onChange={(e) => setPm({ ...pm, label: e.target.value })} placeholder="Ex.: Vale-refeição" />
            <Toggle label="Pede troco" hint="Mostra o campo “troco para quanto?”" checked={!!pm.allows_change} onChange={(v) => setPm({ ...pm, allows_change: v })} />
            <Toggle label="Ativa" checked={pm.is_active ?? true} onChange={(v) => setPm({ ...pm, is_active: v })} />
            {err && <Alert kind="error">{err}</Alert>}
          </div>
        </Modal>
      )}
      {cp && (
        <Modal open onClose={() => setCp(null)} title={cp.id ? 'Editar cupom' : 'Novo cupom'} footer={
          <div className="flex items-center justify-between pb-1">
            {cp.id ? <DeleteButton onConfirm={async () => { try { await deleteRow('coupons', cp.id!); setCp(null); void coupons.reload(); } catch (e) { setErr(errorMessage(e)); } }} /> : <span />}
            <Button onClick={() => void saveCp()}>Salvar</Button>
          </div>
        }>
          <div className="flex flex-col gap-3">
            <TextField label="Código" value={cp.code ?? ''} onChange={(e) => setCp({ ...cp, code: e.target.value.toUpperCase() })} placeholder="EX.: ROGERIO10" />
            <TextField label="Descrição" optional value={cp.description ?? ''} onChange={(e) => setCp({ ...cp, description: e.target.value })} />
            <SelectField label="Tipo" value={cp.discount_type ?? 'percent'} onChange={(e) => setCp({ ...cp, discount_type: e.target.value as Coupon['discount_type'] })}>
              <option value="percent">Percentual (%)</option>
              <option value="fixed">Valor fixo (R$)</option>
              <option value="free_delivery">Entrega grátis</option>
            </SelectField>
            {cp.discount_type === 'percent' && <TextField label="Percentual" type="number" min={1} max={100} value={cp.discount_value ?? 10} onChange={(e) => setCp({ ...cp, discount_value: Number(e.target.value) })} />}
            {cp.discount_type === 'fixed' && <MoneyField label="Valor do desconto" valueCents={cp.discount_value ?? 0} onChangeCents={(v) => setCp({ ...cp, discount_value: v ?? 0 })} />}
            <MoneyField label="Pedido mínimo" valueCents={cp.min_order_cents ?? 0} onChangeCents={(v) => setCp({ ...cp, min_order_cents: v ?? 0 })} />
            <TextField label="Limite de usos" optional type="number" min={1} value={cp.max_uses ?? ''} onChange={(e) => setCp({ ...cp, max_uses: e.target.value ? Number(e.target.value) : null })} />
            <div className="grid grid-cols-2 gap-3">
              <TextField label="Válido a partir de" optional type="datetime-local" value={cp.starts_at ? toLocalInput(cp.starts_at) : ''} onChange={(e) => setCp({ ...cp, starts_at: e.target.value ? new Date(e.target.value).toISOString() : null })} />
              <TextField label="Válido até" optional type="datetime-local" value={cp.expires_at ? toLocalInput(cp.expires_at) : ''} onChange={(e) => setCp({ ...cp, expires_at: e.target.value ? new Date(e.target.value).toISOString() : null })} />
            </div>
            <Toggle label="Ativo" checked={cp.is_active ?? true} onChange={(v) => setCp({ ...cp, is_active: v })} />
            {err && <Alert kind="error">{err}</Alert>}
          </div>
        </Modal>
      )}
      <SaveBar dirty={dirty} saving={saving} onSave={async () => { if (await save()) toast('Configurações salvas', 'success'); }} />
    </div>
  );
}

function toLocalInput(iso: string) {
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}
