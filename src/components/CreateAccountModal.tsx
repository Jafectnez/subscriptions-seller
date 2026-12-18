'use client'

import { useEffect, useState } from 'react'
import ModalBackdrop from '@/components/ModalBackdrop'
import { createClient } from '@/lib/supabase/client'
import type { Provider, SubscriptionRow } from '@/types/database'
import { logChanges } from '@/lib/logChange'
import { useT } from '@/i18n/client'

interface Props {
  serviceId: string
  serviceName: string
  onSuccess: (rows: SubscriptionRow[]) => void
  onClose: () => void
}

const inputCls =
  'bg-gray-800 text-white rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-blue-500 w-full'
const labelCls = 'text-sm text-gray-300'

export default function CreateAccountModal({ serviceId, serviceName, onSuccess, onClose }: Props) {
  const t = useT()
  const [loading, setLoading] = useState(false)
  const [error, setError]     = useState<string | null>(null)

  const [email, setEmail]               = useState('')
  const [password, setPassword]         = useState('')
  const [emailKey, setEmailKey]         = useState('')
  const [creationDate, setCreationDate] = useState('')
  const [cutDate, setCutDate]           = useState('')
  const [perfiles, setPerfiles]         = useState('')
  const [providerId, setProviderId]     = useState('')
  const [providers, setProviders]       = useState<Provider[]>([])

  useEffect(() => {
    createClient().from('providers').select('*').order('name', { ascending: true })
      .then(({ data }) => { if (data) setProviders(data as Provider[]) })
  }, [])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError(null)

    const profileCount = parseInt(perfiles, 10)
    if (!profileCount || profileCount < 1) {
      setError(t('Ingresá un número de perfiles válido'))
      setLoading(false)
      return
    }

    const supabase = createClient()

    // 1. Validar que el correo no exista ya en este servicio
    const { data: existing } = await supabase
      .from('accounts')
      .select('id')
      .eq('email', email)
      .eq('service_id', serviceId)
      .maybeSingle()

    if (existing) {
      setError(t('Ya existe una cuenta con el correo "{email}" en este servicio', { email }))
      setLoading(false)
      return
    }

    // 2. Crear la cuenta
    // Requiere política INSERT + SELECT en la tabla accounts
    const { data: account, error: accountError } = await supabase
      .from('accounts')
      .insert({
        service_id:    serviceId,
        provider_id:   providerId   || null,
        email,
        password,
        email_key:     emailKey     || null,
        creation_date: creationDate || null,
        cut_date:      cutDate      || null,
      })
      .select('id')
      .single()

    if (accountError || !account) {
      setError(accountError?.message ?? t('Error al crear la cuenta'))
      setLoading(false)
      return
    }

    // 3. Crear N filas vacías en subscriptions, una por perfil
    // Requiere política INSERT + SELECT en la tabla subscriptions
    const subscriptionInserts = Array.from({ length: profileCount }, (_, i) => ({
      account_id:     account.id,
      profile_number: i + 1,
    }))

    const { data: newSubs, error: subError } = await supabase
      .from('subscriptions')
      .insert(subscriptionInserts)
      .select('id')

    if (subError || !newSubs?.length) {
      setError(subError?.message ?? t('Error al crear los perfiles'))
      setLoading(false)
      return
    }

    // 4. Traer todas las filas nuevas desde la vista (para obtener columnas computadas)
    const newIds = newSubs.map(s => s.id)
    const { data: newRows, error: viewError } = await supabase
      .from('subscriptions_view')
      .select('*')
      .in('id', newIds)
      .order('profile_number', { ascending: true })

    if (viewError || !newRows?.length) {
      setError(viewError?.message ?? t('Error al cargar las nuevas filas'))
      setLoading(false)
      return
    }

    logChanges([{ serviceName, fieldLabel: 'Cuenta creada', newValue: email, changeType: 'create', accountEmail: email }])
    onSuccess(newRows as SubscriptionRow[])
    onClose()
  }

  return (
    <ModalBackdrop>
      <div className="bg-gray-900 rounded-xl border border-gray-700 w-full max-w-md mx-4">

        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-gray-800">
          <h2 className="text-white font-semibold capitalize">{t('Nueva cuenta —')}{' '} {serviceName}</h2>
          <button
            type="button"
            onClick={onClose}
            className="text-gray-400 hover:text-white transition-colors text-lg leading-none"
          >
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 flex flex-col gap-4">

          <div className="flex flex-col gap-1">
            <label className={labelCls}>{t('Correo *')}</label>
            <input
              required
              type="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              className={inputCls}
              placeholder="cuenta@ejemplo.com"
            />
          </div>

          <div className="flex flex-col gap-1">
            <label className={labelCls}>{t('Contraseña *')}</label>
            <input
              required
              type="text"
              value={password}
              onChange={e => setPassword(e.target.value)}
              className={inputCls}
            />
          </div>

          <div className="flex flex-col gap-1">
            <label className={labelCls}>{t('Clave Correo')}</label>
            <input
              type="text"
              value={emailKey}
              onChange={e => setEmailKey(e.target.value)}
              className={inputCls}
            />
          </div>

          <div className="flex flex-col gap-1">
            <label className={labelCls}>{t('Proveedor')}</label>
            <select
              value={providerId}
              onChange={e => setProviderId(e.target.value)}
              className={inputCls}
            >
              <option value="">{t('Sin proveedor')}</option>
              {providers.map(p => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1">
              <label className={labelCls}>{t('F. Creación')}</label>
              <input
                type="date"
                value={creationDate}
                onChange={e => setCreationDate(e.target.value)}
                className={inputCls}
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className={labelCls}>{t('F. Corte')}</label>
              <input
                type="date"
                value={cutDate}
                onChange={e => setCutDate(e.target.value)}
                className={inputCls}
              />
            </div>
          </div>

          <div className="flex flex-col gap-1">
            <label className={labelCls}>{t('Perfiles *')}</label>
            <input
              required
              type="number"
              min="1"
              max="10"
              value={perfiles}
              onChange={e => setPerfiles(e.target.value)}
              className={inputCls}
              placeholder={t('Ej: 4')}
            />
            <span className="text-xs text-gray-500">
              {t('Se crearán N filas vacías, una por perfil')}
            </span>
          </div>

          {error && (
            <p className="text-red-400 text-sm bg-red-950/50 border border-red-800 rounded-lg px-3 py-2">
              {error}
            </p>
          )}

          <div className="flex gap-3 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 bg-gray-800 hover:bg-gray-700 text-white rounded-lg py-2.5 text-sm transition-colors"
            >
              {t('Cancelar')}
            </button>
            <button
              type="submit"
              disabled={loading}
              className="flex-1 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white font-medium rounded-lg py-2.5 text-sm transition-colors"
            >
              {loading ? t('Guardando...') : t('Crear cuenta')}
            </button>
          </div>
        </form>
      </div>
    </ModalBackdrop>
  )
}
