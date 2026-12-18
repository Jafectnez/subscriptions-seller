import { createClient } from '@/lib/supabase/server'
import { redirect, notFound } from 'next/navigation'
import Link from 'next/link'
import CuentasView from '@/components/expiry/CuentasView'

interface Props {
  params: Promise<{ service: string }>
}

export default async function CuentasPage({ params }: Props) {
  const { service } = await params
  const supabase = await createClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: profile } = await supabase
    .from('user_profiles')
    .select('role')
    .eq('id', user.id)
    .single()

  const serviceName = service.replace(/-/g, ' ')

  const { data: serviceRecord } = await supabase
    .from('services')
    .select('id')
    .ilike('name', serviceName)
    .single()

  if (!serviceRecord) notFound()

  const { data: rows } = await supabase
    .from('accounts')
    .select('*, services(name), providers(name)')
    .eq('service_id', serviceRecord.id)
    .order('cut_date', { ascending: true, nullsFirst: false })

  return (
    <div className="h-full flex flex-col p-6 gap-4">
      <div className="flex items-center gap-4">
        <Link
          href={`/dashboard/${service}`}
          className="text-gray-400 hover:text-white text-sm transition-colors"
        >
          ← Volver
        </Link>
        <h1 className="text-xl font-bold text-white capitalize">
          Cuentas — {serviceName}
        </h1>
      </div>

      <CuentasView
        rows={rows ?? []}
        userRole={profile?.role ?? 'vendedor'}
        service={service}
        serviceId={serviceRecord.id}
      />
    </div>
  )
}
