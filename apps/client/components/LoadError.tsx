import React from 'react';
import { AlertCircle } from 'lucide-react';
import Button from './Button';

interface LoadErrorProps {
  message: string;
  onRetry: () => void;
}

const LoadError: React.FC<LoadErrorProps> = ({ message, onRetry }) => (
  <div role="alert" className="p-8 flex flex-col items-center text-center space-y-3">
    <AlertCircle className="h-8 w-8 text-red-500" />
    <p className="text-sm text-slate-600">{message}</p>
    <Button variant="outline" size="sm" onClick={onRetry}>
      Try again
    </Button>
  </div>
);

export default LoadError;
