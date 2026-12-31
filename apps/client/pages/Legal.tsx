import React, { useCallback, useEffect, useState } from 'react';
import Markdown from 'react-markdown';
import api from '../api/axios';
import LoadError from '../components/LoadError';
import { errorMessage } from '../utils/errors';
import { useTitle } from '../hooks/useTitle';

const styles =
  '[&_h1]:text-3xl [&_h1]:font-bold [&_h2]:text-xl [&_h2]:font-semibold [&_h2]:mt-6 ' +
  'break-words [&_pre]:whitespace-pre-wrap [&_p]:my-3 [&_ul]:list-disc [&_ul]:pl-6 [&_a]:underline [&_a]:text-blue-700';

/** A legal text of the operator. Readable without a login. */
const Legal: React.FC<{ page: 'privacy' | 'imprint'; title: string }> = ({ page, title }) => {
  useTitle(title);
  const [markdown, setMarkdown] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const { data } = await api.get<{ markdown: string }>(`/legal/${page}`);
      setMarkdown(data.markdown);
    } catch (failure) {
      setError(errorMessage(failure, 'Could not load this page.'));
    }
  }, [page]);

  useEffect(() => {
    load();
  }, [load]);

  if (error) return <LoadError message={error} onRetry={load} />;

  return (
    <article aria-label={title} className={`max-w-2xl w-full mx-auto text-slate-700 ${styles}`}>
      {markdown === null ? <p>Loading…</p> : <Markdown>{markdown}</Markdown>}
    </article>
  );
};

export default Legal;
