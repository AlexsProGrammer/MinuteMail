import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import api from '../api/axios';
import Button from '../components/Button';
import { Card } from '../components/Card';
import InboxToolbar from '../components/InboxToolbar';
import EmailList from '../components/EmailList';
import InboxSearch from '../components/InboxSearch';
import { EmailFilters, filterParams, isFiltering, readFilters } from '../utils/search';
import EmailViewer from '../components/EmailViewer';
import Modal from '../components/Modal';
import Spinner from '../components/Spinner';
import ExpiryBanner from '../components/ExpiryBanner';
import { Alias, Email } from '../types';
import CopyCodeButton from '../components/CopyCodeButton';
import { senderName } from '../utils/sender';
import { isExpired } from '../utils/time';
import { useSocket } from '../context/SocketContext';
import { MAX_BULK, useInbox } from '../hooks/useInbox';
import { errorMessage } from '../utils/errors';
import { saveFile } from '../utils/saveFile';
import { useShortcuts } from '../hooks/useShortcuts';
import ShortcutsDialog from '../components/ShortcutsDialog';
import { useTitle } from '../hooks/useTitle';
import { cn } from '../utils/cn';
import { useTranslation } from 'react-i18next';

/** From this many emails on, deleting asks first. */
const CONFIRM_FROM = 10;
const UNDO_TOAST_MS = 8000;
const CODE_TOAST_MS = 20_000;

