import React from 'react';
import { Link } from 'react-router-dom';
import { useTitle } from '../hooks/useTitle';

const NotFound: React.FC = () => {
  useTitle('Page not found');
  return (
    <div className="flex flex-col items-center justify-center min-h-[60vh] space-y-4 text-center">
      <h1 className="text-3xl font-bold text-slate-900">Page not found</h1>
      <p className="text-slate-600">There is nothing at this address.</p>
      <Link to="/" className="text-blue-600 font-medium hover:underline">
        Back to the start page
      </Link>
    </div>
  );
};

export default NotFound;
