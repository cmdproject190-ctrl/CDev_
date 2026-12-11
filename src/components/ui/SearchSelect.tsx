import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { Search, X } from 'lucide-react';
import { t } from '../../i18n';

export interface SearchOption {
  value: string;
  label: string;
  inactive?: boolean;
}

interface Props {
  id: string;
  /** ຊື່ຂອງລາຍການ ໃຊ້ກັບ aria-label ແລະ ປຸ່ມລ້າງ */
  label: string;
  value: string;
  options: SearchOption[];
  onChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  invalid?: boolean;
}

/** dropdown ທີ່ພິມຄົ້ນຫາໄດ້ (ARIA combobox) ໃຊ້ style ດຽວກັບ FunctionPicker */
export function SearchSelect({ id, label, value, options, onChange, placeholder, disabled, invalid }: Props) {
  const listId = useId();
  const wrapRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);

  const selected = options.find((o) => o.value === value) ?? null;

  const results = useMemo(() => {
    const tokens = query.toLowerCase().split(/\s+/).filter(Boolean);
    return tokens.length ? options.filter((o) => tokens.every((t) => o.label.toLowerCase().includes(t))) : options;
  }, [options, query]);

  useEffect(() => { setActive(0); }, [query]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) close();
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    listRef.current?.querySelector<HTMLElement>(`[data-index="${active}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [active, open]);

  function close() {
    setOpen(false);
    setQuery('');
  }

  function choose(o: SearchOption) {
    onChange(o.value);
    close();
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!open) setOpen(true);
      else setActive((a) => Math.min(a + 1, results.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((a) => Math.max(a - 1, 0));
    } else if (e.key === 'Enter') {
      if (open && results[active]) {
        e.preventDefault();
        choose(results[active]);
      }
    } else if (e.key === 'Escape' && open) {
      e.preventDefault();
      close();
    }
  }

  return (
    <div className="fn-picker" ref={wrapRef}>
      <div className="position-relative">
        <Search size={16} className="fn-picker-icon" aria-hidden="true" />
        <input
          id={id}
          type="text"
          role="combobox"
          autoComplete="off"
          className={`form-control fn-picker-input${invalid ? ' is-invalid' : ''}`}
          placeholder={placeholder}
          value={open ? query : selected?.label ?? ''}
          disabled={disabled}
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={open && results[active] ? `${listId}-${active}` : undefined}
          onFocus={() => setOpen(true)}
          onClick={() => setOpen(true)}
          onChange={(e) => { setQuery(e.target.value); setOpen(true); }}
          onKeyDown={onKeyDown}
        />
        {value && !disabled && (
          <button type="button" className="fn-picker-clear" aria-label={t('ລ້າງ {0}', label)}
            onClick={() => { onChange(''); close(); }}>
            <X size={16} />
          </button>
        )}
      </div>

      {open && (
        <ul id={listId} ref={listRef} role="listbox" className="fn-picker-menu fn-picker-flat" aria-label={label}>
          {results.length === 0 && <li className="fn-picker-empty">{t('ບໍ່ພົບລາຍການທີ່ກົງກັບ "')}{query}"</li>}
          {results.map((o, i) => (
            <li key={o.value} role="presentation">
              <div
                id={`${listId}-${i}`}
                data-index={i}
                role="option"
                aria-selected={o.value === value}
                aria-label={o.label}
                className={`fn-picker-option${i === active ? ' active' : ''}${o.value === value ? ' selected' : ''}`}
                onMouseEnter={() => setActive(i)}
                onMouseDown={(e) => { e.preventDefault(); choose(o); }}
              >
                {o.label}{o.inactive && <span className="text-secondary small ms-1">{t('(ປິດໃຊ້ງານ)')}</span>}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
