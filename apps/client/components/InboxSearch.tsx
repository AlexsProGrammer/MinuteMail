import React, { useState } from 'react';
import SearchForm from './SearchForm';
import { EmailFilters } from '../utils/search';
import { useTranslation } from 'react-i18next';

const FILTERS = [
  { key: 'unread', label: 'common.unread' },
  { key: 'hasAttachments', label: 'search.withAttachments' },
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
}) => {
  const { t } = useTranslation();
  return (
  <div className="shrink-0 space-y-1 border-b border-line-soft p-2">
    <SearchForm label={t('search.inbox')} value={filters.q} onSearch={(q) => onChange({ ...filters, q })} />
    <div className="flex flex-wrap items-center gap-x-4 px-1 text-sm text-fg-muted">
      {FILTERS.map(({ key, label }: { key: Key; label: (typeof FILTERS)[number]['label'] }) => (
        <Filter
          key={key}
          label={t(label)}
          checked={filters[key]}
          onChange={(checked) => onChange({ ...filters, [key]: checked })}
        />
      ))}
    </div>
  </div>
  );
};

export default InboxSearch;
