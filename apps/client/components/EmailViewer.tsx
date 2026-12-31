import React, { useState, useMemo } from 'react';
import { 
  Download, 
  Trash2, 
  Mail, 
  MailOpen, 
  ShieldAlert, 
  Clock,
  User,
  ArrowLeft,
  Info,
} from 'lucide-react';
import Button, { buttonClasses } from './Button';
import { addressInName, parseSender } from '../utils/sender';
import EmailFrame, { EmailLink } from './EmailFrame';
import LinkDialog from './LinkDialog';
import Attachments from './Attachments';
import SenderVerdict from './SenderVerdict';
import EmailDetails from './EmailDetails';
import CopyCodeButton from './CopyCodeButton';
import EmptyState from './EmptyState';
import Spinner from './Spinner';
import { Email } from '../types';
import { formatBytes } from '../utils/format';
import { buildEmailDocument } from '../utils/email-document';
import { splitAtAddresses } from '../utils/plain-text';
import dayjs from 'dayjs';
import { useTranslation } from 'react-i18next';

interface EmailViewerProps {
  email: Email | null;
  onMarkRead: (id: string, isRead: boolean) => void;
  onDelete: (id: string) => void;
  /** To the list, where only one of both is shown. */
  onBack?: () => void;
  /** The content is still on its way. */
  isLoading?: boolean;
}

