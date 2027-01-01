import { QueryClientProvider } from '@tanstack/react-query'
import { createBrowserRouter, Link, RouterProvider } from 'react-router'
import { OverviewPage } from '../features/equipment/OverviewPage.tsx'
import { createQueryClient } from '../realtime/telemetryCache.ts'
import { LoadingScreen, LoadFailure } from './LoadingScreen.tsx'
import { Shell } from './Shell.tsx'

const queryClient = createQueryClient()

// Created after sign-in completes, so it starts from the restored URL.
const router = createBrowserRouter([
  {
    path: '/',
    element: <Shell />,
    hydrateFallbackElement: <LoadingScreen message="Loading dashboard…" />,
    errorElement: <LoadFailure />,
    children: [
      { index: true, element: <OverviewPage /> },
      { path: 'alerts', lazy: async () => ({ Component: (await import('../features/alerts/AlertsPage.tsx')).AlertsPage }) },
      { path: 'maintenance', lazy: async () => ({ Component: (await import('../features/maintenance/MaintenancePage.tsx')).MaintenancePage }) },
      // Loaded on demand, which keeps the chart library out of the first bundle.
      { path: 'compare/:first/:second', lazy: async () => ({ Component: (await import('../features/equipment/ComparePage.tsx')).ComparePage }) },
      { path: 'equipment/:id', lazy: async () => ({ Component: (await import('../features/equipment/EquipmentPage.tsx')).EquipmentPage }) },
      { path: 'energy', lazy: async () => ({ Component: (await import('../features/energy/EnergyPage.tsx')).EnergyPage }) },
      { path: '*', element: <p>Page not found. <Link className="underline" to="/">Go to motors</Link></p> },
    ],
  },
])

export function Dashboard() {
  return (
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  )
}
