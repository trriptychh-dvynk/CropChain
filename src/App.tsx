import { HashRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { useEffect, type ReactNode } from 'react'
import { AuthProvider } from './lib/auth'
import { AppLayout } from './components/Layout'
import type { Role } from './lib/types'
import Landing from './pages/Landing'
import { Login, Signup } from './pages/Auth'
import Onboarding from './pages/Onboarding'
import Verify from './pages/Verify'
import { FarmerDashboard, FarmerLot, FarmerSales, RegisterLot } from './pages/farmer/Farmer'
import { ExporterBrowse, ExporterConsignment, ExporterConsignments, ExporterLots, ExporterOrders, NewConsignment } from './pages/exporter/Exporter'
import { BuyerBrowse, BuyerConsignment, BuyerOrders } from './pages/buyer/Buyer'
import { AdminConsignment, AdminConsignments, AdminLots, AdminOverview, DemoTools, LabQueue, LedgerExplorer } from './pages/admin/Admin'

function ScrollTop() {
  const { pathname } = useLocation()
  useEffect(() => { window.scrollTo(0, 0) }, [pathname])
  return null
}

const R = (role: Role, el: ReactNode) => <AppLayout role={role}>{el}</AppLayout>

export default function App() {
  return (
    <AuthProvider>
      <HashRouter>
        <ScrollTop />
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/login" element={<Login />} />
          <Route path="/signup" element={<Signup />} />
          <Route path="/onboarding" element={<Onboarding />} />
          <Route path="/verify" element={<Verify />} />
          <Route path="/verify/:code" element={<Verify />} />

          <Route path="/farmer" element={R('farmer', <FarmerDashboard />)} />
          <Route path="/farmer/new" element={R('farmer', <RegisterLot />)} />
          <Route path="/farmer/lot/:id" element={R('farmer', <FarmerLot />)} />
          <Route path="/farmer/sales" element={R('farmer', <FarmerSales />)} />

          <Route path="/exporter" element={R('exporter', <ExporterBrowse />)} />
          <Route path="/exporter/lots" element={R('exporter', <ExporterLots />)} />
          <Route path="/exporter/consignments" element={R('exporter', <ExporterConsignments />)} />
          <Route path="/exporter/consignments/new" element={R('exporter', <NewConsignment />)} />
          <Route path="/exporter/consignment/:code" element={R('exporter', <ExporterConsignment />)} />
          <Route path="/exporter/orders" element={R('exporter', <ExporterOrders />)} />

          <Route path="/buyer" element={R('buyer', <BuyerBrowse />)} />
          <Route path="/buyer/consignment/:code" element={R('buyer', <BuyerConsignment />)} />
          <Route path="/buyer/orders" element={R('buyer', <BuyerOrders />)} />

          <Route path="/admin" element={R('admin', <AdminOverview />)} />
          <Route path="/admin/lab" element={R('admin', <LabQueue />)} />
          <Route path="/admin/lots" element={R('admin', <AdminLots />)} />
          <Route path="/admin/consignments" element={R('admin', <AdminConsignments />)} />
          <Route path="/admin/consignment/:code" element={R('admin', <AdminConsignment />)} />
          <Route path="/admin/ledger" element={R('admin', <LedgerExplorer />)} />
          <Route path="/admin/demo" element={R('admin', <DemoTools />)} />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </HashRouter>
    </AuthProvider>
  )
}
