import React, { useState } from 'react';
import { Search, X } from 'lucide-react';
import Button from './Button';
import Input from './Input';
import { useTranslation } from 'react-i18next';

/** A search field that searches when it is sent. It follows the value, for example on "back". */
const SearchForm: React.FC<{ label: string; value: string; onSearch: (q: string) => void }> = ({
  label,
  value,
  onSearch,
}) => {
  const { t } = useTranslation();
  const [draft, setDraft] = useState(value);
  const [seen, setSeen] = useState(value);
  if (value !== seen) {
    setSeen(value);
    setDraft(value);
  }

  return (
    <form
      role="search"
      aria-label={label}
      className="flex min-w-0 items-center gap-1"
      onSubmit={(event) => {
        event.preventDefault();
        onSearch(draft.trim());
      }}
    >
      <Input
        type="search"
        aria-label={label}
        placeholder={label}
        maxLength={200}
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        className="[&::-webkit-search-cancel-button]:hidden"
      />
      {(value || draft) && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="shrink-0 px-2 max-sm:min-w-11 pointer-coarse:min-w-11"
          aria-label={t('search.clear')}
          onClick={() => {
            setDraft('');
            if (value) onSearch('');
          }}
        >
          <X className="h-4 w-4" aria-hidden />
        </Button>
      )}
      <Button
        type="submit"
        variant="outline"
        size="sm"
        className="shrink-0 px-2 max-sm:min-w-11 pointer-coarse:min-w-11"
        aria-label={t('search.submit')}
      >
        <Search className="h-4 w-4" aria-hidden />
      </Button>
    </form>
  );
};

export default SearchForm;
