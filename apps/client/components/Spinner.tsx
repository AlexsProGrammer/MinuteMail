import React from 'react';
import { cn } from '../utils/cn';

interface SpinnerProps {
  /** What is loading, for screen readers. */
  label: string;
  className?: string;
}

const Spinner: React.FC<SpinnerProps> = ({ label, className }) => (
  <div role="status" aria-label={label} className={cn('flex justify-center p-4', className)}>
    <div className="h-8 w-8 animate-spin rounded-full border-b-2 border-blue-600" />
  </div>
);

export default Spinner;
