import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import CreateServiceButton from '@/components/CreateServiceButton'
import { getT } from '@/i18n/server'

function availabilityStyle(count: number) {
  if (count > 5) return {
    card:  'border border-green-700/50  hover:border-green-500',
    badge: 'bg-green-900/50  text-green-300',
  }
  if (count >= 2) return {
    card:  'border border-yellow-700/50 hover:border-yellow-500',
    badge: 'bg-yellow-900/50 text-yellow-300',
  }
  if (count === 1) return {
    card:  'border border-red-700/50    hover:border-red-500',
    badge: 'bg-red-900/50    text-red-300',
  }
  // 0 disponibles
  return {
    card:  'border border-red-900/60    hover:border-red-700',
    badge: 'bg-red-950/60    text-red-500',
  }
}

export default async function ServiciosPage() {
  const t = await getT()
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: profile } = await supabase
    .from('user_profiles')
    .select('role')
    .eq('id', user.id)
    .single()

  const [{ data: services }, { data: freeSlots }] = await Promise.all([
    supabase.from('services').select('id, name').order('name'),
    // Perfiles sin teléfono y sin cuenta mala = cuentas disponibles
    supabase.from('subscriptions_view').select('service_name').is('phone', null).eq('is_bad', false),
  ])

  // Conteo de disponibles por nombre de servicio
  const countByService = (freeSlots ?? []).reduce<Record<string, number>>((acc, row) => {
    acc[row.service_name] = (acc[row.service_name] ?? 0) + 1
    return acc
  }, {})

  return (
    <div className="p-8">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold text-white">{t('Servicios')}</h1>
        {profile?.role === 'admin' && <CreateServiceButton />}
      </div>
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
        {services?.map(service => {
          const count = countByService[service.name] ?? 0
          const style = availabilityStyle(count)
          return (
            <a
              key={service.id}
              href={`/dashboard/${service.name.toLowerCase().replace(/\s+/g, '-')}`}
              className={`bg-gray-800 hover:bg-gray-700 rounded-xl p-5 flex flex-col gap-3 transition-colors ${style.card}`}
            >
              <span className="text-white font-medium">{service.name}</span>
              <span className={`text-xs font-medium px-2.5 py-0.5 rounded-full self-start ${style.badge}`}>
                {count === 0 ? t('Sin disponibles') : t(count === 1 ? '{count} disponible' : '{count} disponibles', { count })}
              </span>
            </a>
          )
        })}
      </div>
    </div>
  )
}
