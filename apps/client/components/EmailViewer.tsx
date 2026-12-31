import React, { useState, useMemo } from 'react';
import { 
  Download, 
  Trash2, 
  Mail, 
  MailOpen, 
  ShieldAlert, 
  Clock,
  User
} from 'lucide-react';
import Button, { buttonClasses } from './Button';
import { addressInName, parseSender } from '../utils/sender';
import EmailFrame, { EmailLink } from './EmailFrame';
import LinkDialog from './LinkDialog';
import { Email } from '../types';
import { formatBytes } from '../utils/format';
import { buildEmailDocument } from '../utils/email-document';
import { splitAtAddresses } from '../utils/plain-text';
import dayjs from 'dayjs';

interface EmailViewerProps {
  email: Email | null;
  onMarkRead: (id: string, isRead: boolean) => void;
  onDelete: (id: string) => void;
  /** The content is still on its way. */
  isLoading?: boolean;
}

const EmailViewer: React.FC<EmailViewerProps> = ({
  email,
  onMarkRead,
  onDelete,
  isLoading = false,
}) => {
  // Permissions hold for one email only: the app renders this with key={email.id}.
  const [linksEnabled, setLinksEnabled] = useState(false);
  const [allowImages, setAllowImages] = useState(false);
  const [preferText, setPreferText] = useState(false);
  const [pendingLink, setPendingLink] = useState<EmailLink | null>(null);

  const html = email?.bodyHtml;
  const formatted = useMemo(
    () => (html ? buildEmailDocument(html, { allowImages, linksEnabled }) : null),
    [html, allowImages, linksEnabled],
  );
  const textParts = useMemo(() => splitAtAddresses(email?.bodyText ?? ''), [email?.bodyText]);

  if (!email) {
    return (
      <div className="h-full flex items-center justify-center bg-slate-50">
        <div className="text-slate-400 flex flex-col items-center">
          <Mail className="h-12 w-12 mb-2 opacity-20" />
          <p>Select an email to view</p>
        </div>
      </div>
    );
  }

  const sender = parseSender(email.sender);
  const otherAddress = addressInName(sender);
  const showFrame = formatted !== null && !(preferText && email.bodyText);
  const blockedImages = showFrame && formatted.hasRemoteImages && !allowImages;
  const blockedLinks = showFrame && formatted.hasLinks && !linksEnabled;
  const showBar = blockedImages || blockedLinks;

  return (
    <div className="h-full flex flex-col bg-white">
      {/* Header */}
      <div className="border-b border-slate-200 p-4">
        <div className="flex items-start justify-between mb-3">
          <div className="flex-1 min-w-0">
            <h2 className="text-lg font-semibold text-slate-900 mb-1 truncate">
              {email.subject || '(no subject)'}
            </h2>
            <div className="flex items-center space-x-4 text-sm text-slate-600">
              <div className="flex items-center">
                <User className="h-4 w-4 mr-1.5 text-slate-400" />
                <span className="truncate">
                  {sender.name}
                  {sender.name && sender.address ? ' ' : ''}
                  {sender.address && (sender.name ? `<${sender.address}>` : sender.address)}
                </span>
              </div>
              <div className="flex items-center">
                <Clock className="h-4 w-4 mr-1.5 text-slate-400" />
                <span>{dayjs(email.receivedAt).format('MMM D, YYYY h:mm A')}</span>
              </div>
              {(email.sizeBytes ?? 0) > 0 && (
                <span className="text-slate-400">{formatBytes(email.sizeBytes!)}</span>
              )}
            </div>
          </div>

          {/* Actions */}
          <div className="flex items-center space-x-1 ml-4">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onMarkRead(email.id, !email.isRead)}
              title={email.isRead ? 'Mark as unread' : 'Mark as read'}
            >
              {email.isRead ? (
                <Mail className="h-4 w-4" />
              ) : (
                <MailOpen className="h-4 w-4" />
              )}
            </Button>
            <a
              href={`/api/emails/${email.id}/download`}
              download
              title="Download email"
              className={buttonClasses('ghost', 'sm')}
            >
              <Download className="h-4 w-4" />
            </a>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onDelete(email.id)}
              title="Delete email"
              className="text-red-600 hover:text-red-700 hover:bg-red-50"
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
        </div>

        {otherAddress && (
          <p role="alert" className="mt-2 flex items-start gap-2 rounded bg-amber-50 px-3 py-2 text-sm text-amber-800">
            <ShieldAlert className="h-4 w-4 mt-0.5 shrink-0 text-amber-600" />
            <span className="break-all">
              The sender’s name contains {otherAddress}, but the email comes from {sender.address || 'an unknown address'}.
            </span>
          </p>
        )}

        {formatted && email.bodyText && (
          <div className="flex gap-1 mt-3" role="group" aria-label="View">
            {[false, true].map((text) => (
              <Button
                key={String(text)}
                variant={preferText === text ? 'secondary' : 'ghost'}
                size="sm"
                aria-pressed={preferText === text}
                onClick={() => setPreferText(text)}
              >
                {text ? 'Plain text' : 'Formatted'}
              </Button>
            ))}
          </div>
        )}
      </div>

      {showBar && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-800">
          <ShieldAlert className="h-4 w-4 shrink-0 text-amber-600" />
          <span className="font-medium">
            {blockedImages && blockedLinks ? 'Images and links are' : blockedImages ? 'Images are' : 'Links are'} blocked
          </span>
          {blockedImages && (
            <>
              <Button variant="outline" size="sm" onClick={() => setAllowImages(true)}>
                Load images
              </Button>
              <span className="text-xs">The sender can see that you opened this email and your IP address.</span>
            </>
          )}
          {blockedLinks && (
            <Button variant="outline" size="sm" onClick={() => setLinksEnabled(true)}>
              Enable links
            </Button>
          )}
        </div>
      )}

      {/* Body */}
      {isLoading ? (
        <div role="status" aria-label="Loading email" className="flex-1 p-4 space-y-3 animate-pulse">
          {['w-3/4', 'w-full', 'w-5/6', 'w-1/2'].map((width) => (
            <div key={width} className={`h-3 rounded bg-slate-200 ${width}`} />
          ))}
        </div>
      ) : showFrame ? (
        <div className="flex-1 min-h-0">
          <EmailFrame srcDoc={formatted.srcDoc} onLink={setPendingLink} />
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto p-4">
          {email.bodyText ? (
            <pre className="whitespace-pre-wrap break-words font-sans text-slate-700 text-sm">
              {textParts.map((part, index) =>
                part.href ? (
                  <button
                    key={index}
                    type="button"
                    className="inline break-all text-left text-blue-600 underline"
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
            <p className="text-slate-400 italic">This email has no content</p>
          )}
        </div>
      )}

      <LinkDialog link={pendingLink} onClose={() => setPendingLink(null)} />
    </div>
  );
};

export default EmailViewer;
