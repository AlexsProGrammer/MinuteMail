import React from 'react';
import { AlertTriangle, ExternalLink } from 'lucide-react';
import Button from './Button';
import CopyButton from './CopyButton';
import Modal from './Modal';
import { EmailLink } from './EmailFrame';
import { describeLink } from '../utils/link-info';
import { Trans, useTranslation } from 'react-i18next';

interface LinkDialogProps {
  link: EmailLink | null;
  onClose: () => void;
}

const Warning: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div role="alert" className="flex items-start gap-2 rounded border border-amber-300 bg-amber-50 p-3 text-sm text-warn-fg">
    <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600" />
    <p className="min-w-0">{children}</p>
  </div>
);

const LinkDialog: React.FC<LinkDialogProps> = ({ link, onClose }) => {
  const { t } = useTranslation();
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
      title={t('link.title')}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button onClick={open}>
            <ExternalLink className="h-4 w-4 mr-1.5" />
            {t('link.open')}
          </Button>
        </>
      }
    >
      {link && info && (
        <div className="space-y-3">
          <p className="text-fg-soft">
            {t('link.intro')}
          </p>
          <div>
            <p className="break-all font-bold text-fg">{info.domain}</p>
            <div className="mt-1 flex items-start gap-1 rounded bg-muted p-3">
              <span className="min-w-0 flex-1 max-h-40 overflow-auto break-all font-mono text-sm text-fg-muted">
                {info.address}
              </span>
              <CopyButton text={info.address} title={t('common.copyLink')} />
            </div>
          </div>
          {info.shownDomain && (
            <Warning>
              <Trans
                i18nKey="link.mismatch"
                values={{ shown: info.shownDomain, domain: info.domain }}
                components={{ 1: <strong className="break-all" />, 3: <strong className="break-all" /> }}
              />
            </Warning>
          )}
          {info.international && (
            <Warning>
              <Trans
                i18nKey="link.international"
                values={{ domain: info.domain, href: link.href }}
                components={{ 1: <strong className="break-all" />, 3: <span className="break-all" /> }}
              />
            </Warning>
          )}
        </div>
      )}
    </Modal>
  );
};

export default LinkDialog;
