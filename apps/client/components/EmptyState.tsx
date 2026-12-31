import React from 'react';
import { cn } from '../utils/cn';

interface EmptyStateProps {
  icon: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;
  title: React.ReactNode;
  children?: React.ReactNode;
  className?: string;
}

/** What is shown where there is nothing yet. */
const EmptyState: React.FC<EmptyStateProps> = ({ icon: Icon, title, children, className }) => (
  <div className={cn('flex flex-col items-center text-center p-8 text-slate-600', className)}>
    <div className="bg-slate-100 p-4 rounded-full mb-3">
      <Icon className="h-8 w-8 text-slate-500" aria-hidden />
    </div>
    <p className="font-medium text-slate-700">{title}</p>
    {children}
  </div>
);

export default EmptyState;
