import { QueryClientProvider } from '@tanstack/react-query'
import * as Tooltip from '@radix-ui/react-tooltip'
import { useEffect, useState } from 'react'
import { BrowserRouter, Outlet, Route, Routes } from 'react-router'
import { Toaster } from 'sonner'
import { NotFound } from './components/States'
import { TopBar } from './components/TopBar'
import { SignInGate } from './features/auth/SignInGate'
import { ContactPage } from './features/contacts/ContactPage'
import { ContactsPage } from './features/contacts/ContactsPage'
import { DashboardPage } from './features/dashboard/DashboardPage'
import { DealDialogProvider } from './features/deals/DealDialog'
import { DealPage } from './features/deals/DealPage'
import { DealsPage } from './features/deals/DealsPage'
import { OrganizationPage } from './features/organizations/OrganizationPage'
import { OrganizationsPage } from './features/organizations/OrganizationsPage'
import { PipelinePage } from './features/pipeline/PipelinePage'
import { clearOnSessionEnd, makeQueryClient } from './lib/queries'

function Layout() {
  return (
    <DealDialogProvider>
      <TopBar />
      <main className="mx-auto max-w-[1920px] px-8 pt-7 pb-10">
        <Outlet />
      </main>
    </DealDialogProvider>
  )
}

export default function App() {
  const [queryClient] = useState(makeQueryClient)
  useEffect(() => clearOnSessionEnd(queryClient), [queryClient])
  return (
    <QueryClientProvider client={queryClient}>
      <Tooltip.Provider delayDuration={200}>
        <BrowserRouter>
          <SignInGate>
            <Routes>
              <Route element={<Layout />}>
                <Route index element={<DashboardPage />} />
                <Route path="organizations" element={<OrganizationsPage />} />
                <Route path="organizations/:id" element={<OrganizationPage />} />
                <Route path="contacts" element={<ContactsPage />} />
                <Route path="contacts/:id" element={<ContactPage />} />
                <Route path="deals" element={<DealsPage />} />
                <Route path="deals/:id" element={<DealPage />} />
                <Route path="pipeline" element={<PipelinePage />} />
                <Route path="*" element={<NotFound />} />
              </Route>
            </Routes>
          </SignInGate>
        </BrowserRouter>
        <Toaster
          position="bottom-right"
          toastOptions={{
            className: 'font-sans',
            style: {
              borderRadius: 12,
              background: 'var(--color-raised)',
              color: 'var(--color-ink)',
              boxShadow: 'var(--shadow-panel)',
              border: 'none',
            },
          }}
        />
      </Tooltip.Provider>
    </QueryClientProvider>
  )
}
