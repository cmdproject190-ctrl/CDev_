import { lazy, Suspense, type ReactNode } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './contexts/AuthContext';
import { ToastProvider } from './contexts/ToastContext';
import { LookupsProvider } from './contexts/LookupsContext';
import { AdminRoute, ProtectedRoute } from './components/ProtectedRoute';
import { AppLayout } from './layouts/AppLayout';
import { LoadingState } from './components/ui/States';
import { LoginPage } from './pages/LoginPage';
import { CasesPage } from './pages/CasesPage';
import { CaseDetailPage } from './pages/CaseDetailPage';
import { CaseCreatePage } from './pages/CaseCreatePage';
import { NotFoundPage } from './pages/NotFoundPage';

const DashboardPage = lazy(() => import('./pages/DashboardPage').then((m) => ({ default: m.DashboardPage })));
const HistoryPage = lazy(() => import('./pages/HistoryPage').then((m) => ({ default: m.HistoryPage })));
const ReportsPage = lazy(() => import('./pages/ReportsPage').then((m) => ({ default: m.ReportsPage })));
const ImportPage = lazy(() => import('./pages/ImportPage').then((m) => ({ default: m.ImportPage })));
const CategoriesPage = lazy(() => import('./pages/CategoriesPage').then((m) => ({ default: m.CategoriesPage })));
const ModulesPage = lazy(() => import('./pages/ModulesPage').then((m) => ({ default: m.ModulesPage })));
const DepartmentsPage = lazy(() => import('./pages/LookupListPage').then((m) => ({ default: m.DepartmentsPage })));
const CompaniesPage = lazy(() => import('./pages/LookupListPage').then((m) => ({ default: m.CompaniesPage })));
const UsersPage = lazy(() => import('./pages/UsersPage').then((m) => ({ default: m.UsersPage })));
const BackupPage = lazy(() => import('./pages/BackupPage').then((m) => ({ default: m.BackupPage })));
const TrashPage = lazy(() => import('./pages/TrashPage').then((m) => ({ default: m.TrashPage })));
const SettingsPage = lazy(() => import('./pages/SettingsPage').then((m) => ({ default: m.SettingsPage })));

const page = (el: ReactNode) => <Suspense fallback={<LoadingState />}>{el}</Suspense>;

export default function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route element={<ProtectedRoute />}>
              <Route element={<LookupsProvider><AppLayout /></LookupsProvider>}>
                <Route index element={page(<DashboardPage />)} />
                <Route path="cases" element={<CasesPage />} />
                <Route path="cases/new" element={<CaseCreatePage />} />
                <Route path="cases/:id" element={<CaseDetailPage />} />
                <Route path="history" element={page(<HistoryPage />)} />
                <Route path="reports" element={page(<ReportsPage />)} />
                <Route path="import" element={page(<ImportPage />)} />
                <Route path="categories" element={page(<CategoriesPage />)} />
                <Route path="modules" element={page(<ModulesPage />)} />
                <Route path="departments" element={page(<DepartmentsPage />)} />
                <Route path="companies" element={page(<CompaniesPage />)} />
                <Route element={<AdminRoute />}>
                  <Route path="users" element={page(<UsersPage />)} />
                  <Route path="settings" element={page(<SettingsPage />)} />
                  <Route path="backup" element={page(<BackupPage />)} />
                  <Route path="trash" element={page(<TrashPage />)} />
                </Route>
                <Route path="*" element={<NotFoundPage />} />
              </Route>
            </Route>
          </Routes>
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}
