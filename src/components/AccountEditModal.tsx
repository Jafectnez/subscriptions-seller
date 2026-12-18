'use client'

import { useEffect, useRef, useState, useCallback } from 'react'
import { todayISO } from '@/lib/dates'
import ModalBackdrop from '@/components/ModalBackdrop'
import { createClient } from '@/lib/supabase/client'
import { logChanges } from '@/lib/logChange'
import type { Provider } from '@/types/database'
import { useT } from '@/i18n/client'

interface Props {
  accountId: string
  email: string
  serviceName: string
  onClose: () => void
}

const inputCls = 'bg-gray-800 text-white rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-blue-500 w-full'
const labelCls = 'text-xs text-gray-400 uppercase tracking-wide'

const FIELD_LABELS: Record<string, string> = {
  email:          'Correo',
  password:       'Contraseña',
  email_key:      'Clave Correo',
  provider_id:    'Proveedor',
  price_provider: 'Precio Proveedor',
  creation_date:  'F. Creación',
  cut_date:       'F. Corte',
}

type Fields = {
  email: string
  password: string
  email_key: string
  provider_id: string
  price_provider: string
  creation_date: string
  cut_date: string
}

interface ActiveSub {
  id: string
  phone: string | null
  client_name: string | null
  renewal_date: string | null
}

const HOLD_MS = 2000

