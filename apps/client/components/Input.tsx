import React, { useId, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { cn } from '../utils/cn';

interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  /** A rule to know before typing, shown below the field. */
  hint?: string;
  error?: string;
}

const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, label, hint, error, id, type, ...props }, ref) => {
    const generated = useId();
    const inputId = id ?? generated;
    const [shown, setShown] = useState(false);
    const isPassword = type === 'password';
    return (
      <div className="w-full min-w-0 space-y-2">
        {label && (
          <label htmlFor={inputId} className="block text-sm font-medium leading-6 text-slate-700">
            {label}
          </label>
        )}
        <div className="relative">
          <input
            ref={ref}
            id={inputId}
            type={isPassword && shown ? 'text' : type}
            aria-invalid={error ? true : undefined}
            aria-describedby={hint ? `${inputId}-hint` : undefined}
            className={cn(
              'flex h-10 w-full rounded-md border border-slate-400 bg-white px-3 py-2 text-base sm:text-sm placeholder:text-slate-500 disabled:cursor-not-allowed disabled:opacity-50',
              isPassword && 'pr-12',
              error && 'border-red-600',
              className,
            )}
            {...props}
          />
          {isPassword && (
            <button
              type="button"
              aria-label={label ? `Show ${label.toLowerCase()}` : 'Show password'}
              aria-pressed={shown}
              onClick={() => setShown((value) => !value)}
              className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-md text-slate-600 hover:text-slate-900"
            >
              {shown ? <EyeOff className="h-4 w-4" aria-hidden /> : <Eye className="h-4 w-4" aria-hidden />}
            </button>
          )}
        </div>
        {hint && (
          <p id={`${inputId}-hint`} className="text-xs text-slate-600">
            {hint}
          </p>
        )}
        {error && <p className="text-sm text-red-700">{error}</p>}
      </div>
    );
  },
);

Input.displayName = 'Input';

export default Input;
