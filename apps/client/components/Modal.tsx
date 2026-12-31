import React, { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  /** While an action runs or something typed would be lost: a click beside it does nothing. */
  keepOpen?: boolean;
  /** For long lines, such as the headers of an email. */
  wide?: boolean;
}

/**
 * A native dialog, which keeps the focus inside, closes with Escape and lies
 * above everything. Mark the field to start in with "data-autofocus".
 */
const Dialog: React.FC<Omit<ModalProps, 'isOpen'>> = ({ onClose, title, children, footer, keepOpen, wide }) => {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  // A drag from inside that ends beside the dialog is not a click beside it.
  const pressedBeside = useRef(false);

  useEffect(() => {
    const dialog = ref.current!;
    const trigger = document.activeElement as HTMLElement | null;
    dialog.showModal();
    dialog.querySelector<HTMLElement>('[data-autofocus]')?.focus();
    return () => {
      dialog.close();
      // The trigger may be gone, for example the row that was deleted.
      if (trigger?.isConnected && trigger !== document.body) trigger.focus();
      else document.getElementById('main')?.focus();
    };
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      // Escape: the owner of the state decides.
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      // Closed by the browser anyway, as for a second Escape.
      onClose={() => {
        if (!ref.current?.open) onClose();
      }}
      onMouseDown={(event) => {
        pressedBeside.current = event.target === event.currentTarget;
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget && pressedBeside.current && !keepOpen) onClose();
      }}
      className={`m-auto w-[calc(100%-2rem)] ${wide ? 'max-w-3xl' : 'max-w-md'} max-h-[90dvh] overflow-y-auto rounded-lg border border-slate-200 bg-white p-0 text-left text-slate-900 shadow-xl backdrop:bg-slate-900/50 animate-in fade-in zoom-in-95 duration-200 max-sm:mb-0 max-sm:w-full max-sm:max-w-full max-sm:rounded-b-none max-sm:slide-in-from-bottom`}
    >
      <div>
        <div className="flex items-center justify-between gap-2 p-4 border-b border-slate-100">
          <h2 id={titleId} className="text-lg font-semibold text-slate-900">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="flex items-center justify-center text-slate-500 hover:text-slate-700 transition-colors p-1 rounded-md hover:bg-slate-100"
          >
            <X className="h-5 w-5" aria-hidden />
          </button>
        </div>

        <div className={`p-4 sm:p-6 ${footer ? '' : 'max-sm:pb-[max(1rem,env(safe-area-inset-bottom))]'}`}>{children}</div>

        {footer && (
          <div className="flex flex-wrap justify-end gap-3 px-4 sm:px-6 py-4 max-sm:pb-[max(1rem,env(safe-area-inset-bottom))] bg-slate-50 border-t border-slate-100">
            {footer}
          </div>
        )}
      </div>
    </dialog>
  );
};

const Modal: React.FC<ModalProps> = ({ isOpen, ...props }) => (isOpen ? <Dialog {...props} /> : null);

export default Modal;
