/** Shared look of text inputs, textareas and the Select trigger (1.5px border, 12px radius). */
export const FIELD_CLASS =
  'w-full rounded-field border-[1.5px] border-slate-300 bg-paper px-3 text-sm font-normal text-ink-800 placeholder:text-slate-400 hover:border-slate-400 focus-visible:border-gold-500 aria-[invalid=true]:border-red-700 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400';

/**
 * A form field: the label wraps its control, its hint and its error, so the
 * error sits next to the field it is about (U2). Errors are red text with an
 * icon-free lead; the control itself turns red through aria-invalid.
 */
export function Field({
  label,
  labelId,
  hint,
  error,
  errorTestId,
  errorRole,
  children,
  className = '',
}: {
  label: React.ReactNode;
  /** Id of the label text, for controls that point at it with aria-labelledby (Select). */
  labelId?: string;
  hint?: React.ReactNode;
  error?: React.ReactNode;
  errorTestId?: string;
  errorRole?: 'alert';
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <label className={`flex min-w-0 flex-col gap-1.5 ${className}`}>
      <span id={labelId} className="text-[13px] font-semibold text-ink-800">
        {label}
      </span>
      {children}
      {hint}
      {error && (
        <span className="text-xs font-medium text-red-700" role={errorRole} data-testid={errorTestId}>
          {error}
        </span>
      )}
    </label>
  );
}

/** A text input in the field style. Pass `ref` through for react-hook-form's register. */
export function Input({ className = '', ...rest }: React.InputHTMLAttributes<HTMLInputElement> & { ref?: React.Ref<HTMLInputElement> }) {
  return <input className={`h-11 ${FIELD_CLASS} ${className}`} {...rest} />;
}

/** An amount in whole pesos, with a ₱ prefix. */
export function MoneyInput({ className = '', ...rest }: React.InputHTMLAttributes<HTMLInputElement> & { ref?: React.Ref<HTMLInputElement> }) {
  return (
    // The ₱ is drawn by CSS, not a text node, so the field's label text stays exactly its label.
    <span className="relative flex before:pointer-events-none before:absolute before:inset-y-0 before:left-3 before:grid before:place-items-center before:text-sm before:font-semibold before:text-slate-500 before:content-['₱']">
      <input inputMode="numeric" className={`h-11 pl-7 tabular-nums ${FIELD_CLASS} ${className}`} {...rest} />
    </span>
  );
}

export function Textarea({ className = '', ...rest }: React.TextareaHTMLAttributes<HTMLTextAreaElement> & { ref?: React.Ref<HTMLTextAreaElement> }) {
  return <textarea className={`py-2.5 ${FIELD_CLASS} ${className}`} {...rest} />;
}

/** Native checkbox and radio, styled with the gold accent (their roles stay native). */
export const CHECKBOX_CLASS = 'h-4 w-4 shrink-0 rounded border-slate-300 accent-ink-800 disabled:opacity-50';
export const RADIO_CLASS = 'h-4 w-4 shrink-0 accent-ink-800 disabled:opacity-50';

/** A radio drawn as a selectable card (the decision choice). */
export function RadioCard({ label, description, className = '', ...rest }: React.InputHTMLAttributes<HTMLInputElement> & { label: React.ReactNode; description?: React.ReactNode }) {
  return (
    <label
      className={`flex cursor-pointer items-start gap-3 rounded-field border-[1.5px] border-slate-200 bg-paper px-3.5 py-3 hover:border-slate-300 has-checked:border-ink-800 has-checked:bg-slate-050 has-disabled:cursor-not-allowed has-disabled:opacity-50 ${className}`}
    >
      <input type="radio" className={`mt-0.5 ${RADIO_CLASS}`} {...rest} />
      <span className="flex flex-col">
        <span className="text-[13.5px] font-semibold text-ink-800">{label}</span>
        {description && <span className="text-xs text-slate-500">{description}</span>}
      </span>
    </label>
  );
}
