import { LoaderCircle } from 'lucide-react';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg';

const VARIANT: Record<ButtonVariant, string> = {
  // Ink is the main call to action; gold is never a main button (brief).
  primary: 'bg-ink-800 text-paper hover:bg-ink-900 shadow-card',
  secondary: 'bg-paper text-ink-800 ring-1 ring-inset ring-ink-800/20 hover:bg-slate-050',
  ghost: 'text-ink-700 hover:bg-slate-100',
  danger: 'bg-red-700 text-paper hover:bg-red-700/90 shadow-card',
};

const SIZE: Record<ButtonSize, string> = {
  sm: 'h-8 px-3.5 text-xs gap-1.5',
  md: 'h-10 px-4.5 text-[13px] gap-2',
  lg: 'h-12 px-6 text-sm gap-2',
};

/** Classes for a button, also used for links that look like buttons. */
export function buttonClass(variant: ButtonVariant = 'primary', size: ButtonSize = 'md', extra = ''): string {
  return `inline-flex shrink-0 items-center justify-center whitespace-nowrap rounded-full font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${VARIANT[variant]} ${SIZE[size]} ${extra}`;
}

/** A button: primary (ink), secondary, ghost or danger; sm, md or lg. While loading it is disabled and shows a spinner. */
export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  icon,
  className = '',
  disabled,
  children,
  type = 'button',
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant; size?: ButtonSize; loading?: boolean; icon?: React.ReactNode; ref?: React.Ref<HTMLButtonElement> }) {
  return (
    <button type={type} disabled={disabled || loading} aria-busy={loading || undefined} className={buttonClass(variant, size, className)} {...rest}>
      {loading ? <LoaderCircle aria-hidden="true" size={16} className="animate-spin" /> : icon}
      {children}
    </button>
  );
}
