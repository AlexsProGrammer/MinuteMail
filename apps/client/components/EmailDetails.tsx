import React, { useCallback, useEffect, useMemo, useState } from 'react';
import api from '../api/axios';
import Button from './Button';
import CopyButton from './CopyButton';
import LoadError from './LoadError';
import Modal from './Modal';
import Spinner from './Spinner';
import { Email } from '../types';
import { errorMessage } from '../utils/errors';
import { formatBytes } from '../utils/format';
import { parseHeaders, parsePath } from '../utils/headers';
import { senderVerdict } from '../utils/sender-verdict';

/** A page with megabytes of text in it hardly moves. Copying takes all of it. */
const SHOWN = 200_000;

const Section: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <section className="space-y-1">
    <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
    {children}
  </section>
);

const EmailDetails: React.FC<{ email: Email; onClose: () => void }> = ({ email, onClose }) => {
  const [source, setSource] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showOriginal, setShowOriginal] = useState(false);

  const load = useCallback(
    async (signal?: AbortSignal) => {
      setError(null);
      try {
        const { data } = await api.get<string>(`/emails/${email.id}/source`, { responseType: 'text', signal });
        setSource(data);
      } catch (failure) {
        if (!signal?.aborted) setError(errorMessage(failure, 'Could not load the original.'));
      }
    },
    [email.id],
  );

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  const headers = useMemo(() => parseHeaders(source ?? ''), [source]);
  const path = parsePath(headers);
  const check = email.authResult;

  return (
    <Modal isOpen wide onClose={onClose} title="Details">
      <div className="space-y-4 text-sm text-slate-700">
        <Section title="Sender check">
          <p>{senderVerdict(check).text}</p>
          {check && (
            <p className="text-slate-600">
              SPF: {check.spf} · DKIM: {check.dkim} · DMARC: {check.dmarc}
            </p>
          )}
        </Section>

        <Section title="Size">
          <p>{formatBytes(email.sizeBytes ?? 0)}</p>
        </Section>

        {source === null ? (
          error ? (
            <LoadError message={error} onRetry={() => load()} />
          ) : (
            <Spinner label="Loading the original" />
          )
        ) : (
          <>
            <Section title="Path">
              {path.length === 0 ? (
                <p className="text-slate-600">The email names no servers it passed.</p>
              ) : (
                <ol className="list-decimal space-y-1 pl-5">
                  {path.map((hop, index) => (
                    <li key={index} className="break-all">
                      {hop.server}
                      {hop.time && <span className="block text-slate-600">{hop.time}</span>}
                    </li>
                  ))}
                </ol>
              )}
            </Section>

            <Section title="Headers">
              <dl className="max-h-64 overflow-auto rounded bg-slate-100 p-3 font-mono text-xs" tabIndex={0}>
                {headers.map((header, index) => (
                  <div key={index} className="break-all">
                    <dt className="inline font-semibold">{header.name}: </dt>
                    <dd className="inline">{header.value}</dd>
                  </div>
                ))}
              </dl>
            </Section>

            {showOriginal ? (
              <Section title="Original">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-600">
                    {source.length > SHOWN && 'Only the beginning is shown. Copying takes everything.'}
                  </span>
                  <CopyButton text={source} title="Copy original" />
                </div>
                <pre
                  tabIndex={0}
                  aria-label="Original email"
                  className="max-h-80 overflow-auto whitespace-pre-wrap break-all rounded bg-slate-100 p-3 text-xs"
                >
                  {source.slice(0, SHOWN)}
                </pre>
              </Section>
            ) : (
              <Button variant="outline" size="sm" onClick={() => setShowOriginal(true)}>
                Show original
              </Button>
            )}
          </>
        )}
      </div>
    </Modal>
  );
};

export default EmailDetails;
