import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { Lock } from 'lucide-react';
import { supabase, errorMessage, isSupabaseConfigured } from '@/lib/supabase';
import { TextField } from '@/components/ui/Field';
import { Alert } from '@/components/ui/Feedback';
import { Button } from '@/components/ui/Button';
import { useAdminSession } from './useAdminSession';

export default function AdminLogin() {
  const navigate = useNavigate();
  const { status } = useAdminSession();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (status === 'admin') return <Navigate to="/admin" replace />;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const { error: err } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (err) throw new Error(err.message === 'Invalid login credentials' ? 'E-mail ou senha incorretos.' : err.message);
      const { data: ok } = await supabase.rpc('is_admin');
      if (!ok) {
        await supabase.auth.signOut();
        throw new Error('Este usuário não tem acesso ao painel. Peça ao administrador para liberar.');
      }
      navigate('/admin', { replace: true });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-zinc-100 p-4">
      <form onSubmit={submit} className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-card">
        <div className="mb-5 flex flex-col items-center gap-3 text-center">
          <img src="/brand/logo.webp" alt="" className="h-20 w-20 rounded-2xl border-2 border-accent object-cover" />
          <h1 className="flex items-center gap-2 text-xl font-extrabold"><Lock className="h-5 w-5" aria-hidden />Painel administrativo</h1>
        </div>
        {!isSupabaseConfigured && <div className="mb-4"><Alert kind="warning">Configure o Supabase no arquivo .env.local antes de entrar (veja o README).</Alert></div>}
        <div className="flex flex-col gap-3">
          <TextField label="E-mail" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
          <TextField label="Senha" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
          {error && <Alert kind="error">{error}</Alert>}
          <Button type="submit" loading={busy} block size="lg">Entrar</Button>
        </div>
      </form>
    </div>
  );
}
