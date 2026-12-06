import type { PeriodKey } from '@/hooks/usePeriodOrders';

export function PeriodPicker({ value, onChange, from, to, setFrom, setTo }: { value: PeriodKey; onChange: (v: PeriodKey) => void; from: string; to: string; setFrom: (v: string) => void; setTo: (v: string) => void }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <select aria-label="Período" value={value} onChange={(e) => onChange(e.target.value as PeriodKey)} className="field h-10 w-auto">
        <option value="today">Hoje</option>
        <option value="7d">Últimos 7 dias</option>
        <option value="30d">Últimos 30 dias</option>
        <option value="month">Este mês</option>
        <option value="lastMonth">Mês passado</option>
        <option value="custom">Escolher datas</option>
      </select>
      {value === 'custom' && (
        <>
          <input type="date" aria-label="De" value={from} onChange={(e) => setFrom(e.target.value)} className="field h-10 w-auto" />
          <input type="date" aria-label="Até" value={to} onChange={(e) => setTo(e.target.value)} className="field h-10 w-auto" />
        </>
      )}
    </div>
  );
}
