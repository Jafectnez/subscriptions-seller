import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import { NextRequest, NextResponse } from 'next/server'

const LOCK_DURATION_MS  = 5 * 60 * 1000
const MAX_LOCKS_PER_USER = 10

// POST: find and atomically lock the best available slot for a service.
// Returns { slot: { id, email, password, profile_number, account_id } } or 409.
export async function POST(req: NextRequest) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'unauthorized' }, { status: 401 })

  const { serviceName, excludeIds = [], accountIdFilter = null } = await req.json() as {
    serviceName: string
    excludeIds: string[]
    accountIdFilter: string[] | null
  }

  const admin  = createAdminClient()
  const now    = new Date().toISOString()
  const expiry = new Date(Date.now() + LOCK_DURATION_MS).toISOString()

  // Enforce per-user cap to prevent slot-starvation attacks
  const { count } = await admin
    .from('subscriptions')
    .select('id', { count: 'exact', head: true })
    .eq('locked_by_user_id', user.id)
    .gt('locked_until', now)

  if ((count ?? 0) >= MAX_LOCKS_PER_USER) {
    return NextResponse.json({ error: 'too_many_locks' }, { status: 429 })
  }

  // Pull a small batch of candidates. The view has no locked_until column,
  // so locked slots may appear here — the atomic UPDATE step filters them out.
  let q = admin
    .from('subscriptions_view')
    .select('id, email, password, profile_number, account_id')
    .is('phone', null)
    .eq('is_bad', false)
    .ilike('service_name', serviceName)
    .order('renewal_date', { ascending: false, nullsFirst: false })
    .order('profile_number', { ascending: true })
    .limit(10)

  if (excludeIds.length > 0)   q = q.not('id', 'in', `(${excludeIds.join(',')})`)
  if (accountIdFilter?.length) q = q.in('account_id', accountIdFilter)

  const { data: candidates } = await q
  if (!candidates?.length) return NextResponse.json({ error: 'no_slots' }, { status: 409 })

  // Try each candidate in order until one is successfully locked.
  // The WHERE clause makes this a compare-and-swap: only succeeds if the slot
  // is still free (phone IS NULL and not locked by someone else).
  for (const candidate of candidates) {
    const { data: locked } = await admin
      .from('subscriptions')
      .update({ locked_until: expiry, locked_by_user_id: user.id })
      .eq('id', candidate.id)
      .is('phone', null)
      .or(`locked_until.is.null,locked_until.lt.${now}`)
      .select('id')
      .maybeSingle()

    if (locked) return NextResponse.json({ slot: candidate })
  }

  return NextResponse.json({ error: 'no_slots' }, { status: 409 })
}

// DELETE: release locks held by the current user only.
// Body: { ids: string[] }
export async function DELETE(req: NextRequest) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'unauthorized' }, { status: 401 })

  const { ids } = await req.json() as { ids: string[] }
  if (!Array.isArray(ids) || ids.length === 0) return NextResponse.json({ ok: true })

  const admin = createAdminClient()
  await admin
    .from('subscriptions')
    .update({ locked_until: null, locked_by_user_id: null })
    .in('id', ids)
    .eq('locked_by_user_id', user.id)

  return NextResponse.json({ ok: true })
}