export default function AccountEditModal({ accountId, email, serviceName, onClose }: Props) {
  const t = useT()
  const [loading, setLoading]       = useState(true)
  const [saving, setSaving]         = useState(false)
  const [error, setError]           = useState<string | null>(null)
  const [providers, setProviders]   = useState<Provider[]>([])
  const initialRef                  = useRef<Fields | null>(null)

  const [deleteProgress, setDeleteProgress] = useState(0)
  const [deleting, setDeleting]             = useState(false)
  const [activeSubs, setActiveSubs]         = useState<ActiveSub[] | null>(null)
  const holdTimerRef                        = useRef<ReturnType<typeof setInterval> | null>(null)

  const [fields, setFields] = useState<Fields>({
    email:          '',
    password:       '',
    email_key:      '',
    provider_id:    '',
    price_provider: '',
    creation_date:  '',
    cut_date:       '',
  })

  useEffect(() => {
    const supabase = createClient()
    Promise.all([
      supabase.from('accounts').select('email,password,email_key,provider_id,price_provider,creation_date,cut_date').eq('id', accountId).single(),
      supabase.from('providers').select('*').order('name', { ascending: true }),
    ]).then(([{ data: acc }, { data: provs }]) => {
      if (acc) {
        const f: Fields = {
          email:          acc.email          ?? '',
          password:       acc.password       ?? '',
          email_key:      acc.email_key      ?? '',
          provider_id:    acc.provider_id    ?? '',
          price_provider: acc.price_provider != null ? String(acc.price_provider) : '',
          creation_date:  acc.creation_date  ?? '',
          cut_date:       acc.cut_date       ?? '',
        }
        setFields(f)
        initialRef.current = f
      }
      if (provs) setProviders(provs as Provider[])
      setLoading(false)
    })
  }, [accountId])

  function set(key: keyof Fields, value: string) {
    setFields(prev => ({ ...prev, [key]: value }))
  }

  const cancelHold = useCallback(() => {
    if (holdTimerRef.current) { clearInterval(holdTimerRef.current); holdTimerRef.current = null }
    setDeleteProgress(0)
  }, [])

  useEffect(() => () => { if (holdTimerRef.current) clearInterval(holdTimerRef.current) }, [])

  function startHold(e: React.SyntheticEvent) {
    const startedAt = e.timeStamp // same clock as performance.now()
    setDeleteProgress(0)
    holdTimerRef.current = setInterval(() => {
      const elapsed = performance.now() - startedAt
      const pct = Math.min((elapsed / HOLD_MS) * 100, 100)
      setDeleteProgress(pct)
      if (elapsed >= HOLD_MS) {
        clearInterval(holdTimerRef.current!); holdTimerRef.current = null
        setDeleteProgress(0)
        checkAndDelete()
      }
    }, 16)
  }

  async function checkAndDelete() {
    const supabase = createClient()
    const today = todayISO()
    const { data } = await supabase
      .from('subscriptions')
      .select('id, phone, client_name, renewal_date')
      .eq('account_id', accountId)
      .gt('renewal_date', today)
    if (data && data.length > 0) {
      setActiveSubs(data as ActiveSub[])
    } else {
      await doDelete()
    }
  }

  async function doDelete() {
    setDeleting(true)
    setActiveSubs(null)
    const supabase = createClient()
    await supabase.from('subscriptions').delete().eq('account_id', accountId)
    await supabase.from('accounts').delete().eq('id', accountId)
    logChanges([{ serviceName, fieldLabel: 'Cuenta eliminada', oldValue: email, newValue: null, changeType: 'delete' }])
    setDeleting(false)
    onClose()
  }

  function providerName(id: string) {
    return providers.find(p => p.id === id)?.name ?? id
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    setError(null)
    const supabase = createClient()
    const { error: err } = await supabase.from('accounts').update({
      email:          fields.email          || null,
      password:       fields.password       || null,
      email_key:      fields.email_key      || null,
      provider_id:    fields.provider_id    || null,
      price_provider: fields.price_provider ? parseFloat(fields.price_provider) : null,
      creation_date:  fields.creation_date  || null,
      cut_date:       fields.cut_date       || null,
    }).eq('id', accountId)

    if (err) { setError(err.message); setSaving(false); return }

    const init = initialRef.current
    if (init) {
      const entries = (Object.keys(FIELD_LABELS) as (keyof Fields)[])
        .filter(k => fields[k] !== init[k])
        .map(k => ({
          serviceName,
          fieldLabel: FIELD_LABELS[k],
          oldValue: k === 'provider_id'
            ? (init[k] ? providerName(init[k]) : 'Sin proveedor')
            : (init[k] || null),
          newValue: k === 'provider_id'
            ? (fields[k] ? providerName(fields[k]) : 'Sin proveedor')
            : (fields[k] || null),
        }))
      if (entries.length) logChanges(entries)
    }

    setSaving(false)
    onClose()
  }

  if (activeSubs) {
    return (
      <ModalBackdrop>
        <div className="bg-gray-900 border border-gray-700 rounded-2xl p-6 w-full max-w-sm mx-4 flex flex-col gap-5 shadow-xl">
          <div>
            <h2 className="text-white font-semibold text-lg">{t('¿Eliminar cuenta?')}</h2>
            <p className="text-gray-400 text-sm mt-1">
              {t('Esta cuenta tiene')}{' '}<span className="text-yellow-400 font-medium">{t(activeSubs.length === 1 ? '{count} suscripción activa' : '{count} suscripciones activas', { count: activeSubs.length })}</span>{' '}{t('que aún no han vencido:')}
            </p>
          </div>
          <div className="flex flex-col gap-1.5 max-h-48 overflow-y-auto">
            {activeSubs.map(s => (
              <div key={s.id} className="bg-gray-800 rounded-lg px-3 py-2 text-sm">
                <span className="text-white">{s.phone ?? '—'}</span>
                {s.client_name && <span className="text-gray-400"> · {s.client_name}</span>}
                {s.renewal_date && <span className="text-gray-500 text-xs ml-2">{t('vence {date}', { date: s.renewal_date })}</span>}
              </div>
            ))}
          </div>
          <p className="text-gray-500 text-xs">{t('Se eliminarán la cuenta y todas sus suscripciones. Esta acción no se puede deshacer.')}</p>
          <div className="flex gap-3 justify-end">
            <button onClick={() => setActiveSubs(null)} className="text-gray-400 hover:text-white text-sm px-4 py-2 rounded-lg transition-colors">
              {t('Cancelar')}
            </button>
            <button
              onClick={doDelete}
              disabled={deleting}
              className="bg-red-700 hover:bg-red-600 disabled:opacity-50 text-white text-sm font-medium px-4 py-2 rounded-lg transition-colors"
            >
              {deleting ? t('Eliminando…') : t('Eliminar de todas formas')}
            </button>
          </div>
        </div>
      </ModalBackdrop>
    )
  }

  return (
    <ModalBackdrop>
      <div className="bg-gray-900 rounded-xl border border-gray-700 w-full max-w-lg mx-4 max-h-[90vh] flex flex-col">

        <div className="flex items-center justify-between p-5 border-b border-gray-800 shrink-0">
          <h2 className="text-white font-semibold">{t('Editar cuenta —')}{' '} {email}</h2>
          <button type="button" onClick={onClose} className="text-gray-400 hover:text-white transition-colors text-lg leading-none">✕</button>
        </div>

        {loading ? (
          <div className="p-8 text-center text-gray-500 text-sm">{t('Cargando…')}</div>
        ) : (
          <form onSubmit={handleSubmit} className="p-5 flex flex-col gap-4 overflow-y-auto">
            <div className="grid grid-cols-2 gap-4">
              <div className="flex flex-col gap-1">
                <label className={labelCls}>{t('Correo')}</label>
                <input type="text" value={fields.email} onChange={e => set('email', e.target.value)} className={inputCls} />
              </div>
              <div className="flex flex-col gap-1">
                <label className={labelCls}>{t('Contraseña')}</label>
                <input type="text" value={fields.password} onChange={e => set('password', e.target.value)} className={inputCls} />
              </div>
              <div className="flex flex-col gap-1">
                <label className={labelCls}>{t('Clave Correo')}</label>
                <input type="text" value={fields.email_key} onChange={e => set('email_key', e.target.value)} className={inputCls} placeholder={t('Opcional')} />
              </div>
              <div className="flex flex-col gap-1">
                <label className={labelCls}>{t('Proveedor')}</label>
                <select value={fields.provider_id} onChange={e => set('provider_id', e.target.value)} className={inputCls}>
                  <option value="">{t('Sin proveedor')}</option>
                  {providers.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </div>
              <div className="flex flex-col gap-1">
                <label className={labelCls}>{t('Precio proveedor')}</label>
                <input type="number" step="0.01" min="0" value={fields.price_provider} onChange={e => set('price_provider', e.target.value)} className={inputCls} placeholder={t('Opcional')} />
              </div>
              <div className="flex flex-col gap-1">
                <label className={labelCls}>{t('F. Creación')}</label>
                <input type="date" value={fields.creation_date} onChange={e => set('creation_date', e.target.value)} className={`${inputCls} scheme-dark`} />
              </div>
              <div className="flex flex-col gap-1 col-span-2 max-w-[50%]">
                <label className={labelCls}>{t('F. Corte')}</label>
                <input type="date" value={fields.cut_date} onChange={e => set('cut_date', e.target.value)} className={`${inputCls} scheme-dark`} />
              </div>
            </div>

            {error && <p className="text-red-400 text-sm">{error}</p>}

            <div className="flex justify-between items-center pt-1 shrink-0">
              {/* Botón eliminar con press-and-hold */}
              <div className="relative select-none">
                <button
                  type="button"
                  onMouseDown={startHold}
                  onMouseUp={cancelHold}
                  onMouseLeave={cancelHold}
                  onTouchStart={startHold}
                  onTouchEnd={cancelHold}
                  disabled={deleting}
                  className="relative overflow-hidden bg-red-950/50 hover:bg-red-900/60 disabled:opacity-50 text-red-400 text-sm font-medium rounded-lg px-4 py-2 transition-colors cursor-pointer"
                >
                  <span className="relative z-10">{deleting ? t('Eliminando…') : t('Eliminar cuenta')}</span>
                  {deleteProgress > 0 && (
                    <span
                      className="absolute inset-y-0 left-0 bg-red-700/50 transition-none"
                      style={{ width: `${deleteProgress}%` }}
                    />
                  )}
                </button>
                {deleteProgress === 0 && !deleting && (
                  <span className="absolute -bottom-4 left-0 text-gray-600 text-xs whitespace-nowrap">{t('Mantén presionado')}</span>
                )}
              </div>

              <div className="flex gap-3">
                <button type="button" onClick={onClose} className="text-sm text-gray-400 hover:text-white transition-colors px-4 py-2">{t('Cancelar')}</button>
                <button type="submit" disabled={saving} className="bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-sm font-medium rounded-lg px-4 py-2 transition-colors">
                  {saving ? t('Guardando…') : t('Guardar cambios')}
                </button>
              </div>
            </div>
          </form>
        )}
      </div>
    </ModalBackdrop>
  )
}
