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

const DURATION_KEY = 'alias_duration';
const DURATIONS: { value: CreateDuration; label: string }[] = [
  { value: '10min', label: '10 minutes' },
  { value: '1hour', label: '1 hour' },
  { value: '1day', label: '1 day' },
  { value: '1week', label: '1 week' },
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
  const { mailDomain, mailEnabled, aliasGraceHours } = useConfig();
  const { user } = useAuth();
  // The server applies the limit; this only explains it.
  const limited = mailEnabled && !!user && !user.emailVerified;
  const [name, setName] = useState('');
  const [chosen, setChosen] = useState(lastDuration);
  const duration = limited && chosen === '1week' ? '1day' : chosen;
  const [note, setNote] = useState('');
  const [isCreating, setIsCreating] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  /** Created, but the browser did not let us copy it without another click. */
  const [uncopied, setUncopied] = useState<Alias | null>(null);

  const slug = name.trim();
  const check = useSlugCheck(slug);
  const blocked = check.status === 'checking' || check.status === 'unavailable';

  const copy = async (alias: Alias) => {
    await copyText(alias.address);
    toast.success('Copied');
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
      setFailure(errorMessage(error, 'Failed to create alias'));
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
      <Modal isOpen onClose={onClose} title="Your address is ready">
        <div className="space-y-4 text-center">
          <p className="font-mono font-medium break-all text-slate-900">{uncopied.address}</p>
          <Button
            size="lg"
            className="w-full"
            data-autofocus
            onClick={() => copy(uncopied).catch(() => toast.error('Failed to copy. Select the address instead.'))}
          >
            <Copy className="mr-2 h-5 w-5" aria-hidden /> Copy address
          </Button>
          <Button variant="ghost" onClick={() => onDone(uncopied)}>
            Open inbox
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
      title="Create New Alias"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="create-alias" isLoading={isCreating} disabled={blocked}>
            {slug ? 'Create Custom Alias' : 'Generate Random Alias'}
          </Button>
        </>
      }
    >
      <form id="create-alias" className="space-y-4" onSubmit={create}>
        {failure && (
          <p role="alert" className="text-sm text-red-700">{failure}</p>
        )}
        <div className="space-y-2">
          <label htmlFor="alias-name" className="block text-sm font-medium text-slate-700">
            Name (leave empty for a random one)
          </label>
          <div className="flex items-center min-w-0">
            <Input
              id="alias-name"
              data-autofocus
              autoComplete="off"
              placeholder="myalias"
              value={name}
              onChange={(e) => setName(e.target.value.toLowerCase())}
              className={`rounded-r-none ${check.status === 'unavailable' ? 'border-red-500' : ''}`}
              maxLength={SLUG_MAX}
            />
            <span className="h-10 max-sm:h-11 flex shrink-0 max-w-[55%] items-center px-3 bg-slate-100 border border-l-0 border-slate-400 rounded-r-md text-sm text-slate-600">
              <span className="truncate" title={`@${mailDomain}`}>@{mailDomain}</span>
            </span>
          </div>
          <div role="status" className="text-sm min-h-5">
            {check.status === 'checking' && (
              <p className="text-slate-500 flex items-center">
                <RefreshCw className="h-3 w-3 mr-1 animate-spin" aria-hidden />
                Checking availability...
              </p>
            )}
            {check.status === 'available' && <p className="text-green-700">✓ Available</p>}
            {check.status === 'unavailable' && (
              <p className="text-red-700 flex items-center">
                <AlertCircle className="h-3 w-3 mr-1 shrink-0" aria-hidden />
                {check.message}
              </p>
            )}
            {check.status === 'failed' && (
              <p className="text-amber-700">Could not check. You can still try to create it.</p>
            )}
          </div>
        </div>

        <Input
          id="alias-note"
          label="Note (optional)"
          placeholder="What is this for?"
          autoComplete="off"
          maxLength={NOTE_MAX}
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />

        <fieldset className="space-y-2">
          <legend className="text-sm font-medium text-slate-700 mb-2">Lifetime</legend>
          <div className="grid grid-cols-2 gap-2">
            {DURATIONS.map((option) => (
              <label key={option.value} className="flex items-center gap-2 max-sm:min-h-11 text-sm text-slate-700">
                <input
                  type="radio"
                  name="duration"
                  value={option.value}
                  checked={duration === option.value}
                  disabled={limited && option.value === '1week'}
                  onChange={() => setChosen(option.value)}
                />
                {option.label}
              </label>
            ))}
          </div>
          {limited && (
            <p className="text-xs text-amber-700">
              Until your email address is verified, an address lasts 24 hours at most.{' '}
              <Link to="/settings" className="font-medium underline">Verify now</Link>
            </p>
          )}
        </fieldset>

        <div className="bg-slate-50 p-3 rounded border border-slate-200 text-xs text-slate-600">
          Emails are kept until {aliasGraceHours} hours after the address expired. A name of your own is reserved for
          good and cannot be used again once deleted.
        </div>
      </form>
    </Modal>
  );
};

export default CreateAliasDialog;
