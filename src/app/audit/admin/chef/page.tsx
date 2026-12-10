import type { Metadata } from 'next'
import { isAdmin } from '@/lib/admin-auth'
import { AdminLogin } from '@/components/sections/AdminLogin'
import { getChef, getPendingWeighIns, getTrip } from '@/lib/admin-chef'
import { ChefApp } from '@/components/chef/ChefApp'
import '@/styles/chef.css'

export const metadata: Metadata = {
  title: 'Chef',
  robots: { index: false, follow: false, nocache: true },
}

export const dynamic = 'force-dynamic'

export default async function ChefPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  // Nothing below the isAdmin() check runs for a logged-out visitor: no data is read, none is rendered.
  if (!(await isAdmin())) {
    return (
      <main id="main-content" className="relative min-h-screen">
        <AdminLogin next="/audit/admin/chef" />
      </main>
    )
  }
  const sp = await searchParams
  const [chef, trip, pending] = await Promise.all([getChef(), getTrip(), getPendingWeighIns()])
  return (
    <main id="main-content">
      <ChefApp
        chef={chef.status === 'ok' ? { blob: chef.blob, updatedAt: chef.updatedAt } : null}
        status={chef.status}
        trip={trip.ok ? trip.trip : null}
        tripSetup={!trip.ok && trip.setup}
        pending={pending}
        initialTab={sp.tab}
      />
    </main>
  )
}
