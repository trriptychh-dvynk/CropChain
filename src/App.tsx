import { HashRouter, Navigate, Route, Routes, useLocation, useParams } from 'react-router-dom'
import { useEffect, type ReactNode } from 'react'
import { AuthProvider } from './lib/auth'
import { RequireRole, Shell } from './components/Layout'
import type { Role } from './lib/types'
import { Login, Signup } from './pages/Auth'
import Onboarding from './pages/Onboarding'
import Verify from './pages/Verify'
import { ConsignmentPage, LotPage, Marketplace, SellPage } from './pages/Market'
import { OrderPage, OrdersPage } from './pages/Orders'
import { FarmerDashboard, FarmerLot, RegisterLot } from './pages/farmer/Farmer'
import { ExporterConsignments, ExporterLots, NewConsignment } from './pages/exporter/Exporter'
import { AdminConsignments, AdminLots, AdminOverview, DemoTools, LabQueue, LedgerExplorer } from './pages/admin/Admin'

function ScrollTop() {
  const { pathname } = useLocation()
  useEffect(() => { window.scrollTo(0, 0) }, [pathname])
  return null
}

const P = (el: ReactNode) => <Shell>{el}</Shell>
const G = (roles: Role[] | undefined, el: ReactNode) => <Shell><RequireRole roles={roles}>{el}</RequireRole></Shell>
function ToConsignment() { const { code } = useParams(); return <Navigate to={`/consignment/${code}`} replace /> }

export default function App() {
  return (
    <AuthProvider>
      <HashRouter>
        <ScrollTop />
        <Routes>
          {/* public marketplace */}
          <Route path="/" element={P(<Marketplace />)} />
          <Route path="/lot/:code" element={P(<LotPage />)} />
          <Route path="/consignment/:code" element={P(<ConsignmentPage />)} />
          <Route path="/sell" element={P(<SellPage />)} />
          <Route path="/verify" element={P(<Verify />)} />
          <Route path="/verify/:code" element={P(<Verify />)} />
          <Route path="/login" element={P(<Login />)} />
          <Route path="/signup" element={P(<Signup />)} />
          <Route path="/onboarding" element={P(<Onboarding />)} />

          {/* orders & tracking (any signed-in trader) */}
          <Route path="/orders" element={G(undefined, <OrdersPage />)} />
          <Route path="/orders/:id" element={G(undefined, <OrderPage />)} />

          {/* farmer / FPO */}
          <Route path="/farmer" element={G(['farmer'], <FarmerDashboard />)} />
          <Route path="/farmer/new" element={G(['farmer'], <RegisterLot />)} />
          <Route path="/farmer/lot/:id" element={G(['farmer'], <FarmerLot />)} />

          {/* wholesaler / exporter */}
          <Route path="/exporter/lots" element={G(['exporter'], <ExporterLots />)} />
          <Route path="/exporter/consignments" element={G(['exporter'], <ExporterConsignments />)} />
          <Route path="/exporter/consignments/new" element={G(['exporter'], <NewConsignment />)} />

          {/* admin */}
          <Route path="/admin" element={G(['admin'], <AdminOverview />)} />
          <Route path="/admin/lab" element={G(['admin'], <LabQueue />)} />
          <Route path="/admin/lots" element={G(['admin'], <AdminLots />)} />
          <Route path="/admin/consignments" element={G(['admin'], <AdminConsignments />)} />
          <Route path="/admin/ledger" element={G(['admin'], <LedgerExplorer />)} />
          <Route path="/admin/demo" element={G(['admin'], <DemoTools />)} />

          {/* old paths */}
          <Route path="/exporter" element={<Navigate to="/" replace />} />
          <Route path="/buyer" element={<Navigate to="/?tab=export" replace />} />
          <Route path="/farmer/sales" element={<Navigate to="/orders" replace />} />
          <Route path="/exporter/orders" element={<Navigate to="/orders" replace />} />
          <Route path="/buyer/orders" element={<Navigate to="/orders" replace />} />
          <Route path="/exporter/consignment/:code" element={<ToConsignment />} />
          <Route path="/buyer/consignment/:code" element={<ToConsignment />} />
          <Route path="/admin/consignment/:code" element={<ToConsignment />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </HashRouter>
    </AuthProvider>
  )
}
