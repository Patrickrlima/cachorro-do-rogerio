import type { OrderStatus } from '@/types/db';

export const STATUS_FLOW: OrderStatus[] = [
  'new',
  'awaiting_confirmation',
  'confirmed',
  'preparing',
  'ready',
  'out_for_delivery',
  'completed',
  'canceled'
];

export const STATUS_LABEL: Record<OrderStatus, string> = {
  new: 'Novo pedido',
  awaiting_confirmation: 'Aguardando confirmação',
  confirmed: 'Confirmado',
  preparing: 'Em preparação',
  ready: 'Pronto para retirada',
  out_for_delivery: 'Saiu para entrega',
  completed: 'Concluído',
  canceled: 'Cancelado'
};

/** Classes Tailwind por status (fundo, texto, borda). Cores distintas e com contraste AA. */
export const STATUS_STYLE: Record<OrderStatus, { badge: string; dot: string; column: string }> = {
  new: { badge: 'bg-red-100 text-red-800', dot: 'bg-red-600', column: 'border-t-red-600' },
  awaiting_confirmation: { badge: 'bg-amber-100 text-amber-900', dot: 'bg-amber-500', column: 'border-t-amber-500' },
  confirmed: { badge: 'bg-blue-100 text-blue-800', dot: 'bg-blue-600', column: 'border-t-blue-600' },
  preparing: { badge: 'bg-orange-100 text-orange-900', dot: 'bg-orange-500', column: 'border-t-orange-500' },
  ready: { badge: 'bg-teal-100 text-teal-900', dot: 'bg-teal-600', column: 'border-t-teal-600' },
  out_for_delivery: { badge: 'bg-violet-100 text-violet-800', dot: 'bg-violet-600', column: 'border-t-violet-600' },
  completed: { badge: 'bg-green-100 text-green-800', dot: 'bg-green-700', column: 'border-t-green-700' },
  canceled: { badge: 'bg-zinc-200 text-zinc-700', dot: 'bg-zinc-500', column: 'border-t-zinc-500' }
};

/** Próximo passo natural do pedido, para o botão de ação rápida. */
export function nextStatus(status: OrderStatus, fulfillment: 'delivery' | 'pickup'): OrderStatus | null {
  switch (status) {
    case 'new':
    case 'awaiting_confirmation':
      return 'confirmed';
    case 'confirmed':
      return 'preparing';
    case 'preparing':
      return fulfillment === 'delivery' ? 'out_for_delivery' : 'ready';
    case 'ready':
    case 'out_for_delivery':
      return 'completed';
    default:
      return null;
  }
}

export const PUBLIC_STEPS = (fulfillment: 'delivery' | 'pickup'): OrderStatus[] =>
  fulfillment === 'delivery'
    ? ['awaiting_confirmation', 'confirmed', 'preparing', 'out_for_delivery', 'completed']
    : ['awaiting_confirmation', 'confirmed', 'preparing', 'ready', 'completed'];
