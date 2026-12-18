import { useId, useState, type KeyboardEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowUpRight, Search } from 'lucide-react';
import { api } from '../services/client';
import { navItems } from './navigation';
import { usePreference } from './preferences';
import { Modal } from './ui';

type Result = { title: string; href: string; category: string; detail?: string };
const actions: Result[] = [
  { title: 'Create product', href: '/products/new', category: 'Actions' },
  { title: 'Preview storefront', href: 'storefront', category: 'Actions' },
  { title: 'Change theme', href: 'theme', category: 'Actions' },
];
const pages = navItems.map(([title, href]) => ({ title, href, category: 'Pages' }));

export function CommandPalette({ close, toggleTheme }: { close: () => void; toggleTheme: () => void }) {
  const [term, setTerm] = useState('');
  const [active, setActive] = useState(0);
  const [recent, setRecent] = usePreference<Result[]>('recent-commands', []);
  const navigate = useNavigate();
  const listId = useId();
  const query = term.trim().toLowerCase().slice(0, 80);
  const matches = useQuery({ queryKey: ['admin','search',query], queryFn: () => api<Result[]>('/admin/search?q='+encodeURIComponent(query)), enabled: query.length >= 2 });
  const results = query ? [...actions, ...pages].filter(item => item.title.toLowerCase().includes(query)).concat(matches.data ?? []) : [...recent.map(item => ({ ...item, category: 'Recent' })), ...actions, ...pages];
  const index = Math.min(active, results.length - 1);

  function select(result: Result) {
    setRecent(items => [result, ...items.filter(item => item.href !== result.href)].slice(0, 5));
    close();
    if (result.href === 'theme') toggleTheme();
    else if (result.href === 'storefront') location.assign('/');
    else navigate(result.href);
  }

  function keyboard(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Enter' && results[index]) { event.preventDefault(); select(results[index]); }
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
    event.preventDefault();
    if (!results.length) return;
    const next = (index + (event.key === 'ArrowDown' ? 1 : results.length - 1)) % results.length;
    setActive(next);
    document.getElementById(listId+'-'+next)?.scrollIntoView({ block: 'nearest' });
  }

  return <Modal title="Command palette" close={close} className="command-palette">
    <div className="command-search"><Search size={18}/><input autoFocus aria-label="Search admin records" role="combobox" aria-autocomplete="list"
      aria-expanded={results.length > 0} aria-controls={listId} aria-activedescendant={index >= 0 ? listId+'-'+index : undefined}
      value={term} placeholder="Pages, products, orders or customers" onKeyDown={keyboard}
      onChange={event => { setTerm(event.target.value); setActive(0); }}/></div>
    <div role="listbox" id={listId} className="command-options" aria-label="Commands">
      {results.map((result, i) => <div key={result.category+result.href}>
        {results[i - 1]?.category !== result.category && <p className="command-section">{result.category}</p>}
        <div role="option" id={listId+'-'+i} aria-selected={index === i} onMouseEnter={() => setActive(i)} onClick={() => select(result)}>
          <span>{result.title}{'detail' in result && result.detail && <small>{result.detail}</small>}</span><ArrowUpRight size={15}/></div>
      </div>)}
    </div>
    {!results.length && <p role="status">{matches.isFetching ? 'Searching records…' : 'No matching commands.'}</p>}
    <p className="command-hint"><kbd>↑</kbd><kbd>↓</kbd> Navigate <kbd>↵</kbd> Open <kbd>Esc</kbd> Close</p>
  </Modal>;
}
