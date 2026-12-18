import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import AppHeader from '@/components/AppHeader'
import ActivityTracker from '@/components/ActivityTracker'

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: profile } = await supabase
    .from('user_profiles')
    .select('role, full_name, must_change_password')
    .eq('id', user.id)
    .single()

  if (profile?.must_change_password) redirect('/change-password')

  return (
    <div className="flex flex-col h-screen">
      <AppHeader
        email={user.email!}
        fullName={profile?.full_name ?? null}
        role={profile?.role ?? null}
      />

      <main className="flex-1 min-h-0 overflow-hidden">
        {children}
      </main>

      <ActivityTracker />
    </div>
  )
}
