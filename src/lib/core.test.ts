import { describe, expect, it } from 'vitest';
import { buildOrderMessage, whatsappUrl } from './whatsapp';
import { computeTotals, unitPrice, validateGroups } from './pricing';
import { formatBRL, parseBRL } from './money';
import { isStoreOpen, todayHoursLabel } from './hours';
import { maskPhone, toWhatsAppNumber } from './format';
import type { AddonGroup, Addon } from '@/types/db';

describe('mensagem do WhatsApp', () => {
  const base = {
    number: 42,
    storeName: 'Cachorro do Rogério',
    customer: { name: 'Maria Silva', phone: '51988887777' },
    items: [{ quantity: 2, name: 'Cachorro 2 Salsichas', addons: [{ name: 'Bacon', quantity: 1, price_cents: 500 }], removed: ['Cebola'], notes: 'bem passado', line_total_cents: 5400 }],
    subtotal_cents: 5400, discount_cents: 540, delivery_fee_cents: 500, total_cents: 5360,
    fulfillment: 'delivery' as const,
    address: { street: 'Rua São Borja', number: '450', neighborhood: 'Barra', city: 'Imbé', complement: 'Casa 2', reference: 'Perto da praça' },
    payment_label: 'Dinheiro', change_for_cents: 10000, notes: 'Tocar a campainha'
  };

  it('segue o formato combinado', () => {
    const m = buildOrderMessage(base);
    for (const part of ['*CACHORRO DO ROGÉRIO*', '*NOVO PEDIDO #0042*', '*CLIENTE:*', 'Nome: Maria Silva', 'Telefone: (51) 98888-7777',
      '*PRODUTOS:*', '2x Cachorro 2 Salsichas', '+ Bacon (R$ 5,00)', '- Sem Cebola', 'Obs.: bem passado', 'Valor: R$ 54,00',
      '*RESUMO:*', 'Subtotal: R$ 54,00', 'Desconto: -R$ 5,40', 'Taxa de entrega: R$ 5,00', '*Total: R$ 53,60*',
      '*RECEBIMENTO:*', 'Delivery', '*ENDEREÇO:*', 'Rua São Borja, 450 — Barra, Imbé', 'Complemento: Casa 2', 'Referência: Perto da praça',
      '*PAGAMENTO:*', 'Dinheiro', 'Troco para: R$ 100,00', '*OBSERVAÇÕES GERAIS:*', 'Tocar a campainha']) {
      expect(m).toContain(part);
    }
  });

  it('modo somente WhatsApp: sem número de pedido e sem endereço na retirada', () => {
    const m = buildOrderMessage({ ...base, number: null, fulfillment: 'pickup', address: null, delivery_fee_cents: 0 });
    expect(m).toContain('*NOVO PEDIDO*');
    expect(m).not.toContain('#');
    expect(m).toContain('Retirada no estabelecimento');
    expect(m).not.toContain('ENDEREÇO');
    expect(m).not.toContain('Taxa de entrega');
  });

  it('URL do WhatsApp codificada corretamente', () => {
    const url = whatsappUrl('51999610658', 'Olá & bom dia\n#1 ção');
    expect(url.startsWith('https://wa.me/5551999610658?text=')).toBe(true);
    expect(decodeURIComponent(url.split('text=')[1])).toBe('Olá & bom dia\n#1 ção');
    expect(url).not.toMatch(/[\s&]text=.*[ &#\n]/);
  });

  it('número do WhatsApp com DDI', () => {
    expect(toWhatsAppNumber('(51) 99961-0658')).toBe('5551999610658');
    expect(toWhatsAppNumber('5551999610658')).toBe('5551999610658');
    expect(maskPhone('51999610658')).toBe('(51) 99961-0658');
  });
});

describe('preços', () => {
  it('soma adicionais e calcula totais como o servidor', () => {
    expect(unitPrice(2200, [{ addon_id: 'a', group_id: 'g', name: 'Bacon', group_name: 'A', price_cents: 500, quantity: 2 }])).toBe(3200);
    expect(computeTotals({ subtotal: 5400, fulfillment: 'delivery', zoneFee: 500, freeDeliveryAbove: null, coupon: { discount_type: 'percent', discount_value: 10 } }))
      .toEqual({ subtotal: 5400, discount: 540, fee: 500, total: 5360 });
    expect(computeTotals({ subtotal: 9000, fulfillment: 'delivery', zoneFee: 500, freeDeliveryAbove: 8000, coupon: null }).fee).toBe(0);
    expect(computeTotals({ subtotal: 3000, fulfillment: 'pickup', zoneFee: 500, freeDeliveryAbove: null, coupon: null }).total).toBe(3000);
  });

  it('valida grupos obrigatórios, mínimo e máximo', () => {
    const g = (o: Partial<AddonGroup>) => ({ id: 'g', name: 'Molho', description: null, selection_type: 'single', min_select: 0, max_select: 1, is_required: true, is_active: true, sort_order: 0, addons: [] as Addon[], ...o }) as AddonGroup & { addons: Addon[] };
    expect(validateGroups([g({})], [])).toHaveLength(1);
    expect(validateGroups([g({})], [{ addon_id: 'x', group_id: 'g', name: 'x', group_name: 'Molho', price_cents: 0, quantity: 1 }])).toHaveLength(0);
    expect(validateGroups([g({ selection_type: 'multiple', is_required: false, max_select: 2 })], [
      { addon_id: 'x', group_id: 'g', name: 'x', group_name: '', price_cents: 0, quantity: 2 },
      { addon_id: 'y', group_id: 'g', name: 'y', group_name: '', price_cents: 0, quantity: 1 }
    ])[0].message).toContain('Máximo de 2');
  });

  it('dinheiro em centavos', () => {
    expect(formatBRL(2590)).toBe('R$ 25,90');
    expect(parseBRL('25,90')).toBe(2590);
    expect(parseBRL('R$ 1.234,50')).toBe(123450);
    expect(parseBRL('abc')).toBeNull();
  });
});

describe('horário de funcionamento (mesma regra do banco)', () => {
  const settings = { manual_status: 'auto' as const, timezone: 'America/Sao_Paulo' };
  const hours = [{ id: '1', weekday: 5, opens_at: '18:00:00', closes_at: '02:00:00' }]; // sexta 18h → sábado 2h
  it('respeita a virada da meia-noite e o fuso da loja', () => {
    expect(isStoreOpen(settings, hours, [], new Date('2026-12-04T23:00:00Z'))).toBe(true); // sexta 20h em SP
    expect(isStoreOpen(settings, hours, [], new Date('2026-12-05T04:30:00Z'))).toBe(true); // sábado 1h30
    expect(isStoreOpen(settings, hours, [], new Date('2026-12-05T06:00:00Z'))).toBe(false); // sábado 3h
    expect(isStoreOpen(settings, hours, [], new Date('2026-12-04T15:00:00Z'))).toBe(false); // sexta 12h
  });
  it('feriado e fechamento manual', () => {
    expect(isStoreOpen(settings, hours, [{ id: 'x', date: '2026-12-04', is_closed: true, opens_at: null, closes_at: null, note: 'Natal' }], new Date('2026-12-04T23:00:00Z'))).toBe(false);
    expect(isStoreOpen({ ...settings, manual_status: 'closed' }, hours, [], new Date('2026-12-04T23:00:00Z'))).toBe(false);
    expect(isStoreOpen({ ...settings, manual_status: 'open' }, [], [], new Date())).toBe(true);
    expect(todayHoursLabel(settings, hours, [], new Date('2026-12-04T23:00:00Z'))).toBe('18h às 2h');
  });
});
