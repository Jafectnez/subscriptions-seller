import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import { NextRequest, NextResponse } from 'next/server'

export async function POST(req: NextRequest) {
  const supabaseServer = await createClient()
  const { data: { user } } = await supabaseServer.auth.getUser()
  if (!user) return NextResponse.json({ ok: false }, { status: 401 })

  const { data: profile } = await supabaseServer
    .from('user_profiles')
    .select('role')
    .eq('id', user.id)
    .single()
  if (profile?.role !== 'admin') return NextResponse.json({ ok: false }, { status: 403 })

  const { email, password, full_name, role } = await req.json()
  if (!email || !password || !role) return NextResponse.json({ ok: false }, { status: 400 })

  const admin = createAdminClient()

  const { data: newUser, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: full_name || null },
  })

  if (error || !newUser.user) {
    return NextResponse.json({ ok: false, error: error?.message }, { status: 400 })
  }

  const { error: profileError } = await admin.from('user_profiles').upsert({
    id: newUser.user.id,
    full_name: full_name || null,
    role,
    must_change_password: true,
  })

  if (profileError) {
    return NextResponse.json({ ok: false, error: profileError.message }, { status: 500 })
  }

  return NextResponse.json({ ok: true })
}
