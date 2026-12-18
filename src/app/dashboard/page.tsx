import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { getT } from '@/i18n/server'

interface HubCard {
  href: string
  title: string
  description: string
  color: string
}

export default async function DashboardPage() {
  const t = await getT()
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: profile } = await supabase
    .from('user_profiles')
    .select('role')
    .eq('id', user.id)
    .single()

  const role = profile?.role ?? 'vendedor'

  const cards: HubCard[] = [
    {
      href: '/dashboard/servicios',
      title: t('Servicios'),
      description: t('Gestiona perfiles, credenciales y suscripciones por servicio.'),
      color: 'border-blue-800 hover:border-blue-600 hover:bg-blue-950/20',
    },
    {
      href: '/dashboard/clientes',
      title: t('Clientes'),
      description: t('Gestiona clientes, renovaciones y bajas. Filtra los que están por vencer.'),
      color: 'border-yellow-800 hover:border-yellow-600 hover:bg-yellow-950/20',
    },
    {
      href: '/dashboard/cuentas',
      title: t('Cuentas'),
      description: t('Gestiona cuentas de proveedor y fechas de corte. Filtra las que están por vencer.'),
      color: 'border-orange-800 hover:border-orange-600 hover:bg-orange-950/20',
    },
    {
      href: '/dashboard/proveedores',
      title: t('Proveedores'),
      description: t('Gestiona cuentas de proveedor: credenciales, precios y fechas de corte.'),
      color: 'border-teal-800 hover:border-teal-600 hover:bg-teal-950/20',
    },
    {
      href: '/dashboard/cambios',
      title: t('Cambios'),
      description: t('Historial de modificaciones realizadas en cuentas, suscripciones y proveedores.'),
      color: 'border-gray-700 hover:border-gray-500 hover:bg-gray-800/20',
    },
    ...(role === 'admin' ? [{
      href: '/admin/usuarios',
      title: t('Usuarios'),
      description: t('Crea, activa o desactiva usuarios del sistema.'),
      color: 'border-purple-800 hover:border-purple-600 hover:bg-purple-950/20',
    }] : []),
  ]

  return (
    <div className="p-8 max-w-4xl mx-auto">
      <h1 className="text-2xl font-bold text-white mb-8">{t('Panel principal')}</h1>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {cards.map(card => (
          <Link
            key={card.href}
            href={card.href}
            className={`flex flex-col gap-2 rounded-xl border p-6 transition-colors ${card.color}`}
          >
            <span className="text-white font-semibold text-lg">{card.title}</span>
            <span className="text-gray-400 text-sm leading-relaxed">{card.description}</span>
          </Link>
        ))}
      </div>
    </div>
  )
}
