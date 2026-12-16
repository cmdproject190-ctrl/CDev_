import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  LayoutDashboard, FolderKanban, FilePlus2, History, BarChart3, Tags, Boxes, Building2, Briefcase, Users, Settings, Upload, DatabaseBackup, Trash2,
  Menu, X, LogOut, KeyRound, WifiOff, ChevronDown,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useLookups } from '../contexts/LookupsContext';
import { useOnline } from '../hooks/useOnline';
import { RoleBadge } from '../components/ui/Badges';
import { ChangePasswordModal } from '../components/ChangePasswordModal';
import { t } from '../i18n';
import { LangSwitch } from '../components/ui/LangSwitch';

const NAV = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/cases', label: t('ຈັດການເຄສ'), icon: FolderKanban, end: true },
  { to: '/cases/new', label: t('ເພີ່ມເຄສ'), icon: FilePlus2 },
  { to: '/history', label: t('ປະຫວັດການດຳເນີນງານ'), icon: History },
  { to: '/reports', label: t('ລາຍງານ'), icon: BarChart3 },
  { to: '/import', label: t('ນຳເຂົ້າຂໍ້ມູນ'), icon: Upload },
  { to: '/categories', label: t('ປະເພດເຄສ'), icon: Tags },
  { to: '/modules', label: 'Module / Function', icon: Boxes },
  { to: '/departments', label: t('ໜ່ວຍງານ/ພະແນກ'), icon: Building2 },
  { to: '/companies', label: t('BU & ບໍລິສັດ'), icon: Briefcase },
];
const ADMIN_NAV = [
  { to: '/users', label: t('ຈັດການຜູ້ໃຊ້ງານ'), icon: Users },
  { to: '/settings', label: t('ຕັ້ງຄ່າລະບົບ'), icon: Settings },
  { to: '/backup', label: t('ສຳຮອງຂໍ້ມູນ'), icon: DatabaseBackup },
  { to: '/trash', label: t('ຖັງຂີ້ເຫຍື້ອ'), icon: Trash2 },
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

  // ລຶບຖາວອນລາຍການໃນຖັງທີ່ໝົດອາຍຸ ຄັ້ງດຽວຕໍ່ session ເມື່ອ Admin ເຂົ້າລະບົບ
  const adminId = profile?.role === 'admin' ? profile.id : null;
  useEffect(() => {
    if (!adminId || sessionStorage.getItem('cms.trashPurged')) return;
    sessionStorage.setItem('cms.trashPurged', '1');
    void import('../services/trash').then((m) => m.purgeExpiredTrash())
      .catch((e) => console.warn('purge expired trash failed', e));
  }, [adminId]);

  if (!profile) return null;
  const isAdmin = profile.role === 'admin';

  const link = (n: (typeof NAV)[number]) => (
    <NavLink key={n.to} to={n.to} end={n.end} className={({ isActive }) => `side-link${isActive ? ' active' : ''}`}>
      <n.icon size={18} aria-hidden="true" /><span>{n.label}</span>
    </NavLink>
  );

  return (
    <div className="app-shell">
      <aside className={`sidebar${sidebarOpen ? ' open' : ''}`} aria-label={t('ເມນູຫຼັກ')}>
        <div className="sidebar-brand">
          <div className="brand-block">
            <img src="/cmd-logo.png" alt="CMD – Compliance Monitoring" className="brand-logo" width={150} height={71} />
            <div className="brand-sub text-truncate">{settings.organization_name}</div>
          </div>
          <button type="button" className="btn-close-plain brand-close d-lg-none" aria-label={t('ປິດເມນູ')} onClick={() => setSidebarOpen(false)}><X size={20} /></button>
        </div>
        <nav className="sidebar-nav">
          {NAV.map(link)}
          {isAdmin && (
            <>
              <div className="side-section">{t('ຜູ້ດູແລລະບົບ')}</div>
              {ADMIN_NAV.map((n) => link({ ...n, end: false }))}
            </>
          )}
        </nav>
      </aside>
      {sidebarOpen && <div className="sidebar-backdrop d-lg-none" onClick={() => setSidebarOpen(false)} />}

      <div className="main-col">
        <header className="topbar">
          <button type="button" className="btn btn-light d-lg-none" aria-label={t('ເປີດເມນູ')} onClick={() => setSidebarOpen(true)}><Menu size={20} /></button>
          <div className="flex-grow-1" />
          <LangSwitch className="me-2" />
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
                  <KeyRound size={16} />{t('ປ່ຽນລະຫັດຜ່ານ')}
                </button>
                <button type="button" role="menuitem" className="user-menu-item text-danger" onClick={() => void signOut()}>
                  <LogOut size={16} />{t('ອອກຈາກລະບົບ')}
                </button>
              </div>
            )}
          </div>
        </header>
        {!online && (
          <div className="offline-banner" role="alert">
            <WifiOff size={16} />{t('ບໍ່ມີການເຊື່ອມຕໍ່ອິນເຕີເນັດ ຂໍ້ມູນທີ່ສະແດງອາດບໍ່ແມ່ນຫຼ້າສຸດ ແລະ ຈະບັນທຶກບໍ່ໄດ້ຈົນກວ່າຈະກັບມາອອນລາຍ')}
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
