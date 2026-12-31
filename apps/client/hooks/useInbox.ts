import { useCallback, useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import api from '../api/axios';
import { Alias, Email, EmailPage, ExtendDuration } from '../types';
import { errorMessage } from '../utils/errors';
import { senderName } from '../utils/sender';
import { applyFirstPage, EmailListState, mergeById } from '../utils/inbox';
import { EmailFilters, filterParams, isFiltering } from '../utils/search';
import { useAliasRoom } from './useAliasRoom';
import { useLiveFallback } from './useLiveFallback';
import i18n from '../i18n';

/** The server takes at most this many emails at once. */
export const MAX_BULK = 100;

const status = (error: unknown) => (error as { response?: { status?: number } }).response?.status;
const chunks = (ids: string[]) =>
  Array.from({ length: Math.ceil(ids.length / MAX_BULK) }, (_, i) => ids.slice(i * MAX_BULK, (i + 1) * MAX_BULK));

/** The email that is shown. While it loads, only what the list knows about it. */
export interface OpenEmail {
  id: string;
  /** Null while an email is loading that the list does not hold. */
  email: Email | null;
  isLoading: boolean;
}

/**
 * Everything the inbox of one alias holds. For another alias, mount the caller
 * anew, for example with a "key".
 */
export function useInbox(
  aliasId: string,
  emailId?: string,
  onGone: () => void = () => {},
  onNewEmail: (email: Email) => void = () => {},
  filters: EmailFilters = { q: '', unread: false, hasAttachments: false },
) {
  const [alias, setAlias] = useState<Alias | null>(null);
  const [isMissing, setIsMissing] = useState(false);
  const [list, setList] = useState<EmailListState>({ items: [], nextCursor: null });
  const [unreadCount, setUnreadCount] = useState(0);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [open, setOpen] = useState<OpenEmail | null>(null);
  const [freshIds, setFreshIds] = useState<Set<string>>(new Set());
  const [announcement, setAnnouncement] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Answers and events come in at any time, so they work on the latest list.
  const listRef = useRef(list);
  const updateList = useCallback((change: (current: EmailListState) => EmailListState) => {
    listRef.current = change(listRef.current);
    setList(listRef.current);
  }, []);
  const openId = useRef<string | null>(null);
  // The route of the open email is left when it goes away.
  const gone = useRef(onGone);
  useEffect(() => {
    gone.current = onGone;
  });
  const request = useRef<AbortController | null>(null);
  /** Deleted here or elsewhere: kept for undoing, and to ignore older answers. */
  const removed = useRef(new Map<string, Email | undefined>());
  const lastLoad = useRef(0);
  const filtered = isFiltering(filters);
  const filterKey = new URLSearchParams(filterParams(filters)).toString();
  /** The search of the latest render. Late callers, such as "Undo", must not bring back an older one. */
  const wanted = useRef(filterKey);
  /** The search that the list belongs to. */
  const listed = useRef(filterKey);
  useEffect(() => {
    wanted.current = filterKey;
  }, [filterKey]);

  const closeEmail = useCallback(() => {
    request.current?.abort();
    openId.current = null;
    setOpen(null);
  }, []);

  /** The one way an email leaves the inbox, whoever deleted it. */
  const removeEmails = useCallback(
    (ids: string[]) => {
      const removedIds = new Set(ids);
      for (const id of ids) {
        const entry = listRef.current.items.find((email) => email.id === id);
        removed.current.set(id, entry ?? removed.current.get(id));
      }
      updateList((current) => ({ ...current, items: current.items.filter((email) => !removedIds.has(email.id)) }));
      setSelectedIds((current) => new Set([...current].filter((id) => !removedIds.has(id))));
      if (openId.current && removedIds.has(openId.current)) {
        closeEmail();
        gone.current();
      }
    },
    [updateList, closeEmail],
  );

  const setRead = useCallback(
    (ids: string[], isRead: boolean) => {
      const change = (email: Email) => (ids.includes(email.id) ? { ...email, isRead } : email);
      updateList((current) => ({ ...current, items: current.items.map(change) }));
      setOpen((current) => current && current.email && { ...current, email: change(current.email) });
    },
    [updateList],
  );

  const loadAlias = useCallback(async () => {
    try {
      const { data } = await api.get<Alias>(`/aliases/${aliasId}`);
      setAlias(data);
    } catch (failure) {
      // 400: not even an ID. 401 leads to the login, which brings the user back.
      if (status(failure) === 404 || status(failure) === 400) setIsMissing(true);
      else if (status(failure) !== 401) {
        toast.error(errorMessage(failure, i18n.t('inbox.aliasFailed')), { id: 'alias-load' });
      }
    }
  }, [aliasId]);

  /** Loads the newest page and brings the list up to date with it. */
  const loadEmails = useCallback(async () => {
    const load = ++lastLoad.current;
    const search = wanted.current;
    // Another search: nothing of the old list belongs to it.
    if (listed.current !== search) {
      listed.current = search;
      updateList(() => ({ items: [], nextCursor: null }));
      setSelectedIds(new Set());
      setHasLoaded(false);
    }
    const known = new Set(listRef.current.items.map((email) => email.id));
    setIsLoading(true);
    try {
      const { data } = await api.get<EmailPage>(`/aliases/${aliasId}/emails`, {
        params: Object.fromEntries(new URLSearchParams(search)),
      });
      if (load !== lastLoad.current) return; // A later request is on its way.
      const page = { ...data, items: data.items.filter((email) => !removed.current.has(email.id)) };
      updateList((current) => applyFirstPage(current, page, known));
      const left = new Set(listRef.current.items.map((email) => email.id));
      const dropped = [...known].filter((id) => !left.has(id));
      if (search) {
        // They may only have stopped matching, as an email does that was read. The open one stays.
        setSelectedIds((current) => new Set([...current].filter((id) => left.has(id))));
      } else {
        if (dropped.length) removeEmails(dropped);
        // Deleted elsewhere while there was no connection, not by undoable events.
        dropped.forEach((id) => removed.current.delete(id));
      }
      setUnreadCount(data.unreadCount);
      setHasLoaded(true);
      setError(null);
    } catch (failure) {
      if (load === lastLoad.current) setError(errorMessage(failure, i18n.t('inbox.loadFailed')));
    } finally {
      if (load === lastLoad.current) setIsLoading(false);
    }
  }, [aliasId, updateList, removeEmails]);

  const reload = useCallback(() => {
    loadAlias();
    loadEmails();
  }, [loadAlias, loadEmails]);

  // Also for another search.
  useEffect(reload, [reload, filterKey]);
  useEffect(
    () => () => {
      request.current?.abort();
      openId.current = null;
    },
    [],
  );
  useLiveFallback(reload);

  const loadMore = async () => {
    const cursor = listRef.current.nextCursor;
    if (!cursor || isLoadingMore) return;
    setIsLoadingMore(true);
    try {
      const search = listed.current;
      const { data } = await api.get<EmailPage>(`/aliases/${aliasId}/emails`, {
        params: { ...Object.fromEntries(new URLSearchParams(search)), cursor },
      });
      if (search !== listed.current) return;
      const older = data.items.filter((email) => !removed.current.has(email.id));
      // Not if the list has started over in the meantime.
      updateList((current) =>
        current.nextCursor === cursor
          ? { items: mergeById(current.items, older), nextCursor: data.nextCursor }
          : current,
      );
      setUnreadCount(data.unreadCount);
    } catch (failure) {
      toast.error(errorMessage(failure, i18n.t('inbox.moreFailed')));
    } finally {
      setIsLoadingMore(false);
    }
  };

  const restoreEmails = useCallback(
    (ids: string[]) => {
      const entries = ids.map((id) => removed.current.get(id)).filter((entry): entry is Email => !!entry);
      ids.forEach((id) => removed.current.delete(id));
      updateList((current) => ({ ...current, items: mergeById(current.items, entries) }));
      // Never seen here: only the server knows what these look like.
      if (ids.some((id) => !listRef.current.items.some((email) => email.id === id))) loadEmails();
    },
    [updateList, loadEmails],
  );

  useAliasRoom(aliasId, {
    onJoined: reload,
    onEmail: (email) => {
      if (removed.current.has(email.id)) return;
      if (!listRef.current.items.some((known) => known.id === email.id)) {
        setFreshIds((current) => new Set(current).add(email.id));
        const subject = email.subject || i18n.t('common.noSubject');
        setAnnouncement(i18n.t('inbox.announce', { name: senderName(email.sender), subject }));
        onNewEmail(email);
      }
      // Only the server knows whether it matches the search.
      if (filtered) void loadEmails();
      else updateList((current) => ({ ...current, items: mergeById(current.items, [email]) }));
    },
    onEmailsChanged: ({ ids, change }) => {
      if (change === 'deleted') removeEmails(ids);
      else if (change === 'restored') restoreEmails(ids);
      else setRead(ids, change === 'read');
    },
    onAliasChanged: (changed) => {
      setAlias(changed);
      setUnreadCount(changed.unreadCount ?? 0);
    },
    onAliasRemoved: () => setIsMissing(true),
  });

  const showEmail = async (id: string) => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    openId.current = id;
    const entry = listRef.current.items.find((email) => email.id === id);
    // Opening reads it, so "Mark as unread" is offered at once.
    setOpen({ id, email: entry ? { ...entry, isRead: true } : null, isLoading: true });
    try {
      const { data } = await api.get<Email>(`/emails/${id}`, { signal: controller.signal });
      if (controller.signal.aborted) return;
      // An address of another inbox.
      if (data.aliasId && data.aliasId !== aliasId) {
        closeEmail();
        gone.current();
        return;
      }
      setOpen({ id, email: data, isLoading: false });
      setRead([id], !!data.isRead);
    } catch (failure) {
      if (controller.signal.aborted) return;
      toast.error(errorMessage(failure, i18n.t('inbox.openFailed')));
      if (status(failure) === 404) removeEmails([id]);
      else {
        closeEmail();
        gone.current();
      }
    }
  };

  // The route says which email is open.
  useEffect(() => {
    if (!emailId) closeEmail();
    else if (openId.current !== emailId) void showEmail(emailId);
  }, [emailId]); // eslint-disable-line react-hooks/exhaustive-deps

  const markRead = async (id: string, isRead: boolean) => {
    try {
      await api.patch(`/emails/${id}/read`, { isRead });
      setRead([id], isRead);
    } catch (failure) {
      toast.error(errorMessage(failure, i18n.t('inbox.changeFailed')));
    }
  };

  const undoDelete = async (ids: string[]) => {
    try {
      const restored: string[] = [];
      for (const part of chunks(ids)) {
        const { data } = await api.post<{ restoredIds: string[] }>('/emails/restore', { ids: part });
        restored.push(...data.restoredIds);
      }
      if (restored.length) restoreEmails(restored);
      else toast.error(i18n.t('inbox.restoreGone'));
    } catch (failure) {
      toast.error(errorMessage(failure, i18n.t('inbox.restoreFailed')));
    }
  };

  const deleteEmails = async (ids: string[]) => {
    const deleted: string[] = [];
    try {
      for (const part of chunks(ids)) {
        const { data } = await api.delete<{ deletedIds: string[] }>('/emails', { data: { ids: part } });
        deleted.push(...data.deletedIds);
        // Those that were skipped are gone already.
        removeEmails(part);
      }
    } catch (failure) {
      toast.error(errorMessage(failure, i18n.t('inbox.deleteFailed')));
    }
    return deleted;
  };

  const extend = async (duration: ExtendDuration) => {
    try {
      const { data } = await api.patch<Alias>(`/aliases/${aliasId}/extend`, { duration });
      setAlias((current) => ({ ...current, ...data }));
    } catch (failure) {
      toast.error(errorMessage(failure, i18n.t('extend.failed')));
    }
  };

  const togglePause = async () => {
    try {
      const { data } = await api.patch<Alias>(`/aliases/${aliasId}/pause`, { paused: !alias?.isPaused });
      setAlias((current) => ({ ...current, ...data }));
    } catch (failure) {
      toast.error(errorMessage(failure, i18n.t('inbox.pauseFailed')));
    }
  };

  const saveNote = async (note: string) => {
    try {
      const { data } = await api.patch<Alias>(`/aliases/${aliasId}`, { note });
      setAlias((current) => ({ ...current, ...data }));
    } catch (failure) {
      toast.error(errorMessage(failure, i18n.t('alias.noteFailed')));
    }
  };

  const select = (id: string, isSelected: boolean) =>
    setSelectedIds((current) => {
      const next = new Set(current);
      if (isSelected) next.add(id);
      else next.delete(id);
      return next;
    });

  /** Only what is loaded can be selected. */
  const selectAll = (all: boolean) =>
    setSelectedIds(new Set(all ? listRef.current.items.map((email) => email.id) : []));

  return {
    alias,
    isMissing,
    emails: list.items,
    hasMore: !!list.nextCursor,
    unreadCount,
    selectedIds,
    open,
    freshIds,
    announcement,
    isLoading,
    hasLoaded,
    isLoadingMore,
    error,
    reload,
    loadEmails,
    loadMore,
    markRead,
    deleteEmails,
    undoDelete,
    extend,
    togglePause,
    saveNote,
    select,
    selectAll,
  };
}
