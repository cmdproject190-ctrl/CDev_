import { Link } from 'react-router-dom';
import { EmptyState } from '../components/ui/States';
import { t } from '../i18n';

export function NotFoundPage() {
  return <EmptyState title={t('ບໍ່ພົບໜ້າທີ່ຕ້ອງການ')} action={<Link to="/" className="btn btn-sm btn-primary mt-2">{t('ກັບໜ້າຫຼັກ')}</Link>} />;
}
