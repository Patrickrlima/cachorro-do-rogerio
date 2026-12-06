import { Link } from 'react-router-dom';

export default function NotFoundPage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-brand p-6 text-center text-white">
      <img src="/brand/logo.webp" alt="" className="h-32 w-32 rounded-3xl border-[3px] border-accent object-cover" />
      <h1 className="font-display text-4xl font-normal">Página não encontrada</h1>
      <Link to="/" className="flex h-12 items-center rounded-xl bg-accent px-6 font-extrabold text-ink">Ver o cardápio</Link>
    </div>
  );
}
