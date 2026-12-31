import React, { useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { AlertTriangle, Download, Eye, Paperclip } from 'lucide-react';
import api from '../api/axios';
import Button, { buttonClasses } from './Button';
import Modal from './Modal';
import { Attachment } from '../types';
import { formatBytes } from '../utils/format';
import { canPreview, isRisky, typeLabel } from '../utils/attachments';
import { errorMessage } from '../utils/errors';

const TOUCH = 'max-sm:min-h-11 pointer-coarse:min-h-11';

interface Download {
  href: string;
  /** The risky files it holds. */
  risky: string[];
  label: string;
  accessibleLabel: string;
}

const Attachments: React.FC<{ emailId: string; files: Attachment[] }> = ({ emailId, files }) => {
  const [confirm, setConfirm] = useState<Download | null>(null);
  const [preview, setPreview] = useState<{ name: string; url: string } | null>(null);
  const previewUrl = useRef('');
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      if (previewUrl.current) URL.revokeObjectURL(previewUrl.current);
    };
  }, []);

  const base = `/api/emails/${emailId}`;

  const showPreview = async (file: Attachment) => {
    try {
      const { data } = await api.get<Blob>(`/emails/${emailId}/attachments/${file.id}`, { responseType: 'blob' });
      if (!mounted.current) return;
      // The type is one of the allowed images, whatever the answer says.
      previewUrl.current = URL.createObjectURL(new Blob([data], { type: file.contentType }));
      setPreview({ name: file.filename, url: previewUrl.current });
    } catch (error) {
      toast.error(errorMessage(error, 'Could not load the preview.'));
    }
  };

  const closePreview = () => {
    URL.revokeObjectURL(previewUrl.current);
    previewUrl.current = '';
    setPreview(null);
  };

  const downloadLink = ({ href, risky, label, accessibleLabel }: Download) =>
    risky.length ? (
      <Button
        variant="outline"
        size="sm"
        className={TOUCH}
        aria-label={accessibleLabel}
        onClick={() => setConfirm({ href, risky, label, accessibleLabel })}
      >
        <Download className="h-4 w-4 mr-1" aria-hidden />
        {label}
      </Button>
    ) : (
      <a href={href} download aria-label={accessibleLabel} className={buttonClasses('outline', 'sm', TOUCH)}>
        <Download className="h-4 w-4 mr-1" aria-hidden />
        {label}
      </a>
    );

  return (
    <section aria-label="Attachments" className="shrink-0 border-b border-slate-200 px-3 py-2 sm:px-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-1.5 text-sm font-semibold text-slate-700">
          <Paperclip className="h-4 w-4" aria-hidden />
          {files.length === 1 ? '1 attachment' : `${files.length} attachments`}
        </h3>
        {files.length > 1 &&
          downloadLink({
            href: `${base}/attachments.zip`,
            risky: files.filter((file) => isRisky(file.filename)).map((file) => file.filename),
            label: 'Download all',
            accessibleLabel: 'Download all attachments',
          })}
      </div>
      <ul className="mt-1 max-h-48 divide-y divide-slate-100 overflow-y-auto">
        {files.map((file) => (
          <li key={file.id} className="flex flex-wrap items-center gap-2 py-1.5">
            <span className="min-w-0 flex-1 basis-40">
              <span className="block break-all text-sm text-slate-900">{file.filename}</span>
              <span className="text-xs text-slate-600">
                {typeLabel(file.filename, file.contentType)} · {formatBytes(file.sizeBytes)}
              </span>
            </span>
            {canPreview(file.contentType) && (
              <Button
                variant="ghost"
                size="sm"
                className={TOUCH}
                aria-label={`Preview ${file.filename}`}
                onClick={() => showPreview(file)}
              >
                <Eye className="h-4 w-4 mr-1" aria-hidden />
                Preview
              </Button>
            )}
            {downloadLink({
              href: `${base}/attachments/${file.id}`,
              risky: isRisky(file.filename) ? [file.filename] : [],
              label: 'Download',
              accessibleLabel: `Download ${file.filename}`,
            })}
          </li>
        ))}
      </ul>
      <p className="mt-1 text-xs text-slate-600">Files are not scanned for viruses.</p>

      <Modal
        isOpen={!!confirm}
        onClose={() => setConfirm(null)}
        title="This file can be dangerous"
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirm(null)}>
              Cancel
            </Button>
            <a
              href={confirm?.href}
              download
              onClick={() => setTimeout(() => setConfirm(null))}
              className={buttonClasses('danger', 'md')}
            >
              Download anyway
            </a>
          </>
        }
      >
        <div className="flex gap-2 text-sm text-slate-700">
          <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600" aria-hidden />
          <p className="min-w-0 break-all">
            <strong>{confirm?.risky.join(', ')}</strong> can run programs on your device. Only download it if you know
            the sender and expected this file. It has not been scanned for viruses.
          </p>
        </div>
      </Modal>

      <Modal isOpen={!!preview} onClose={closePreview} title={preview?.name ?? ''}>
        {preview && <img src={preview.url} alt={preview.name} className="mx-auto max-h-[60dvh] max-w-full" />}
      </Modal>
    </section>
  );
};

export default Attachments;
