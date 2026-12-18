import { createClient } from '@/lib/supabase/client'

export type ChangeType = 'create' | 'update' | 'delete'

export interface LogEntry {
  subscriptionId?: string | null
  serviceName: string
  fieldLabel: string
  oldValue?: string | null
  newValue?: string | null
  changeType?: ChangeType
  accountEmail?: string | null
  clientPhone?: string | null
  profileNumber?: number | null
}

export async function logChanges(entries: LogEntry[]) {
  if (!entries.length) return
  const supabase = createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return
  const { data: profile } = await supabase
    .from('user_profiles').select('full_name').eq('id', user.id).single()
  const changedByName = profile?.full_name ?? user.email ?? user.id
  const { error } = await supabase.from('subscription_change_log').insert(
    entries.map(e => ({
      subscription_id:    e.subscriptionId ?? null,
      service_name:       e.serviceName.toLowerCase(),
      changed_by_user_id: user.id,
      changed_by_name:    changedByName,
      field_label:        e.fieldLabel,
      old_value:          e.oldValue != null ? String(e.oldValue) : null,
      new_value:          e.newValue != null ? String(e.newValue) : null,
      change_type:        e.changeType ?? 'update',
      account_email:      e.accountEmail  ?? null,
      client_phone:       e.clientPhone   ?? null,
      profile_number:     e.profileNumber ?? null,
    }))
  )
  if (error) console.error('[logChanges]', error.message)
}
