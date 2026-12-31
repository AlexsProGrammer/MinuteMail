import React from 'react';

const Spinner: React.FC<{ label: string }> = ({ label }) => (
  <div role="status" aria-label={label} className="p-4">
    <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-blue-600 mx-auto" />
  </div>
);

export default Spinner;
