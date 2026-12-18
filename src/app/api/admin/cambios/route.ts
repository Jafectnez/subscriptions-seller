import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import { NextResponse } from 'next/server'

export async function GET() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json([], { status: 401 })

  const { data: profile } = await supabase
    .from('user_profiles').select('role').eq('id', user.id).single()

  const admin = createAdminClient()
  const base = admin
    .from('subscription_change_log')
    .select('*')
    .order('changed_at', { ascending: false })

  const { data } = profile?.role === 'admin'
    ? await base
    : await base.eq('changed_by_user_id', user.id)

  return NextResponse.json(data ?? [])
}

export async function DELETE() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ ok: false }, { status: 401 })

  const { data: profile } = await supabase
    .from('user_profiles').select('role').eq('id', user.id).single()
  if (profile?.role !== 'admin') return NextResponse.json({ ok: false }, { status: 403 })

  const admin = createAdminClient()
  await admin.from('subscription_change_log').delete().neq('id', '00000000-0000-0000-0000-000000000000')

  return NextResponse.json({ ok: true })
}
