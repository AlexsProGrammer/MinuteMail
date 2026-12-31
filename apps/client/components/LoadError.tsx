import React from 'react';
import { AlertCircle } from 'lucide-react';
import Button from './Button';
import { useTranslation } from 'react-i18next';

interface LoadErrorProps {
  message: string;
  onRetry: () => void;
}

const LoadError: React.FC<LoadErrorProps> = ({ message, onRetry }) => {
  const { t } = useTranslation();
  return (
  <div role="alert" className="p-8 flex flex-col items-center text-center space-y-3">
    <AlertCircle className="h-8 w-8 text-red-500" />
    <p className="text-sm text-fg-muted">{message}</p>
    <Button variant="outline" size="sm" onClick={onRetry}>
      {t('common.tryAgain')}
    </Button>
  </div>
  );
};

export default LoadError;
