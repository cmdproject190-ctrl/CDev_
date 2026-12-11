import { lang, setLang, type Lang } from '../../i18n';

const OPTIONS: { value: Lang; label: string; title: string }[] = [
  { value: 'lo', label: 'ລາວ', title: 'ພາສາລາວ' },
  { value: 'en', label: 'EN', title: 'English' },
];

/** ປຸ່ມສະຫຼັບພາສາ (ປ່ຽນແລ້ວໂຫຼດໜ້າໃໝ່) */
export function LangSwitch({ className = '' }: { className?: string }) {
  return (
    <div className={`btn-group btn-group-sm lang-switch ${className}`} role="group" aria-label="Language / ພາສາ">
      {OPTIONS.map((o) => (
        <button key={o.value} type="button" title={o.title} aria-pressed={lang === o.value}
          className={`btn ${lang === o.value ? 'btn-primary' : 'btn-outline-secondary'}`}
          onClick={() => setLang(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}
