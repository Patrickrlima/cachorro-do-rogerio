import { formatBRL } from '@/lib/money';

/** Gráfico de barras simples (SVG), legível e sem biblioteca externa. */
export function BarChart({ data, money = true, height = 200 }: { data: { label: string; value: number }[]; money?: boolean; height?: number }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  const w = 100 / Math.max(1, data.length);
  const fmt = (v: number) => (money ? formatBRL(v) : String(v));
  const step = data.length > 16 ? Math.ceil(data.length / 8) : 1;
  return (
    <figure>
      <svg viewBox={`0 0 100 ${height / 4}`} preserveAspectRatio="none" className="w-full" style={{ height }} role="img" aria-label="Gráfico de vendas por período">
        {[0.25, 0.5, 0.75].map((f) => <line key={f} x1="0" x2="100" y1={(height / 4) * f} y2={(height / 4) * f} stroke="#E4E4E7" strokeWidth="0.15" />)}
        {data.map((d, i) => {
          const h = (d.value / max) * (height / 4 - 1);
          return (
            <rect key={d.label + i} x={i * w + w * 0.18} width={w * 0.64} y={height / 4 - h} height={Math.max(h, d.value ? 0.4 : 0)} rx="0.6" fill="rgb(var(--c-primary))">
              <title>{`${d.label}: ${fmt(d.value)}`}</title>
            </rect>
          );
        })}
      </svg>
      <div className="mt-1 flex text-[10px] text-zinc-500">
        {data.map((d, i) => <span key={d.label + i} style={{ width: `${w}%` }} className="truncate text-center">{i % step === 0 ? d.label : ''}</span>)}
      </div>
      <figcaption className="sr-only">Maior valor: {fmt(max)}</figcaption>
    </figure>
  );
}
