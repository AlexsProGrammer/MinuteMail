import React from 'react';
import { SHORTCUTS } from '../hooks/useShortcuts';
import Modal from './Modal';

interface ShortcutsDialogProps {
  isOpen: boolean;
  onClose: () => void;
  enabled: boolean;
  onChange: (enabled: boolean) => void;
}

const ShortcutsDialog: React.FC<ShortcutsDialogProps> = ({ isOpen, onClose, enabled, onChange }) => (
  <Modal isOpen={isOpen} onClose={onClose} title="Keyboard shortcuts">
    <dl className="divide-y divide-slate-100 text-sm">
      {SHORTCUTS.map(({ key, label }) => (
        <div key={key} className="flex justify-between py-2">
          <dt><kbd className="rounded border border-slate-300 bg-slate-50 px-2 py-0.5 font-mono">{key}</kbd></dt>
          <dd className="text-slate-700">{label}</dd>
        </div>
      ))}
    </dl>
    <label className="mt-4 flex items-center gap-2 min-h-11 text-sm text-slate-700">
      <input type="checkbox" checked={enabled} onChange={(e) => onChange(e.target.checked)} className="h-5 w-5 accent-blue-600" />
      Keyboard shortcuts are on
    </label>
  </Modal>
);

export default ShortcutsDialog;
