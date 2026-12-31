import React from 'react';
import toast from 'react-hot-toast';
import { Copy } from 'lucide-react';
import Button from './Button';
import { copyText } from '../utils/clipboard';
import { cn } from '../utils/cn';
import { Trans, useTranslation } from 'react-i18next';

interface CopyCodeButtonProps {
  code: string;
  onCopied?: () => void;
  className?: string;
}

/** One click copies the code of a verification email. */
const CopyCodeButton: React.FC<CopyCodeButtonProps> = ({ code, onCopied, className }) => {
  const { t } = useTranslation();
  const copy = async () => {
    try {
      await copyText(code);
    } catch {
      toast.error(t('copy.failed'));
      return;
    }
    toast.success(t('copy.codeDone'));
    onCopied?.();
  };

  return (
    <Button
      variant="secondary"
      size="sm"
      onClick={copy}
      className={cn('max-sm:min-h-11 pointer-coarse:min-h-11', className)}
    >
      <Copy className="h-4 w-4 mr-1.5 shrink-0" aria-hidden />
      <span>
        <Trans i18nKey="copy.code" values={{ code }} components={{ 1: <span className="font-mono tracking-wide" /> }} />
      </span>
    </Button>
  );
};

export default CopyCodeButton;
