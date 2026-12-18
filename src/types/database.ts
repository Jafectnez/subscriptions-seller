export type UserRole = 'admin' | 'mantenimiento' | 'vendedor'

export interface Service {
  id: string
  name: string
  created_at: string
}

export interface Provider {
  id: string
  name: string
  phone: string | null
  email: string | null
  created_at: string
}

export interface Account {
  id: string
  service_id: string
  provider_id: string | null
  email: string
  password: string
  email_key: string | null
  price_provider: number | null
  creation_date: string | null
  cut_date: string | null
  is_bad: boolean
  created_at: string
}

export interface AccountRow extends Account {
  service_name: string
}

export interface Subscription {
  id: string
  account_id: string
  profile_number: number | null
  pin: string | null
  client_name: string | null
  phone: string | null
  start_date: string | null
  renewal_date: string | null
  created_at: string
}

export interface UserProfile {
  id: string
  role: UserRole
  full_name: string | null
  disabled_at: string | null
  must_change_password: boolean
}

export interface ServiceColumn {
  id: string
  service_id: string
  key: string
  label: string
  type: 'text' | 'number' | 'date'
  position: number
}

// Vista aplanada para mostrar en la grilla (JOIN de las 3 tablas)
export interface SubscriptionRow {
  id: string
  account_id: string
  service_name: string
  provider_name: string | null
  creation_date: string | null
  cut_date: string | null
  days_until_cut: number | null
  email_key: string | null
  email: string
  password: string
  is_bad: boolean
  client_name: string | null
  phone: string | null
  profile_number: number | null
  pin: string | null
  start_date: string | null
  renewal_date: string | null
  days_remaining: number | null
  metadata: Record<string, unknown> | null
}
