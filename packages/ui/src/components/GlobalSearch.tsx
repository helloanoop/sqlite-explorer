import { useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../lib/api';
import { buildHash, tableRoute } from '../lib/route';
import { searchSchema, type Match } from '../lib/search';
import { useAsync } from '../lib/useAsync';
import { Icon } from './Icon';
import { ErrorNotice } from './Notice';
import './search.css';

const shortcut = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘K' : 'Ctrl K';

export function GlobalSearch() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  function show() {
    dialog.current!.showModal();
    setOpen(true);
  }
  useEffect(() => {
    function keydown(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (!dialog.current?.open) show();
        else dialog.current.querySelector('input')?.select();
      }
    }
    window.addEventListener('keydown', keydown);
    return () => window.removeEventListener('keydown', keydown);
  }, []);
  return (
    <>
      <button
        className="sidebar-item global-search"
        type="button"
        onClick={show}
        aria-haspopup="dialog"
        aria-keyshortcuts="Meta+k Control+k"
        aria-label="Global search"
      >
        <Icon name="search" /> Search <kbd>{shortcut}</kbd>
      </button>
      <dialog
        className="search-dialog"
        aria-label="Global search"
        ref={dialog}
        onClose={() => setOpen(false)}
        onClick={(e) => {
          if (e.target === e.currentTarget) e.currentTarget.close();
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') e.stopPropagation();
        }}
      >
        {open && <SearchResults close={() => dialog.current?.close()} />}
      </dialog>
    </>
  );
}

function SearchResults({ close }: { close: () => void }) {
  const schema = useAsync((signal) => api.diagram(signal), 'search');
  const [text, setText] = useState('');
  const [index, setIndex] = useState(0);
  const matches = useMemo(() => searchSchema(schema.data?.nodes ?? [], text), [schema.data, text]);
  const selected = useRef<HTMLLIElement>(null);
  useEffect(() => {
    selected.current?.scrollIntoView({ block: 'nearest' });
  }, [index, matches]);

  function choose({ table, column }: Match) {
    close();
    window.location.hash = buildHash(tableRoute(table, column === null ? {} : { tab: 'schema', column }));
  }

  return (
    <div>
      <div className="search-input">
        <Icon name="search" size={17} />
        <input
          autoFocus
          role="combobox"
          aria-label="Search tables, views and columns"
          placeholder="Search tables, views and columns…"
          value={text}
          spellCheck={false}
          aria-controls="schema-results"
          aria-expanded="true"
          aria-autocomplete="list"
          aria-activedescendant={matches[index] ? 'match-' + index : undefined}
          onChange={(e) => {
            setText(e.target.value);
            setIndex(0);
          }}
          onKeyDown={(e) => {
            if (!matches.length || e.nativeEvent.isComposing) return;
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
              e.preventDefault();
              setIndex((i) => (i + (e.key === 'ArrowDown' ? 1 : -1) + matches.length) % matches.length);
            } else if (e.key === 'Enter' && matches[index]) {
              e.preventDefault();
              choose(matches[index]);
            }
          }}
        />
        <button type="button" className="icon-button" aria-label="Close search" onClick={close}>
          <Icon name="close" />
        </button>
      </div>
      {schema.error ? (
        <ErrorNotice error={schema.error} onRetry={schema.reload} />
      ) : (
        !matches.length && (
          <p className="search-empty" role="status">
            {schema.loading
              ? 'Reading schema…'
              : text.trim()
                ? 'No matching tables, views or columns.'
                : 'No visible tables or views.'}
          </p>
        )
      )}
      <ul role="listbox" id="schema-results" aria-label="Search results">
        {matches.map((match, i) => {
          const { table, column, type } = match;
          return (
            <li
              key={JSON.stringify([table, column])}
              role="option"
              aria-selected={i === index}
              id={'match-' + i}
              ref={i === index ? selected : undefined}
              onClick={() => choose(match)}
            >
              <Icon name={column === null ? 'table' : 'chevronRight'} />
              <span>
                {column !== null && <span className="search-parent">{table}.</span>}
                {column ?? table}
              </span>
              <small>{column === null ? type : type || 'column'}</small>
            </li>
          );
        })}
      </ul>
      <footer>
        <span>
          {matches.length} {matches.length === 1 ? 'result' : 'results'}
        </span>{' '}
        ↑ ↓ Navigate　 ↵ Open　 Esc Close
      </footer>
    </div>
  );
}
