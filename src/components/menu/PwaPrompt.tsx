import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { WifiOff } from 'lucide-react';

/** Registra o service worker e avisa quando o aparelho fica sem internet. */
export function PwaPrompt() {
  useRegisterSW({ immediate: true });
  const [online, setOnline] = useState(typeof navigator === 'undefined' ? true : navigator.onLine);
  const { pathname } = useLocation();
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);
  if (online) return null;
  return (
    <div role="status" className={`fixed inset-x-3 z-40 mx-auto flex max-w-md items-center gap-3 rounded-xl bg-ink px-4 py-3 text-sm font-semibold text-white shadow-lg ${pathname.startsWith('/admin') ? 'bottom-3' : 'top-3'}`}>
      <WifiOff className="h-5 w-5 shrink-0" aria-hidden />
      Sem internet. Você pode olhar o cardápio, mas o pedido só é enviado com conexão.
    </div>
  );
}
