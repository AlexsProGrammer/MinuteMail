import React, { useState } from 'react';
import { Copy, Check } from 'lucide-react';
import Button from './Button';
import { cn } from '../utils/cn';
import toast from 'react-hot-toast';
import { copyText } from '../utils/clipboard';
import { useTranslation } from 'react-i18next';

interface CopyButtonProps {
  text: string;
  className?: string;
  title?: string;
}

const CopyButton: React.FC<CopyButtonProps> = ({ text, className, title }) => {
  const { t } = useTranslation();
  const label = title ?? t('copy.default');
  const [copied, setCopied] = useState(false);

  const handleCopy = async (e: React.MouseEvent) => {
    e.stopPropagation(); // Prevent triggering parent click events (e.g. in a table row)
    try {
      await copyText(text);
      setCopied(true);
      toast.success(t('copy.done'));
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error('Failed to copy!', err);
      toast.error(t('copy.failed'));
    }
  };

  return (
    <Button 
      variant="ghost" 
      size="sm" 
      onClick={handleCopy} 
      title={label}
      aria-label={label}
      className={cn("transition-all duration-200", copied ? "text-ok-fg" : "text-fg-muted hover:text-link", className)}
    >
      {copied ? <Check className="h-4 w-4" aria-hidden /> : <Copy className="h-4 w-4" aria-hidden />}
    </Button>
  );
};

export default CopyButton;
