import React, { useState } from 'react';
import SearchForm from './SearchForm';
import { EmailFilters } from '../utils/search';

const FILTERS = [
  { key: 'unread', label: 'Unread' },
  { key: 'hasAttachments', label: 'With attachments' },
] as const;

type Key = (typeof FILTERS)[number]['key'];

/**
 * A checkbox that follows the address of the page, but shows a click at once: the
 * router changes the address a moment later, and the box would jump back until then.
 */
const Filter: React.FC<{ label: string; checked: boolean; onChange: (checked: boolean) => void }> = ({
  label,
  checked,
  onChange,
}) => {
  const [shown, setShown] = useState(checked);
  const [seen, setSeen] = useState(checked);
  if (checked !== seen) {
    setSeen(checked);
    setShown(checked);
  }
  return (
    <label className="flex cursor-pointer items-center gap-1.5 max-sm:min-h-11 pointer-coarse:min-h-11">
      <input
        type="checkbox"
        checked={shown}
        onChange={(event) => {
          setShown(event.target.checked);
          onChange(event.target.checked);
        }}
        className="h-4 w-4 cursor-pointer accent-blue-600"
      />
      {label}
    </label>
  );
};

/** Search and filters above the list of an inbox. */
const InboxSearch: React.FC<{ filters: EmailFilters; onChange: (filters: EmailFilters) => void }> = ({
  filters,
  onChange,
}) => (
  <div className="shrink-0 space-y-1 border-b border-slate-100 p-2">
    <SearchForm label="Search this inbox" value={filters.q} onSearch={(q) => onChange({ ...filters, q })} />
    <div className="flex flex-wrap items-center gap-x-4 px-1 text-sm text-slate-600">
      {FILTERS.map(({ key, label }: { key: Key; label: string }) => (
        <Filter
          key={key}
          label={label}
          checked={filters[key]}
          onChange={(checked) => onChange({ ...filters, [key]: checked })}
        />
      ))}
    </div>
  </div>
);

export default InboxSearch;
