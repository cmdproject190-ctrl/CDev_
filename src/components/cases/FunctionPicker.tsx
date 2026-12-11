import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { Search, X } from 'lucide-react';
import { useLookups } from '../../contexts/LookupsContext';
import { t } from '../../i18n';

interface Props {
  id: string;
  moduleId: string;
  functionId: string;
  onChange: (v: { module_id: string; function_id: string }) => void;
  /** ค่าเดิมของเคสที่อาจถูกปิดใช้งานไปแล้ว ยังให้แสดงอยู่ */
  currentModuleId?: string | null;
  currentFunctionId?: string | null;
  disabled?: boolean;
  invalid?: boolean;
}

interface Option { id: string; moduleId: string; moduleName: string; name: string; label: string; haystack: string; inactive: boolean }

const MAX_RESULTS = 60;

/** ช่องเดียวสำหรับเลือก Module + Function: พิมพ์ค้นหาได้ทั้งชื่อ Module และชื่อเมนู */
export function FunctionPicker({ id, moduleId, functionId, onChange, currentModuleId, currentFunctionId, disabled, invalid }: Props) {
  const { modules, functions } = useLookups();
  const listId = useId();
  const wrapRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);

  const options = useMemo<Option[]>(() => {
    const out: Option[] = [];
    for (const m of modules) {
      for (const f of functions) {
        if (f.module_id !== m.id) continue;
        const usable = (m.is_active || m.id === currentModuleId) && (f.is_active || f.id === currentFunctionId);
        if (!usable) continue;
        const label = `${m.name} › ${f.name}`;
        out.push({
          id: f.id, moduleId: m.id, moduleName: m.name, name: f.name, label,
          haystack: label.toLowerCase(), inactive: !m.is_active || !f.is_active,
        });
      }
    }
    return out;
  }, [modules, functions, currentModuleId, currentFunctionId]);

  const selected = options.find((o) => o.id === functionId) ?? null;
  const moduleOnlyName = !selected && moduleId ? modules.find((m) => m.id === moduleId)?.name : undefined;

  const { results, totalHits } = useMemo(() => {
    const tokens = query.toLowerCase().split(/\s+/).filter(Boolean);
    const hits = tokens.length ? options.filter((o) => tokens.every((t) => o.haystack.includes(t))) : options;
    return { results: hits.slice(0, MAX_RESULTS), totalHits: hits.length };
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

  function choose(o: Option) {
    onChange({ module_id: o.moduleId, function_id: o.id });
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
    } else if (e.key === 'Escape') {
      if (open) {
        e.preventDefault();
        close();
      }
    }
  }

  const display = open ? query : selected ? selected.label : moduleOnlyName ?? '';
  const hasValue = !!(functionId || moduleId);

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
          placeholder={t('ພິມຄົ້ນຫາ ເຊັ່ນ invoice, petty cash, budget transfer')}
          value={display}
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
        {hasValue && !disabled && (
          <button type="button" className="fn-picker-clear" aria-label={t('ລ້າງ Module / Function')}
            onClick={() => { onChange({ module_id: '', function_id: '' }); close(); }}>
            <X size={16} />
          </button>
        )}
      </div>

      {open && (
        <ul id={listId} ref={listRef} role="listbox" className="fn-picker-menu" aria-label="Module / Function">
          {results.length === 0 && <li className="fn-picker-empty">{t('ບໍ່ພົບລາຍການທີ່ກົງກັບ "')}{query}"</li>}
          {results.map((o, i) => {
            const first = i === 0 || results[i - 1].moduleId !== o.moduleId;
            return (
              <li key={o.id} role="presentation">
                {first && <div className="fn-picker-group" aria-hidden="true">{o.moduleName}</div>}
                <div
                  id={`${listId}-${i}`}
                  data-index={i}
                  role="option"
                  aria-selected={o.id === functionId}
                  aria-label={o.label}
                  className={`fn-picker-option${i === active ? ' active' : ''}${o.id === functionId ? ' selected' : ''}`}
                  onMouseEnter={() => setActive(i)}
                  onMouseDown={(e) => { e.preventDefault(); choose(o); }}
                >
                  {o.name}{o.inactive && <span className="text-secondary small ms-1">{t('(ປິດໃຊ້ງານ)')}</span>}
                </div>
              </li>
            );
          })}
          {totalHits > results.length && (
            <li className="fn-picker-more">{t('ສະແດງ')} {results.length} {t('ຈາກ')} {totalHits} {t('ລາຍການ ພິມເພີ່ມເພື່ອຄົ້ນຫາໃຫ້ແຄບລົງ')}</li>
          )}
        </ul>
      )}
    </div>
  );
}
