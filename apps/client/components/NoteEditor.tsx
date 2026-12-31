import React, { useRef, useState } from 'react';
import { Pencil } from 'lucide-react';
import { useTranslation } from 'react-i18next';

export const NOTE_MAX = 60;

interface NoteEditorProps {
  note?: string | null;
  onSave: (note: string) => void;
}

/** The note above an address, edited where it stands. */
const NoteEditor: React.FC<NoteEditorProps> = ({ note, onSave }) => {
  const { t } = useTranslation();
  const [draft, setDraft] = useState<string | null>(null);
  // Enter and Escape close the field, which may also report that it lost the focus.
  const open = useRef(false);

  const finish = (save: boolean) => {
    if (!open.current || draft === null) return;
    open.current = false;
    setDraft(null);
    if (save && draft.trim() !== (note ?? '')) onSave(draft.trim());
  };

  if (draft !== null) {
    return (
      <input
        autoFocus
        aria-label={t('common.note')}
        placeholder={t('common.notePlaceholder')}
        maxLength={NOTE_MAX}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => finish(true)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') finish(true);
          if (e.key === 'Escape') finish(false);
        }}
        className="block w-full max-w-xs rounded border border-field px-2 py-0.5 text-xs font-normal"
      />
    );
  }

  return (
    <button
      type="button"
      title={note ? t('alias.editNote') : t('alias.addNote')}
      onClick={() => {
        open.current = true;
        setDraft(note ?? '');
      }}
      className="flex items-center gap-1 text-xs font-normal text-fg-muted hover:text-link text-left break-all"
    >
      {note || <span className="text-fg-muted">{t('alias.addNote')}</span>}
      <Pencil className="h-3 w-3 shrink-0" aria-hidden />
    </button>
  );
};

export default NoteEditor;
