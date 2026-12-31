import React from 'react';
import { Link } from 'react-router-dom';
import { useConfig } from '../context/ConfigContext';

/** The legal pages that the operator has written. */
const LegalLinks: React.FC = () => {
  const { legal } = useConfig();
  const className = 'underline inline-flex items-center max-sm:min-h-11';
  return (
    <>
      {legal?.privacy && (
        <Link to="/privacy" className={className}>Privacy</Link>
      )}
      {legal?.imprint && (
        <Link to="/imprint" className={className}>Imprint</Link>
      )}
    </>
  );
};

export default LegalLinks;
