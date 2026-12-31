import React, { useCallback, useEffect, useState } from 'react';
import Markdown from 'react-markdown';
import api from '../api/axios';
import LoadError from '../components/LoadError';
import { errorMessage } from '../utils/errors';
import { useTitle } from '../hooks/useTitle';
import { useTranslation } from 'react-i18next';

const styles =
  '[&_h1]:text-3xl [&_h1]:font-bold [&_h2]:text-xl [&_h2]:font-semibold [&_h2]:mt-6 ' +
  'break-words [&_pre]:whitespace-pre-wrap [&_p]:my-3 [&_ul]:list-disc [&_ul]:pl-6 [&_a]:underline [&_a]:text-link';

/** A legal text of the operator. Readable without a login. */
const Legal: React.FC<{ page: 'privacy' | 'imprint' }> = ({ page }) => {
  const { t } = useTranslation();
  const title = t(`common.${page}`);
  useTitle(title);
  const [markdown, setMarkdown] = useState<string | null>(null);
  const [error, setError] = useState<{ cause: unknown } | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const { data } = await api.get<{ markdown: string }>(`/legal/${page}`);
      setMarkdown(data.markdown);
    } catch (failure) {
      setError({ cause: failure });
    }
  }, [page]);

  useEffect(() => {
    load();
  }, [load]);

  if (error) return <LoadError message={errorMessage(error.cause, t('legal.failed'))} onRetry={load} />;

  return (
    <article aria-label={title} className={`max-w-2xl w-full mx-auto text-fg-soft ${styles}`}>
      {markdown === null ? <p>{t('common.loading')}</p> : <Markdown>{markdown}</Markdown>}
    </article>
  );
};

export default Legal;
