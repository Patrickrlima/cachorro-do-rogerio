import { useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import type { ReactNode } from 'react';

/** Cabeçalho vermelho das telas internas (carrinho, checkout). */
export function PageHeader({ title, back = '/', action }: { title: string; back?: string; action?: ReactNode }) {
  const navigate = useNavigate();
  return (
    <header className="sticky top-0 z-30 bg-brand text-white">
      <div className="mx-auto flex h-16 max-w-3xl items-center justify-between px-2.5">
        <button onClick={() => navigate(back)} aria-label="Voltar" className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-white/10">
          <ArrowLeft className="h-6 w-6" strokeWidth={2.4} />
        </button>
        <h1 className="font-display text-[26px] font-normal">{title}</h1>
        <div className="flex h-11 w-11 items-center justify-center">{action}</div>
      </div>
    </header>
  );
}
