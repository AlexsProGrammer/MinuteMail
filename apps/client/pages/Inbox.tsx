import React, { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import api from '../api/axios';
import Button from '../components/Button';
import { Card } from '../components/Card';
import InboxToolbar from '../components/InboxToolbar';
import EmailList from '../components/EmailList';
import EmailViewer from '../components/EmailViewer';
import Modal from '../components/Modal';
import { useSocket } from '../context/SocketContext';
import { MAX_BULK, useInbox } from '../hooks/useInbox';
import { errorMessage } from '../utils/errors';

/** From this many emails on, deleting asks first. */
const CONFIRM_FROM = 10;
const UNDO_TOAST_MS = 8000;

function saveFile(content: Blob, name: string) {
  const url = URL.createObjectURL(content);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  // Not at once: the browser may not have started reading.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

const InboxView: React.FC<{ aliasId: string }> = ({ aliasId }) => {
  const inbox = useInbox(aliasId);
  const { connected } = useSocket();
  const [confirmIds, setConfirmIds] = useState<string[] | null>(null);
  const [isDownloading, setIsDownloading] = useState(false);
  const { alias, open } = inbox;

  if (inbox.isMissing) {
    return (
      <div className="flex flex-col items-center space-y-4 py-16 text-center">
        <h1 className="text-2xl font-bold text-slate-900">This address does not exist</h1>
        <p className="text-slate-600">It may have been removed, or it belongs to another account.</p>
        <Link to="/dashboard" className="font-medium text-blue-600 underline">
          Go to the dashboard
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
          {deleted.length === 1 ? 'Email deleted' : `${deleted.length} emails deleted`}
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              toast.dismiss(shown.id);
              inbox.undoDelete(deleted);
            }}
          >
            Undo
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

  const downloadSelected = async () => {
    const ids = [...inbox.selectedIds];
    if (ids.length > MAX_BULK) {
      toast.error(`Select at most ${MAX_BULK} emails to download.`);
      return;
    }
    setIsDownloading(true);
    try {
      const { data } = await api.post<Blob>('/emails/download', { ids }, { responseType: 'blob' });
      saveFile(data, 'emails.zip');
    } catch (error) {
      toast.error(errorMessage(error, 'Could not download the emails.'));
    } finally {
      setIsDownloading(false);
    }
  };

  if (!alias && inbox.isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600" />
      </div>
    );
  }

  return (
    <div className="space-y-4 flex-1 h-full flex flex-col">
      {/* Toolbar */}
      {alias && (
        <InboxToolbar
          aliasAddress={alias.address}
          expiresAt={alias.expiresAt}
          createdAt={alias.createdAt}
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
          isLoading={inbox.isLoading}
          isDownloading={isDownloading}
        />
      )}

      {/* Main content */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 flex-1 h-full min-h-[500px]">
        {/* Email list */}
        <Card className="lg:col-span-1 flex flex-col overflow-hidden">
          <EmailList
            emails={inbox.emails}
            selectedIds={inbox.selectedIds}
            freshIds={inbox.freshIds}
            onSelect={inbox.select}
            onSelectAll={inbox.selectAll}
            onEmailClick={inbox.openEmail}
            onDelete={(id) => requestDelete([id])}
            activeEmailId={open?.email.id}
            isLoading={inbox.isLoading && !inbox.hasLoaded}
            error={inbox.error}
            onRetry={inbox.loadEmails}
            hasMore={inbox.hasMore}
            isLoadingMore={inbox.isLoadingMore}
            onLoadMore={inbox.loadMore}
          />
        </Card>

        {/* Email viewer */}
        <Card className="lg:col-span-2 overflow-hidden min-h-[600px] lg:min-h-0">
          <EmailViewer
            // Permissions for links and images end with the email.
            key={open?.email.id}
            email={open?.email ?? null}
            isLoading={open?.isLoading}
            onMarkRead={inbox.markRead}
            onDelete={(id) => requestDelete([id])}
          />
        </Card>
      </div>

      <Modal
        isOpen={!!confirmIds}
        onClose={() => setConfirmIds(null)}
        title="Delete Emails"
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirmIds(null)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                remove(confirmIds!);
                setConfirmIds(null);
              }}
            >
              Delete {confirmIds?.length} emails
            </Button>
          </>
        }
      >
        <p className="text-slate-600">Do you want to delete {confirmIds?.length} emails?</p>
      </Modal>
    </div>
  );
};

const Inbox: React.FC = () => {
  const { aliasId } = useParams<{ aliasId: string }>();
  // A new state for every alias.
  return <InboxView key={aliasId} aliasId={aliasId!} />;
};

export default Inbox;
