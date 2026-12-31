import React from 'react';
import { AlertTriangle, ExternalLink } from 'lucide-react';
import Button from './Button';
import CopyButton from './CopyButton';
import Modal from './Modal';
import { EmailLink } from './EmailFrame';
import { describeLink } from '../utils/link-info';

interface LinkDialogProps {
  link: EmailLink | null;
  onClose: () => void;
}

const Warning: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div role="alert" className="flex items-start gap-2 rounded border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
    <AlertTriangle className="h-5 w-5 shrink-0 text-amber-500" />
    <p className="min-w-0">{children}</p>
  </div>
);

const LinkDialog: React.FC<LinkDialogProps> = ({ link, onClose }) => {
  const open = () => {
    if (!link) return;
    window.open(link.href, '_blank', 'noopener,noreferrer');
    onClose();
  };
  const info = link && describeLink(link.href, link.text);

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
      {link && info && (
        <div className="space-y-3">
          <p className="text-slate-700">
            You are about to open an external link. Be cautious as this could be a phishing attempt.
          </p>
          <div>
            <p className="break-all font-bold text-slate-900">{info.domain}</p>
            <div className="mt-1 flex items-start gap-1 rounded bg-slate-100 p-3">
              <span className="min-w-0 flex-1 max-h-40 overflow-auto break-all font-mono text-sm text-slate-600">
                {info.address}
              </span>
              <CopyButton text={info.address} title="Copy link" />
            </div>
          </div>
          {info.shownDomain && (
            <Warning>
              The email shows <strong className="break-all">{info.shownDomain}</strong>, but the link leads to{' '}
              <strong className="break-all">{info.domain}</strong>.
            </Warning>
          )}
          {info.international && (
            <Warning>
              This domain uses international characters, which can look like other letters. Its technical spelling is{' '}
              <strong className="break-all">{info.domain}</strong>; the email writes the address as{' '}
              <span className="break-all">{link.href}</span>.
            </Warning>
          )}
        </div>
      )}
    </Modal>
  );
};

export default LinkDialog;
