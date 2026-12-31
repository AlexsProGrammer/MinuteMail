import React from 'react';
import { Clock, ExternalLink, PauseCircle, PlayCircle, Trash2 } from 'lucide-react';
import { Alias } from '../types';
import { isExpired, now, roughly } from '../utils/time';
import Button from './Button';
import Timer from './Timer';

interface AliasRowProps {
  alias: Alias;
  graceHours: number;
  onOpen: () => void;
  onTogglePause: () => void;
  onExtend: () => void;
  onDelete: () => void;
  onExpire: () => void;
}

const badge = 'inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium';

const timerColor = (expiresAt: string) => {
  const remaining = new Date(expiresAt).getTime() - now();
  if (remaining < 60 * 60 * 1000) return 'text-red-600'; // < 1 hour
  if (remaining < 24 * 60 * 60 * 1000) return 'text-amber-600'; // < 1 day
  return 'text-slate-600';
};

/** One address in the list of the dashboard. */
const AliasRow: React.FC<AliasRowProps> = ({
  alias,
  graceHours,
  onOpen,
  onTogglePause,
  onExtend,
  onDelete,
  onExpire,
}) => {
  const expired = isExpired(alias.expiresAt);
  const deletedIn = new Date(alias.expiresAt).getTime() + graceHours * 3_600_000 - now();

  return (
    <tr className="bg-white hover:bg-slate-50/50 transition-colors">
      <td className="px-6 py-4 font-medium text-slate-900">
        <button onClick={onOpen} className="flex items-center hover:text-blue-600 group">
          <span className="group-hover:underline">{alias.address}</span>
          {(alias.unreadCount ?? 0) > 0 && (
            <span className="ml-2 inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full text-xs font-bold bg-blue-600 text-white">
              {alias.unreadCount}
            </span>
          )}
          <ExternalLink className="h-3 w-3 ml-2 opacity-50" />
        </button>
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
            className={`font-mono text-sm ${timerColor(alias.expiresAt)}`}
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
        <Button variant="ghost" size="sm" title={expired ? 'Restore for 1 hour' : 'Extend 1 Hour'} onClick={onExtend}>
          <Clock className="h-4 w-4 text-blue-600" />
        </Button>
        <Button variant="ghost" size="sm" title="Delete" className="hover:text-red-600" onClick={onDelete}>
          <Trash2 className="h-4 w-4 text-slate-400 hover:text-red-600" />
        </Button>
      </td>
    </tr>
  );
};

export default AliasRow;
