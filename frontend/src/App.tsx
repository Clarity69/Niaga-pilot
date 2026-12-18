import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router';
import { AuthProvider } from './auth/AuthProvider';
import { RequireAuth } from './auth/RequireAuth';
import { AppLayout } from './components/layout/AppLayout';
import { ToastProvider } from './components/ui/ToastProvider';
import LoginPage from './pages/LoginPage';

// Halaman dimuat saat dibuka (code splitting) agar muatan awal ringan.
const DashboardPage = lazy(() => import('./pages/DashboardPage'));
const AgentPage = lazy(() => import('./pages/AgentPage'));
const ApprovalsPage = lazy(() => import('./pages/ApprovalsPage'));
const SalesPage = lazy(() => import('./pages/SalesPage'));
const ProductsPage = lazy(() => import('./pages/ProductsPage'));
const CustomersPage = lazy(() => import('./pages/CustomersPage'));
const SuppliersPage = lazy(() => import('./pages/SuppliersPage'));
const ReportsPage = lazy(() => import('./pages/ReportsPage'));
const ActivityLogPage = lazy(() => import('./pages/ActivityLogPage'));
const NotFoundPage = lazy(() => import('./pages/NotFoundPage'));

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <ToastProvider>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route
              element={
                <RequireAuth>
                  <AppLayout />
                </RequireAuth>
              }
            >
              <Route index element={<Navigate to="/dashboard" replace />} />
              {[
                ['dashboard', <DashboardPage />],
                ['agent', <AgentPage />],
                ['persetujuan', <ApprovalsPage />],
                ['penjualan', <SalesPage />],
                ['produk', <ProductsPage />],
                ['pelanggan', <CustomersPage />],
                ['supplier', <SuppliersPage />],
                ['laporan', <ReportsPage />],
                ['log', <ActivityLogPage />],
                ['*', <NotFoundPage />],
              ].map(([path, element]) => (
                <Route
                  key={path as string}
                  path={path as string}
                  element={<Suspense fallback={null}>{element}</Suspense>}
                />
              ))}
            </Route>
          </Routes>
        </ToastProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
