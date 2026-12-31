import React from 'react';
import { AlertTriangle, ExternalLink } from 'lucide-react';
import Button from './Button';
import Modal from './Modal';
import { EmailLink } from './EmailFrame';

interface LinkDialogProps {
  link: EmailLink | null;
  onClose: () => void;
}

const LinkDialog: React.FC<LinkDialogProps> = ({ link, onClose }) => {
  const open = () => {
    if (!link) return;
    window.open(link.href, '_blank', 'noopener,noreferrer');
    onClose();
  };

  return (
    <Modal
      isOpen={!!link}
      onClose={onClose}
      title="Open External Link"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={open}>
            <ExternalLink className="h-4 w-4 mr-1.5" />
            Open Link
          </Button>
        </>
      }
    >
      {link && (
        <div className="flex items-start">
          <AlertTriangle className="h-6 w-6 text-amber-500 mr-3 mt-0.5 shrink-0" />
          <div className="min-w-0">
            <p className="text-slate-700 mb-2">
              You are about to open an external link. Be cautious as this could be a phishing attempt.
            </p>
            <div className="bg-slate-100 rounded p-3 break-all text-sm font-mono text-slate-600 max-h-40 overflow-auto">
              {link.href}
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
};

export default LinkDialog;
