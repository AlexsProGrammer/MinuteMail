import React from 'react';
import { Link } from 'react-router-dom';
import { useConfig } from '../context/ConfigContext';
import { useTranslation } from 'react-i18next';

/** The legal pages that the operator has written. */
const LegalLinks: React.FC = () => {
  const { t } = useTranslation();
  const { legal } = useConfig();
  const className = 'underline inline-flex items-center max-sm:min-h-11';
  return (
    <>
      {legal?.privacy && (
        <Link to="/privacy" className={className}>{t('common.privacy')}</Link>
      )}
      {legal?.imprint && (
        <Link to="/imprint" className={className}>{t('common.imprint')}</Link>
      )}
    </>
  );
};

export default LegalLinks;
