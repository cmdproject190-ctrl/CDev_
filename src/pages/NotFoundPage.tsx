import { Link } from 'react-router-dom';
import { EmptyState } from '../components/ui/States';

export function NotFoundPage() {
  return <EmptyState title="ไม่พบหน้าที่ต้องการ" action={<Link to="/" className="btn btn-sm btn-primary mt-2">กลับหน้าแรก</Link>} />;
}
