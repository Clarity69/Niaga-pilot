import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router';
import { AuthProvider } from './auth/AuthProvider';
import { RequireAuth } from './auth/RequireAuth';
import { AppLayout } from './components/layout/AppLayout';
import { ToastProvider } from './components/ui/ToastProvider';
import { homeFor } from './components/layout/nav';
import { useAuth } from './auth/useAuth';
import { env } from './lib/env';
import LoginPage from './pages/LoginPage';

// Halaman dimuat saat dibuka (code splitting) agar muatan awal ringan.
const DashboardPage = lazy(() => import('./pages/DashboardPage'));
const AgentPage = lazy(() => import('./pages/AgentPage'));
const ApprovalsPage = lazy(() => import('./pages/ApprovalsPage'));
const CashierPage = lazy(() => import('./pages/CashierPage'));
const OrdersPage = lazy(() => import('./pages/OrdersPage'));
const ProductionPage = lazy(() => import('./pages/ProductionPage'));
const SalesPage = lazy(() => import('./pages/SalesPage'));
const ProductsPage = lazy(() => import('./pages/ProductsPage'));
const CustomersPage = lazy(() => import('./pages/CustomersPage'));
const SuppliersPage = lazy(() => import('./pages/SuppliersPage'));
const ReportsPage = lazy(() => import('./pages/ReportsPage'));
const ActivityLogPage = lazy(() => import('./pages/ActivityLogPage'));
const NotFoundPage = lazy(() => import('./pages/NotFoundPage'));

function Home() {
  const { me } = useAuth();
  return <Navigate to={homeFor(me?.user.role)} replace />;
}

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
              <Route index element={<Home />} />
              {[
                ['dashboard', <DashboardPage />],
                ['agent', <AgentPage />],
                ['persetujuan', <ApprovalsPage />],
                ['kasir', <CashierPage />],
                ['pesanan', <OrdersPage />],
                ['produksi', <ProductionPage />],
                ['penjualan', <SalesPage />],
                ['produk', <ProductsPage />],
                ...(env.legacy
                  ? [
                      ['pelanggan', <CustomersPage />],
                      ['supplier', <SuppliersPage />],
                    ]
                  : []),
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
