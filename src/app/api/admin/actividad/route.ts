import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import { NextResponse } from 'next/server'
import { formatDuration, isOnline } from '@/lib/dates'

export async function GET() {
  const supabaseServer = await createClient()
  const { data: { user } } = await supabaseServer.auth.getUser()
  if (!user) return NextResponse.json([], { status: 401 })

  const { data: profile } = await supabaseServer
    .from('user_profiles').select('role').eq('id', user.id).single()
  if (profile?.role !== 'admin') return NextResponse.json([], { status: 403 })

  const admin = createAdminClient()
  const [{ data: logs }, { data: profiles }, { data: authData }] = await Promise.all([
    admin.from('activity_log').select('*').order('connected_at', { ascending: false }),
    admin.from('user_profiles').select('id, full_name, role'),
    admin.auth.admin.listUsers(),
  ])

  const emailMap  = new Map(authData?.users.map(u => [u.id, u.email]))
  const profileMap = new Map(profiles?.map(p => [p.id, p]))

  const rows = (logs ?? []).map(log => {
    const p      = profileMap.get(log.user_id)
    const online = isOnline(log.disconnected_at, log.last_seen)
    // Si no hay disconnected_at y el usuario no está online, last_seen es el
    // último momento conocido en que estuvo vivo (evita duraciones de 54h+)
    const effectiveEnd = log.disconnected_at ?? (online ? null : log.last_seen)
    return {
      user_name:       p?.full_name ?? emailMap.get(log.user_id) ?? '—',
      role:            p?.role ?? '—',
      connected_at:    log.connected_at,
      disconnected_at: log.disconnected_at ?? null,
      duration:        formatDuration(log.connected_at, effectiveEnd),
      status:          online ? 'En línea' : 'Desconectado',
    }
  })

  return NextResponse.json(rows)
}

export async function DELETE() {
  const supabaseServer = await createClient()
  const { data: { user } } = await supabaseServer.auth.getUser()
  if (!user) return NextResponse.json({ ok: false }, { status: 401 })

  const { data: profile } = await supabaseServer
    .from('user_profiles')
    .select('role')
    .eq('id', user.id)
    .single()
  if (profile?.role !== 'admin') return NextResponse.json({ ok: false }, { status: 403 })

  const admin = createAdminClient()
  await admin.from('activity_log').delete().not('id', 'is', null)

  return NextResponse.json({ ok: true })
}
