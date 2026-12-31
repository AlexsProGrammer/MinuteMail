import React from 'react';
import { Link } from 'react-router-dom';
import { useTitle } from '../hooks/useTitle';
import { useTranslation } from 'react-i18next';

const NotFound: React.FC = () => {
  const { t } = useTranslation();
  useTitle(t('notFound.title'));
  return (
    <div className="flex flex-col items-center justify-center min-h-[60vh] space-y-4 text-center">
      <h1 className="text-3xl font-bold text-fg">{t('notFound.title')}</h1>
      <p className="text-fg-muted">{t('notFound.text')}</p>
      <Link to="/" className="text-link font-medium hover:underline">
        {t('notFound.back')}
      </Link>
    </div>
  );
};

export default NotFound;
