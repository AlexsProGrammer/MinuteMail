import React from 'react';
import { SHORTCUTS } from '../hooks/useShortcuts';
import Modal from './Modal';
import { useTranslation } from 'react-i18next';

interface ShortcutsDialogProps {
  isOpen: boolean;
  onClose: () => void;
  enabled: boolean;
  onChange: (enabled: boolean) => void;
}

const ShortcutsDialog: React.FC<ShortcutsDialogProps> = ({ isOpen, onClose, enabled, onChange }) => {
  const { t } = useTranslation();
  return (
  <Modal isOpen={isOpen} onClose={onClose} title={t('toolbar.shortcuts')}>
    <dl className="divide-y divide-line-soft text-sm">
      {SHORTCUTS.map(({ key, label }) => (
        <div key={key} className="flex justify-between py-2">
          <dt><kbd className="rounded border border-line-strong bg-page px-2 py-0.5 font-mono">{key}</kbd></dt>
          <dd className="text-fg-soft">{t(label)}</dd>
        </div>
      ))}
    </dl>
    <label className="mt-4 flex items-center gap-2 min-h-11 text-sm text-fg-soft">
      <input type="checkbox" checked={enabled} onChange={(e) => onChange(e.target.checked)} className="h-5 w-5 accent-blue-600" />
      {t('shortcuts.on')}
    </label>
  </Modal>
  );
};

export default ShortcutsDialog;