const InboxView: React.FC<{ aliasId: string; emailId?: string }> = ({ aliasId, emailId }) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const listUrl = `/inbox/${aliasId}`;
  const [searchParams, setSearchParams] = useSearchParams();
  const filters = readFilters(searchParams);
  // A new entry of the history, so that "back" returns to what was shown before.
  const changeFilters = (next: EmailFilters) => setSearchParams(filterParams(next));
  const fromList = !!(location.state as { fromList?: boolean } | null)?.fromList;
  /** Back in the history if the list is there, so that "back" never returns to the email. */
  const showList = () => {
    if (!emailId) return;
    if (fromList) navigate(-1);
    else navigate({ pathname: listUrl, search: location.search }, { replace: true });
  };
  // A new email with a code can be copied from the notification.
  const announceCode = (email: Email) => {
    if (!email.code) return;
    toast(
      (shown) => (
        <span className="flex items-center gap-3">
          <span className="min-w-0 break-words">{t('inbox.newCode', { name: senderName(email.sender) })}</span>
          <CopyCodeButton
            code={email.code!}
            onCopied={() => {
              toast.dismiss(shown.id);
              // Not through "inbox": the inbox may have been left since.
              api.patch(`/emails/${email.id}/read`, { isRead: true }).catch(() => {});
            }}
          />
        </span>
      ),
      { id: `code-${email.id}`, duration: CODE_TOAST_MS },
    );
  };
  const inbox = useInbox(aliasId, emailId, showList, announceCode, filters);
  const { connected } = useSocket();
  const [confirmIds, setConfirmIds] = useState<string[] | null>(null);
  const [isDownloading, setIsDownloading] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  // The timer reports the end; this renders it.
  const [, setExpiredAt] = useState<string | null>(null);
  const { alias, open } = inbox;
  const showEmail = (id: string) =>
    // From one email to the next, the history does not grow.
    navigate(
      { pathname: `${listUrl}/${id}`, search: location.search },
      { replace: !!emailId, state: { fromList: emailId ? fromList : true } },
    );

  // Where only one of both is shown, the focus moves along with the view.
  const shown = useRef(emailId);
  /** The email that was left, while the focus still has to move. */
  const moving = useRef<{ from?: string } | null>(null);
  useEffect(() => {
    if (shown.current !== emailId) moving.current = { from: shown.current };
    shown.current = emailId;
    // The header of the email, with its back button, is there once the list knows it or it has loaded.
    if (!moving.current || (emailId && !open?.email)) return;
    const { from } = moving.current;
    moving.current = null;
    if (!window.matchMedia?.('(max-width: 1023px)').matches) return;
    const find = (selector: string) => document.querySelector<HTMLElement>(selector);
    const target = emailId
      ? find('[data-back]')
      : (find(`[data-email-id="${from}"] [data-open]`) ?? find('[data-email-id] [data-open]'));
    target?.focus({ preventScroll: true });
  }, [emailId, open?.email]);
  useTitle(inbox.isMissing ? t('inbox.notFound') : alias?.address.split('@')[0]);

  const [isHelpOpen, setIsHelpOpen] = useState(false);
  // "requestDelete" is declared below; the keys act only after the render.
  const shortcuts = useShortcuts({
    openId: emailId,
    onOpen: (id) => showEmail(id),
    onUnread: (id) => inbox.markRead(id, false),
    onDelete: (id) => requestDelete([id]),
    onHelp: () => setIsHelpOpen(true),
  });

  if (inbox.isMissing) {
    return (
      <div className="flex flex-col items-center space-y-4 py-16 text-center">
        <h1 className="text-2xl font-bold text-fg">{t('inbox.missing')}</h1>
        <p className="text-fg-muted">{t('inbox.missingText')}</p>
        <Link to="/dashboard" className="font-medium text-link underline">
          {t('inbox.toDashboard')}
        </Link>
      </div>
    );
  }

  const remove = async (ids: string[]) => {
    const deleted = await inbox.deleteEmails(ids);
    if (deleted.length === 0) return;
    toast(
      (shown) => (
        <span className="flex items-center gap-3">
          {t('inbox.deleted', { count: deleted.length })}
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              toast.dismiss(shown.id);
              inbox.undoDelete(deleted);
            }}
          >
            {t('inbox.undo')}
          </Button>
        </span>
      ),
      { duration: UNDO_TOAST_MS },
    );
  };

  const requestDelete = (ids: string[]) => {
    if (ids.length >= CONFIRM_FROM) setConfirmIds(ids);
    else if (ids.length) remove(ids);
  };

  const createNew = async () => {
    setIsCreating(true);
    try {
      const { data } = await api.post<Alias>('/aliases', {});
      navigate(`/inbox/${data.id}`);
    } catch (error) {
      toast.error(errorMessage(error, t('alias.createFailed')));
      setIsCreating(false);
    }
  };

  const downloadSelected = async () => {
    const ids = [...inbox.selectedIds];
    if (ids.length > MAX_BULK) {
      toast.error(t('inbox.downloadMax', { max: MAX_BULK }));
      return;
    }
    setIsDownloading(true);
    try {
      const { data } = await api.post<Blob>('/emails/download', { ids }, { responseType: 'blob' });
      saveFile(data, 'emails.zip');
    } catch (error) {
      toast.error(errorMessage(error, t('inbox.downloadFailed')));
    } finally {
      setIsDownloading(false);
    }
  };

  if (!alias && inbox.isLoading) {
    return (
      <Spinner label={t('inbox.loading')} className="items-center h-64" />
    );
  }

  return (
    <div className="space-y-4 flex-1 min-h-0 flex flex-col">
      {alias && isExpired(alias.expiresAt) && (
        <ExpiryBanner
          expiresAt={alias.expiresAt}
          onRestore={() => inbox.extend('1hour')}
          onCreate={createNew}
          isCreating={isCreating}
          onGone={inbox.reload}
        />
      )}

      {/* Toolbar */}
      {alias && (
        <InboxToolbar
          aliasAddress={alias.address}
          note={alias.note}
          onSaveNote={inbox.saveNote}
          expiresAt={alias.expiresAt}
          lifetimeStartedAt={alias.lifetimeStartedAt ?? alias.createdAt}
          isPaused={alias.isPaused}
          isFull={alias.isFull}
          isLive={connected}
          unreadCount={inbox.unreadCount}
          selectedCount={inbox.selectedIds.size}
          onRefresh={inbox.reload}
          onDelete={() => requestDelete([...inbox.selectedIds])}
          onDownload={downloadSelected}
          onExtend={inbox.extend}
          onTogglePause={inbox.togglePause}
          onExpire={() => setExpiredAt(alias.expiresAt)}
          isLoading={inbox.isLoading}
          onShortcuts={() => setIsHelpOpen(true)}
          isDownloading={isDownloading}
        />
      )}

      {/* Below 1024 px both lie on top of each other: hidden, not removed, the list keeps its scroll position. */}
      <div className="grid grid-cols-1 grid-rows-[minmax(0,1fr)] lg:grid-cols-3 gap-4 flex-1 min-h-80">
        {/* Email list */}
        <Card
          className={cn(
            'max-lg:[grid-area:1/1] lg:col-span-1 min-h-0 min-w-0 flex flex-col overflow-hidden',
            emailId && 'max-lg:invisible',
          )}
        >
          <InboxSearch filters={filters} onChange={changeFilters} />
          <div className="flex-1 min-h-0">
          <EmailList
            isFiltered={isFiltering(filters)}
            emails={inbox.emails}
            selectedIds={inbox.selectedIds}
            freshIds={inbox.freshIds}
            onSelect={inbox.select}
            onSelectAll={inbox.selectAll}
            onEmailClick={(email) => showEmail(email.id)}
            onDelete={(id) => requestDelete([id])}
            onCodeCopied={(id) => inbox.markRead(id, true)}
            activeEmailId={emailId}
            isLoading={inbox.isLoading && !inbox.hasLoaded}
            error={inbox.error}
            onRetry={inbox.loadEmails}
            hasMore={inbox.hasMore}
            isLoadingMore={inbox.isLoadingMore}
            onLoadMore={inbox.loadMore}
          />
          </div>
        </Card>

        {/* Email viewer */}
        <Card
          className={cn(
            'max-lg:[grid-area:1/1] lg:col-span-2 min-h-0 min-w-0 overflow-hidden',
            !emailId && 'max-lg:invisible',
          )}
        >
          <EmailViewer
            // Permissions for links and images end with the email.
            key={emailId}
            email={open && open.id === emailId ? open.email : null}
            isLoading={open && open.id === emailId ? open.isLoading : !!emailId}
            onMarkRead={inbox.markRead}
            onDelete={(id) => requestDelete([id])}
            onBack={showList}
          />
        </Card>
      </div>

      <p role="status" aria-live="polite" className="sr-only">{inbox.announcement}</p>

      <ShortcutsDialog
        isOpen={isHelpOpen}
        onClose={() => setIsHelpOpen(false)}
        enabled={shortcuts.enabled}
        onChange={shortcuts.setEnabled}
      />

      <Modal
        isOpen={!!confirmIds}
        onClose={() => setConfirmIds(null)}
        title={t('inbox.deleteTitle')}
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirmIds(null)}>
              {t('common.cancel')}
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                remove(confirmIds!);
                setConfirmIds(null);
              }}
            >
              {t('inbox.deleteButton', { count: confirmIds?.length })}
            </Button>
          </>
        }
      >
        <p className="text-fg-muted">{t('inbox.deleteQuestion', { count: confirmIds?.length })}</p>
      </Modal>
    </div>
  );
};

const Inbox: React.FC = () => {
  const { aliasId, emailId } = useParams<{ aliasId: string; emailId?: string }>();
  // A new state for every alias.
  return <InboxView key={aliasId} aliasId={aliasId!} emailId={emailId} />;
};

export default Inbox;
