import { forwardRef, type ButtonHTMLAttributes } from 'react';
import { Loader2 } from 'lucide-react';

type Variant = 'primary' | 'secondary' | 'dark' | 'ghost' | 'danger' | 'whatsapp' | 'outline';
const styles: Record<Variant, string> = {
  primary: 'bg-btn text-white hover:brightness-95',
  secondary: 'bg-accent text-ink hover:brightness-95',
  dark: 'bg-ink text-white hover:bg-zinc-800',
  ghost: 'bg-transparent text-ink hover:bg-zinc-100',
  outline: 'border border-zinc-300 bg-white text-ink hover:bg-zinc-50',
  danger: 'bg-red-700 text-white hover:bg-red-800',
  whatsapp: 'bg-ok text-white hover:brightness-95'
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
  block?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'primary', size = 'md', loading, block, className = '', children, disabled, ...rest },
  ref
) {
  const h = size === 'lg' ? 'h-14 px-5 text-[16px]' : size === 'sm' ? 'h-10 px-3 text-sm' : 'h-12 px-4 text-[15px]';
  return (
    <button
      ref={ref}
      disabled={disabled || loading}
      className={`inline-flex items-center justify-center gap-2 rounded-xl font-bold transition active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 ${h} ${styles[variant]} ${block ? 'w-full' : ''} ${className}`}
      {...rest}
    >
      {loading && <Loader2 className="h-5 w-5 animate-spin" aria-hidden />}
      {children}
    </button>
  );
});