const EmailViewer: React.FC<EmailViewerProps> = ({
  email,
  onMarkRead,
  onDelete,
  onBack,
  isLoading = false,
}) => {
  const { t } = useTranslation();
  // Permissions hold for one email only: the app renders this with key={email.id}.
  const [linksEnabled, setLinksEnabled] = useState(false);
  const [allowImages, setAllowImages] = useState(false);
  const [preferText, setPreferText] = useState(false);
  const [pendingLink, setPendingLink] = useState<EmailLink | null>(null);
  const [showDetails, setShowDetails] = useState(false);

  const html = email?.bodyHtml;
  const formatted = useMemo(
    () => (html ? buildEmailDocument(html, { allowImages, linksEnabled }) : null),
    [html, allowImages, linksEnabled],
  );
  const textParts = useMemo(() => splitAtAddresses(email?.bodyText ?? ''), [email?.bodyText]);

  const back = onBack && (
    <Button variant="ghost" size="sm" onClick={onBack} data-back className="lg:hidden -ml-2 self-start">
      <ArrowLeft className="h-4 w-4 mr-1" aria-hidden />
      {t('common.back')}
    </Button>
  );

  if (!email) {
    if (isLoading) {
      return (
        <div className="h-full flex flex-col p-4 gap-3">
          {back}
          <Spinner label={t('viewer.loading')} />
        </div>
      );
    }
    return <EmptyState icon={Mail} title={t('viewer.select')} className="h-full justify-center bg-page" />;
  }

  const sender = parseSender(email.sender);
  const otherAddress = addressInName(sender);
  const showFrame = formatted !== null && !(preferText && email.bodyText);
  const blockedImages = showFrame && formatted.hasRemoteImages && !allowImages;
  const blockedLinks = showFrame && formatted.hasLinks && !linksEnabled;
  const showBar = blockedImages || blockedLinks;

  return (
    <div className="h-full flex flex-col bg-surface overflow-y-auto">
      {/* Header */}
      <div className="border-b border-line p-3 sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-x-4">
          {back}
        {formatted && email.bodyText && (
          <div className="order-2 flex gap-1" role="group" aria-label={t('viewer.view')}>
            {[false, true].map((text) => (
              <Button
                key={String(text)}
                variant={preferText === text ? 'secondary' : 'ghost'}
                size="sm"
                aria-pressed={preferText === text}
                onClick={() => setPreferText(text)}
              >
                {text ? t('viewer.plain') : t('viewer.formatted')}
              </Button>
            ))}
          </div>
        )}
          {/* Actions */}
          <div className="order-3 ml-auto flex items-center sm:space-x-1">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onMarkRead(email.id, !email.isRead)}
              title={email.isRead ? t('viewer.markUnread') : t('viewer.markRead')}
              aria-label={email.isRead ? t('viewer.markUnread') : t('viewer.markRead')}
            >
              {email.isRead ? <Mail className="h-4 w-4" aria-hidden /> : <MailOpen className="h-4 w-4" aria-hidden />}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setShowDetails(true)}
              title={t('viewer.details')}
              aria-label={t('viewer.details')}
              // What it shows comes with the opened email.
              disabled={isLoading}
            >
              <Info className="h-4 w-4" aria-hidden />
            </Button>
            <a
              href={`/api/emails/${email.id}/download`}
              download
              title={t('viewer.download')}
              aria-label={t('viewer.download')}
              className={buttonClasses('ghost', 'sm', 'max-sm:min-h-11 max-sm:min-w-11 pointer-coarse:min-h-11 pointer-coarse:min-w-11')}
            >
              <Download className="h-4 w-4" aria-hidden />
            </a>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onDelete(email.id)}
              title={t('viewer.delete')}
              aria-label={t('viewer.delete')}
              className="text-danger-fg hover:text-danger-fg hover:bg-red-50"
            >
              <Trash2 className="h-4 w-4" aria-hidden />
            </Button>
          </div>
          <h2 className="order-1 min-w-0 flex-1 max-lg:basis-full max-lg:order-4 text-lg font-semibold text-fg break-words max-sm:line-clamp-1">
            {email.subject || t('common.noSubject')}
          </h2>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 text-sm text-fg-muted">
          <div className="flex items-center min-w-0">
            <User className="h-4 w-4 mr-1.5 shrink-0 text-fg-muted" aria-hidden />
            <span className="truncate">
              {sender.name}
              {sender.name && sender.address ? ' ' : ''}
              {sender.address && (sender.name ? `<${sender.address}>` : sender.address)}
            </span>
          </div>
          <div className="flex items-center">
            <Clock className="h-4 w-4 mr-1.5 text-fg-muted" aria-hidden />
            <span>{dayjs(email.receivedAt).format(t('viewer.date'))}</span>
          </div>
          {(email.sizeBytes ?? 0) > 0 && <span className="max-sm:hidden">{formatBytes(email.sizeBytes!)}</span>}
          {/* Only the opened email knows the result. */}
          {email.authResult !== undefined && <SenderVerdict result={email.authResult} />}
        </div>

        {email.code && (
          <CopyCodeButton code={email.code} onCopied={() => onMarkRead(email.id, true)} className="mt-2" />
        )}

        {otherAddress && (
          <p role="alert" className="mt-2 flex items-start gap-2 rounded bg-amber-50 px-3 py-2 text-sm text-warn-fg">
            <ShieldAlert className="h-4 w-4 mt-0.5 shrink-0 text-amber-600" />
            <span className="break-all">
              {t('viewer.spoof', { other: otherAddress, address: sender.address || t('viewer.unknownAddress') })}
            </span>
          </p>
        )}

      </div>

      {showBar && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-amber-200 bg-amber-50 px-3 sm:px-4 py-1 sm:py-2 text-xs sm:text-sm text-warn-fg">
          <ShieldAlert className="h-4 w-4 shrink-0 text-amber-600" />
          <span className="font-medium">
            {t(
              blockedImages && blockedLinks ? 'viewer.blockedBoth' : blockedImages ? 'viewer.blockedImages' : 'viewer.blockedLinks',
            )}
          </span>
          {blockedImages && (
            <>
              <Button variant="outline" size="sm" onClick={() => setAllowImages(true)}>
                {t('viewer.loadImages')}
              </Button>
              <span className="text-xs">{t('viewer.imagesWarning')}</span>
            </>
          )}
          {blockedLinks && (
            <Button variant="outline" size="sm" onClick={() => setLinksEnabled(true)}>
              {t('viewer.enableLinks')}
            </Button>
          )}
        </div>
      )}

      {!!email.attachments?.length && <Attachments emailId={email.id} files={email.attachments} />}

      {/* Body */}
      {isLoading ? (
        <div role="status" aria-label={t('viewer.loading')} className="flex-1 p-4 space-y-3 animate-pulse">
          {['w-3/4', 'w-full', 'w-5/6', 'w-1/2'].map((width) => (
            <div key={width} className={`h-3 rounded bg-strong ${width}`} />
          ))}
        </div>
      ) : showFrame ? (
        <div className="grow shrink-0 basis-40 min-h-40">
          <EmailFrame srcDoc={formatted.srcDoc} onLink={setPendingLink} />
        </div>
      ) : (
        <div className="light bg-surface flex-1 overflow-y-auto p-4">
          {email.bodyText ? (
            <pre className="whitespace-pre-wrap break-words font-sans text-fg-soft text-sm">
              {textParts.map((part, index) =>
                part.href ? (
                  <button
                    key={index}
                    type="button"
                    className="inline break-all text-left text-link underline"
                    onClick={() => setPendingLink({ href: part.href!, text: part.text })}
                  >
                    {part.text}
                  </button>
                ) : (
                  part.text
                ),
              )}
            </pre>
          ) : (
            // With files, the list above says what there is.
            !email.attachments?.length && <p className="text-fg-muted italic">{t('viewer.noContent')}</p>
          )}
        </div>
      )}

      {showDetails && <EmailDetails email={email} onClose={() => setShowDetails(false)} />}

      <LinkDialog link={pendingLink} onClose={() => setPendingLink(null)} />
    </div>
  );
};

export default EmailViewer;
