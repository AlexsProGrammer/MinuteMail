import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, Copy, RefreshCw } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';
import { useConfig } from '../context/ConfigContext';
import { useSlugCheck } from '../hooks/useSlugCheck';
import { Alias, CreateDuration } from '../types';
import { copyText } from '../utils/clipboard';
import { errorMessage } from '../utils/errors';
import { SLUG_MAX } from '../utils/slug';
import Button from './Button';
import Input from './Input';
import Modal from './Modal';
import { NOTE_MAX } from './NoteEditor';
import { useTranslation } from 'react-i18next';

const DURATION_KEY = 'alias_duration';
const DURATIONS: { value: CreateDuration }[] = [
  { value: '10min' },
  { value: '1hour' },
  { value: '1day' },
  { value: '1week' },
];

const lastDuration = (): CreateDuration => {
  const stored = localStorage.getItem(DURATION_KEY);
  return DURATIONS.find((option) => option.value === stored)?.value ?? '1hour';
};

interface CreateAliasDialogProps {
  onClose: () => void;
  /** The address exists. */
  onCreated: (alias: Alias) => void;
  /** It is copied, or the user goes on without. */
  onDone: (alias: Alias) => void;
}

/** Mount it to open it, so that it starts empty every time. */
const CreateAliasDialog: React.FC<CreateAliasDialogProps> = ({ onClose, onCreated, onDone }) => {
  const { t } = useTranslation();
  const { mailDomain, mailEnabled, aliasGraceHours } = useConfig();
  const { user } = useAuth();
  // The server applies the limit; this only explains it.
  const limited = mailEnabled && !!user && !user.emailVerified;
  const [name, setName] = useState('');
  const [chosen, setChosen] = useState(lastDuration);
  const duration = limited && chosen === '1week' ? '1day' : chosen;
  const [note, setNote] = useState('');
  const [isCreating, setIsCreating] = useState(false);
  const [failure, setFailure] = useState<{ cause: unknown } | null>(null);
  /** Created, but the browser did not let us copy it without another click. */
  const [uncopied, setUncopied] = useState<Alias | null>(null);

  const slug = name.trim();
  const check = useSlugCheck(slug);
  const blocked = check.status === 'checking' || check.status === 'unavailable';

  const copy = async (alias: Alias) => {
    await copyText(alias.address);
    toast.success(t('create.copied'));
    onDone(alias);
  };

  const create = async (event: React.FormEvent) => {
    event.preventDefault();
    if (blocked || isCreating) return;
    setIsCreating(true);
    setFailure(null);
    let alias: Alias;
    try {
      alias = (await api.post<Alias>('/aliases', { slug: slug || undefined, duration, note: note.trim() || undefined })).data;
    } catch (error) {
      console.error('Failed to create alias', error);
      // Inside the dialog: a toast would lie behind it.
      setFailure({ cause: error });
      setIsCreating(false);
      return;
    }
    localStorage.setItem(DURATION_KEY, chosen);
    onCreated(alias);
    try {
      await copy(alias);
    } catch {
      setUncopied(alias);
    }
  };

  if (uncopied) {
    return (
      <Modal isOpen onClose={onClose} title={t('create.ready')}>
        <div className="space-y-4 text-center">
          <p className="font-mono font-medium break-all text-fg">{uncopied.address}</p>
          <Button
            size="lg"
            className="w-full"
            data-autofocus
            onClick={() => copy(uncopied).catch(() => toast.error(t('create.copyFailed')))}
          >
            <Copy className="mr-2 h-5 w-5" aria-hidden /> {t('alias.copy')}
          </Button>
          <Button variant="ghost" onClick={() => onDone(uncopied)}>
            {t('create.openInbox')}
          </Button>
        </div>
      </Modal>
    );
  }

  return (
    <Modal
      isOpen
      onClose={onClose}
      keepOpen={isCreating || !!slug || !!note}
      title={t('create.title')}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" form="create-alias" isLoading={isCreating} disabled={blocked}>
            {slug ? t('create.custom') : t('create.random')}
          </Button>
        </>
      }
    >
      <form id="create-alias" className="space-y-4" onSubmit={create}>
        {failure && (
          <p role="alert" className="text-sm text-danger-fg">{errorMessage(failure.cause, t('alias.createFailed'))}</p>
        )}
        <div className="space-y-2">
          <label htmlFor="alias-name" className="block text-sm font-medium text-fg-soft">
            {t('create.name')}
          </label>
          <div className="flex items-center min-w-0">
            <Input
              id="alias-name"
              data-autofocus
              autoComplete="off"
              placeholder={t('create.namePlaceholder')}
              value={name}
              onChange={(e) => setName(e.target.value.toLowerCase())}
              className={`rounded-r-none ${check.status === 'unavailable' ? 'border-red-500' : ''}`}
              maxLength={SLUG_MAX}
            />
            <span className="h-10 max-sm:h-11 flex shrink-0 max-w-[55%] items-center px-3 bg-muted border border-l-0 border-field rounded-r-md text-sm text-fg-muted">
              <span className="truncate" title={`@${mailDomain}`}>@{mailDomain}</span>
            </span>
          </div>
          <div role="status" className="text-sm min-h-5">
            {check.status === 'checking' && (
              <p className="text-fg-muted flex items-center">
                <RefreshCw className="h-3 w-3 mr-1 animate-spin" aria-hidden />
                {t('create.checking')}
              </p>
            )}
            {check.status === 'available' && <p className="text-ok-fg">{t('create.available')}</p>}
            {check.status === 'unavailable' && (
              <p className="text-danger-fg flex items-center">
                <AlertCircle className="h-3 w-3 mr-1 shrink-0" aria-hidden />
                {check.message}
              </p>
            )}
            {check.status === 'failed' && (
              <p className="text-warn-fg">{t('create.checkFailed')}</p>
            )}
          </div>
        </div>

        <Input
          id="alias-note"
          label={t('create.noteLabel')}
          placeholder={t('common.notePlaceholder')}
          autoComplete="off"
          maxLength={NOTE_MAX}
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />

        <fieldset className="space-y-2">
          <legend className="text-sm font-medium text-fg-soft mb-2">{t('create.lifetime')}</legend>
          <div className="grid grid-cols-2 gap-2">
            {DURATIONS.map((option) => (
              <label key={option.value} className="flex items-center gap-2 max-sm:min-h-11 text-sm text-fg-soft">
                <input
                  type="radio"
                  name="duration"
                  value={option.value}
                  checked={duration === option.value}
                  disabled={limited && option.value === '1week'}
                  onChange={() => setChosen(option.value)}
                />
                {t(`create.${option.value}`)}
              </label>
            ))}
          </div>
          {limited && (
            <p className="text-xs text-warn-fg">
              {t('common.unverifiedLimit')}{' '}
              <Link to="/settings" className="font-medium underline">{t('common.verifyNow')}</Link>
            </p>
          )}
        </fieldset>

        <div className="bg-page p-3 rounded border border-line text-xs text-fg-muted">
          {t('create.kept', { hours: aliasGraceHours })}
        </div>
      </form>
    </Modal>
  );
};

export default CreateAliasDialog;
