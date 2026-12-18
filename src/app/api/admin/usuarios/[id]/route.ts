import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import { NextRequest, NextResponse } from 'next/server'

async function requireAdmin() {
  const supabaseServer = await createClient()
  const { data: { user } } = await supabaseServer.auth.getUser()
  if (!user) return null
  const { data: profile } = await supabaseServer
    .from('user_profiles').select('role').eq('id', user.id).single()
  if (profile?.role !== 'admin') return null
  return user
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!await requireAdmin()) return NextResponse.json({ ok: false }, { status: 403 })

  const { id } = await params
  const body = await req.json()
  const admin = createAdminClient()

  // Resetear contraseña
  if (body.password !== undefined) {
    await Promise.all([
      admin.auth.admin.updateUserById(id, { password: body.password }),
      admin.from('user_profiles').update({ must_change_password: true }).eq('id', id),
    ])
    return NextResponse.json({ ok: true })
  }

  // Activar / desactivar
  if (body.active !== undefined) {
    await Promise.all([
      admin.from('user_profiles').update({
        disabled_at: body.active ? null : new Date().toISOString(),
      }).eq('id', id),
      admin.auth.admin.updateUserById(id, {
        ban_duration: body.active ? 'none' : '87600h',
      }),
    ])
    return NextResponse.json({ ok: true })
  }

  // Editar datos del usuario
  if (body.full_name !== undefined || body.role !== undefined || body.email !== undefined) {
    if (body.role !== undefined && !(['admin', 'vendedor', 'mantenimiento'] as string[]).includes(body.role)) {
      return NextResponse.json({ ok: false, error: 'Rol inválido' }, { status: 400 })
    }
    const profileUpdates: Record<string, unknown> = {}
    if (body.full_name !== undefined) profileUpdates.full_name = body.full_name || null
    if (body.role      !== undefined) profileUpdates.role      = body.role

    const ops: PromiseLike<unknown>[] = []
    if (Object.keys(profileUpdates).length) {
      ops.push(admin.from('user_profiles').update(profileUpdates).eq('id', id))
    }
    if (body.email !== undefined) {
      ops.push(admin.auth.admin.updateUserById(id, { email: body.email }))
    }
    await Promise.all(ops)
    return NextResponse.json({ ok: true })
  }

  return NextResponse.json({ ok: false, error: 'Sin campos para actualizar' }, { status: 400 })
}

