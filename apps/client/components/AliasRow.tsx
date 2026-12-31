import React from 'react';
import { ExternalLink, PauseCircle, PlayCircle, Trash2 } from 'lucide-react';
import { Alias, ExtendDuration } from '../types';
import { isExpired, now, roughly } from '../utils/time';
import Button from './Button';
import CopyButton from './CopyButton';
import ExtendMenu from './ExtendMenu';
import NoteEditor from './NoteEditor';
import Timer from './Timer';

interface AliasRowProps {
  alias: Alias;
  graceHours: number;
  onOpen: () => void;
  onTogglePause: () => void;
  onExtend: (duration: ExtendDuration) => void;
  onDelete: () => void;
  onExpire: () => void;
  onSaveNote: (note: string) => void;
}

const badge = 'inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium';

/** One address in the list of the dashboard. */
const AliasRow: React.FC<AliasRowProps> = ({
  alias,
  graceHours,
  onOpen,
  onTogglePause,
  onExtend,
  onDelete,
  onExpire,
  onSaveNote,
}) => {
  const expired = isExpired(alias.expiresAt);
  const deletedIn = new Date(alias.expiresAt).getTime() + graceHours * 3_600_000 - now();

  return (
    <tr className="bg-white hover:bg-slate-50/50 transition-colors">
      <td className="px-6 py-4 font-medium text-slate-900">
        <NoteEditor note={alias.note} onSave={onSaveNote} />
        <div className="flex items-center gap-1">
          <button onClick={onOpen} className="flex items-center hover:text-blue-600 group">
            <span className="group-hover:underline">{alias.address}</span>
            {(alias.unreadCount ?? 0) > 0 && (
              <span className="ml-2 inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full text-xs font-bold bg-blue-600 text-white">
                {alias.unreadCount}
              </span>
            )}
            <ExternalLink className="h-3 w-3 ml-2 opacity-50" />
          </button>
          <CopyButton text={alias.address} title="Copy address" />
        </div>
      </td>
      <td className="px-6 py-4">
        {expired ? (
          <span className="text-sm text-slate-600">Deleted in {roughly(deletedIn)}</span>
        ) : (
          <Timer
            expiresAt={alias.expiresAt}
            onExpire={onExpire}
            showFull={true}
            variant="plain"
            byLevel
            className="font-mono text-sm"
          />
        )}
      </td>
      <td className="px-6 py-4">
        {expired ? (
          <span className={`${badge} bg-red-100 text-red-800`}>Expired</span>
        ) : alias.isPaused ? (
          <span className={`${badge} bg-amber-100 text-amber-800`}>
            <PauseCircle className="h-3 w-3 mr-1" />
            Paused
          </span>
        ) : (
          <span className={`${badge} bg-green-100 text-green-800`}>Active</span>
        )}
      </td>
      <td className="px-6 py-4 text-right space-x-1">
        {!expired && (
          <Button
            variant="ghost"
            size="sm"
            title={alias.isPaused ? 'Resume' : 'Pause'}
            onClick={onTogglePause}
            className={alias.isPaused ? 'text-green-600' : 'text-amber-600'}
          >
            {alias.isPaused ? <PlayCircle className="h-4 w-4" /> : <PauseCircle className="h-4 w-4" />}
          </Button>
        )}
        <ExtendMenu expiresAt={alias.expiresAt} onExtend={onExtend} title={expired ? 'Restore' : 'Extend time'} />
        <Button variant="ghost" size="sm" title="Delete" className="hover:text-red-600" onClick={onDelete}>
          <Trash2 className="h-4 w-4 text-slate-400 hover:text-red-600" />
        </Button>
      </td>
    </tr>
  );
};

export default AliasRow;
