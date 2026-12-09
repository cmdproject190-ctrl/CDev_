import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  LayoutDashboard, FolderKanban, FilePlus2, History, BarChart3, Tags, Users, Settings,
  Menu, X, LogOut, KeyRound, WifiOff, ChevronDown,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useLookups } from '../contexts/LookupsContext';
import { useOnline } from '../hooks/useOnline';
import { RoleBadge } from '../components/ui/Badges';
import { ChangePasswordModal } from '../components/ChangePasswordModal';

const NAV = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/cases', label: 'จัดการเคส', icon: FolderKanban, end: true },
  { to: '/cases/new', label: 'เพิ่มเคส', icon: FilePlus2 },
  { to: '/history', label: 'ประวัติการดำเนินงาน', icon: History },
  { to: '/reports', label: 'รายงาน', icon: BarChart3 },
  { to: '/categories', label: 'ประเภทเคส', icon: Tags },
];
const ADMIN_NAV = [
  { to: '/users', label: 'จัดการผู้ใช้งาน', icon: Users },
  { to: '/settings', label: 'ตั้งค่าระบบ', icon: Settings },
];

export function AppLayout() {
  const { profile, signOut } = useAuth();
  const { settings } = useLookups();
  const online = useOnline();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [pwOpen, setPwOpen] = useState(false);

  useEffect(() => { setSidebarOpen(false); setMenuOpen(false); }, [location.pathname]);

  if (!profile) return null;
  const isAdmin = profile.role === 'admin';

  const link = (n: (typeof NAV)[number]) => (
    <NavLink key={n.to} to={n.to} end={n.end} className={({ isActive }) => `side-link${isActive ? ' active' : ''}`}>
      <n.icon size={18} aria-hidden="true" /><span>{n.label}</span>
    </NavLink>
  );

  return (
    <div className="app-shell">
      <aside className={`sidebar${sidebarOpen ? ' open' : ''}`} aria-label="เมนูหลัก">
        <div className="sidebar-brand">
          <div className="brand-mark" aria-hidden="true">C</div>
          <div className="min-w-0">
            <div className="fw-semibold text-truncate">{settings.organization_name}</div>
            <div className="small opacity-75">ระบบจัดการเคส</div>
          </div>
          <button type="button" className="btn-close-plain text-white d-lg-none ms-auto" aria-label="ปิดเมนู" onClick={() => setSidebarOpen(false)}><X size={20} /></button>
        </div>
        <nav className="sidebar-nav">
          {NAV.map(link)}
          {isAdmin && (
            <>
              <div className="side-section">ผู้ดูแลระบบ</div>
              {ADMIN_NAV.map((n) => link({ ...n, end: false }))}
            </>
          )}
        </nav>
      </aside>
      {sidebarOpen && <div className="sidebar-backdrop d-lg-none" onClick={() => setSidebarOpen(false)} />}

      <div className="main-col">
        <header className="topbar">
          <button type="button" className="btn btn-light d-lg-none" aria-label="เปิดเมนู" onClick={() => setSidebarOpen(true)}><Menu size={20} /></button>
          <div className="flex-grow-1" />
          <div className="position-relative">
            <button type="button" className="user-chip" onClick={() => setMenuOpen((o) => !o)} aria-expanded={menuOpen} aria-haspopup="menu">
              <span className="avatar" aria-hidden="true">{profile.full_name.slice(0, 1)}</span>
              <span className="d-none d-sm-flex flex-column align-items-start lh-sm">
                <span className="fw-semibold small">{profile.full_name}</span>
                <RoleBadge role={profile.role} />
              </span>
              <ChevronDown size={16} aria-hidden="true" />
            </button>
            {menuOpen && (
              <div className="user-menu" role="menu">
                <div className="px-3 py-2 small text-secondary border-bottom">{profile.email}</div>
                <button type="button" role="menuitem" className="user-menu-item" onClick={() => { setPwOpen(true); setMenuOpen(false); }}>
                  <KeyRound size={16} />เปลี่ยนรหัสผ่าน
                </button>
                <button type="button" role="menuitem" className="user-menu-item text-danger" onClick={() => void signOut()}>
                  <LogOut size={16} />ออกจากระบบ
                </button>
              </div>
            )}
          </div>
        </header>
        {!online && (
          <div className="offline-banner" role="alert">
            <WifiOff size={16} />ไม่มีการเชื่อมต่ออินเทอร์เน็ต ข้อมูลที่แสดงอาจไม่ใช่ล่าสุด และจะบันทึกไม่ได้จนกว่าจะกลับมาออนไลน์
          </div>
        )}
        <main className="content">
          <Outlet />
        </main>
      </div>
      {pwOpen && <ChangePasswordModal onClose={() => setPwOpen(false)} />}
    </div>
  );
}
