'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import type { UserRole } from '@/types/database'
import { createClient } from '@/lib/supabase/client'
import { logChanges } from '@/lib/logChange'
import { formatDate, calcDays, daysCell } from '@/lib/dates'
import { useHydrated } from '@/lib/useHydrated'
import { validatePhone } from '@/lib/strings'
import NuevaSubscripcionModal from '@/components/expiry/NuevaSubscripcionModal'
import { useT } from '@/i18n/client'
import type { MessageKey } from '@/i18n/translate'

export interface SubEntry {
  id: string
  phone: string | null
  client_name: string | null
  profile_number: number | null
  pin: string | null
  renewal_date: string | null
  created_at: string
  accounts: {
    id: string
    service_id: string
    email: string
    password: string
    is_bad: boolean
    services: { name: string } | null
  } | null
}

interface ClientGroup {
  phone: string
  clientName: string | null
  subs: SubEntry[]
}

interface Props {
  rows: SubEntry[]
  userRole: UserRole
  serviceId?: string
}


export default function SuscripcionesView({ rows: initialRows, userRole, serviceId }: Props) {
  const t = useT()
  const canEditCredentials = userRole === 'admin' || userRole === 'mantenimiento'
  const [localRows, setLocalRows]                 = useState<SubEntry[]>(initialRows)
  const [filterExpiring, setFilterExpiring]       = useState(false)
  const [threshold, setThreshold]                 = useState(10)
  const [renewTarget, setRenewTarget]             = useState<ClientGroup | null>(null)
  const [deleteTarget, setDeleteTarget]           = useState<ClientGroup | null>(null)
  const [newRenewalDate, setNewRenewalDate]       = useState('')
  const [selectedToRenewal, setSelectedToRenewal] = useState<Set<string>>(new Set())
  const [selectedToDelete, setSelectedToDelete]   = useState<Set<string>>(new Set())
  const [saving, setSaving]                       = useState(false)
  const [error, setError]                         = useState<string | null>(null)
  const [whatsAppTarget, setWhatsAppTarget]       = useState<ClientGroup | null>(null)
  const [selectedToWhatsApp, setSelectedToWhatsApp] = useState<Set<string>>(new Set())
  const [whatsAppMsgType, setWhatsAppMsgType]     = useState<'vence_manana' | 'por_vencer'>('vence_manana')
  const [whatsAppStep, setWhatsAppStep]           = useState<null | 'options' | 'vencimiento' | 'credenciales'>(null)
  const [whatsAppCredType, setWhatsAppCredType]   = useState<'bienvenida' | 'actualizacion' | null>(null)
  const [selectedCredSub, setSelectedCredSub]     = useState<string | null>(null)
  const [filterPhone, setFilterPhone]             = useState('')
  const [showNueva, setShowNueva]                 = useState(false)
  const [hoveredPhone, setHoveredPhone]           = useState<string | null>(null)
  const hydrated = useHydrated()
  const [phoneEditError, setPhoneEditError]       = useState<{ key: string; msg: MessageKey } | null>(null)

  const refetch = useCallback(async () => {
    const supabase = createClient()
    let q = supabase
      .from('subscriptions')
      .select('id, phone, client_name, profile_number, pin, renewal_date, created_at, accounts!inner(id, service_id, email, password, is_bad, services(name))')
      .not('phone', 'is', null)
      .order('created_at', { ascending: true })
    if (serviceId) q = (q as typeof q).eq('accounts.service_id', serviceId)
    const { data } = await q
    if (data) setLocalRows(data as unknown as SubEntry[])
  }, [serviceId])

  useEffect(() => {
    const supabase = createClient()
    let channel: ReturnType<typeof supabase.channel> | null = null

    async function setup() {
      const { data: { session } } = await supabase.auth.getSession()
      if (!session) return
      channel = supabase
        .channel(`suscripciones-${serviceId || 'global'}`)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'subscriptions' }, refetch)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'accounts' }, refetch)
        .subscribe((status, err) => {
          if (err) console.error('[Realtime/clientes] error:', status, err)
        })
    }

    setup()
    return () => { if (channel) supabase.removeChannel(channel) }
  }, [serviceId, refetch])

  const clientGroups = useMemo(() => {
    const base = filterExpiring
      ? localRows.filter(r => r.renewal_date && calcDays(r.renewal_date) <= threshold)
      : localRows
    const map = new Map<string, ClientGroup>()
    for (const row of base) {
      const key = row.phone ?? t('(sin teléfono)')
      if (!map.has(key)) map.set(key, { phone: key, clientName: row.client_name, subs: [] })
      map.get(key)!.subs.push(row)
    }
    const allGroups = Array.from(map.values())
    const q = filterPhone.trim().toLowerCase()
    return q ? allGroups.filter(g => g.phone.toLowerCase().includes(q)) : allGroups
  }, [localRows, filterExpiring, threshold, filterPhone, t])

  const totalSubs = clientGroups.reduce((sum, g) => sum + g.subs.length, 0)

  async function handleRenew() {
    if (!renewTarget) return
    if (!selectedToRenewal || selectedToRenewal.size === 0) { setError(t('Selecciona al menos 1 servicio a renovar')); return }
    if (!newRenewalDate) { setError(t('Selecciona una fecha')); return }
    setSaving(true)
    setError(null)
    const supabase = createClient()
    const ids = Array.from(selectedToRenewal)
    const { error: dbError } = await supabase
      .from('subscriptions')
      .update({ renewal_date: newRenewalDate })
      .in('id', ids)
    setSaving(false)
    if (dbError) { setError(dbError.message); return }
    setLocalRows(prev => prev.map(r => ids.includes(r.id) ? { ...r, renewal_date: newRenewalDate } : r))
    logChanges(renewTarget.subs
      .filter(s => ids.includes(s.id))
      .map(s => ({
        subscriptionId: s.id,
        serviceName:    s.accounts?.services?.name ?? '',
        fieldLabel:     'F. Renovación',
        oldValue:       s.renewal_date,
        newValue:       newRenewalDate,
      }))
    )
    setRenewTarget(null)
  }

  function openDeleteModal(group: ClientGroup) {
    setDeleteTarget(group)
    setSelectedToDelete(new Set(group.subs.map(s => s.id)))
    setError(null)
  }

  async function handleClientNameBlur(sub: SubEntry, newName: string) {
    const trimmed = newName.trim() || null
    if (trimmed === sub.client_name) return
    setLocalRows(prev => prev.map(r => r.id === sub.id ? { ...r, client_name: trimmed } : r))
    const supabase = createClient()
    await supabase.from('subscriptions').update({ client_name: trimmed }).eq('id', sub.id)
    logChanges([{ subscriptionId: sub.id, serviceName: sub.accounts?.services?.name ?? '', fieldLabel: 'Cliente', oldValue: sub.client_name, newValue: trimmed }])
  }

  async function handlePasswordBlur(sub: SubEntry, newPassword: string) {
    const trimmed = newPassword.trim()
    if (!trimmed || trimmed === sub.accounts?.password || !sub.accounts?.id) return
    setLocalRows(prev => prev.map(r =>
      r.id === sub.id && r.accounts ? { ...r, accounts: { ...r.accounts, password: trimmed } } : r
    ))
    const supabase = createClient()
    await supabase.from('accounts').update({ password: trimmed }).eq('id', sub.accounts.id)
    logChanges([{ subscriptionId: sub.id, serviceName: sub.accounts.services?.name ?? '', fieldLabel: 'Contraseña', oldValue: sub.accounts.password, newValue: trimmed }])
  }

  async function handlePinBlur(sub: SubEntry, newPin: string) {
    const trimmed = newPin.trim() || null
    if (trimmed === sub.pin) return
    setLocalRows(prev => prev.map(r => r.id === sub.id ? { ...r, pin: trimmed } : r))
    const supabase = createClient()
    await supabase.from('subscriptions').update({ pin: trimmed }).eq('id', sub.id)
    logChanges([{ subscriptionId: sub.id, serviceName: sub.accounts?.services?.name ?? '', fieldLabel: 'PIN', oldValue: sub.pin, newValue: trimmed }])
  }

  async function handlePhoneBlur(group: ClientGroup, newPhone: string) {
    const trimmed = newPhone.trim()
    const err = !trimmed ? 'El teléfono no puede estar vacío' : validatePhone(trimmed)
    if (err) { setPhoneEditError({ key: group.phone, msg: err }); return }
    setPhoneEditError(null)
    if (trimmed === group.phone) return
    const ids = group.subs.map(s => s.id)
    setLocalRows(prev => prev.map(r => ids.includes(r.id) ? { ...r, phone: trimmed } : r))
    const supabase = createClient()
    await supabase.from('subscriptions').update({ phone: trimmed }).in('id', ids)
    logChanges(group.subs.map(s => ({ subscriptionId: s.id, serviceName: s.accounts?.services?.name ?? '', fieldLabel: 'Teléfono', oldValue: group.phone, newValue: trimmed })))
  }

  async function handleDelete() {
    if (!deleteTarget || selectedToDelete.size === 0) return
    setSaving(true)
    setError(null)
    const ids = Array.from(selectedToDelete)
    const deleted = deleteTarget.subs.filter(s => ids.includes(s.id))
    const res = await fetch('/api/subscriptions', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ids }),
    })
    const data = await res.json()
    setSaving(false)
    if (!data.ok) { setError(data.error ? t(data.error as MessageKey) : t('Error al eliminar')); return }
    logChanges(deleted.map(s => ({
      serviceName:   s.accounts?.services?.name ?? '',
      fieldLabel:    'Perfil eliminado',
      oldValue:      s.accounts?.email ?? null,
      newValue:      null,
      changeType:    'delete' as const,
      accountEmail:  s.accounts?.email ?? null,
      clientPhone:   s.phone,
      profileNumber: s.profile_number,
    })))
    setLocalRows(prev => prev.filter(r => !ids.includes(r.id)))
    setDeleteTarget(null)
  }

  function openWhatsAppOptions(group: ClientGroup) {
    setWhatsAppTarget(group)
    setWhatsAppStep('options')
    setSelectedToWhatsApp(new Set())
    setWhatsAppMsgType('vence_manana')
    setWhatsAppCredType(null)
    setSelectedCredSub(null)
    setError(null)
  }

  function buildCredMessage(type: 'bienvenida' | 'actualizacion', sub: SubEntry): string {
    const servicio = sub.accounts?.services?.name ?? '—'
    const correo   = sub.accounts?.email ?? ''
    const clave    = sub.accounts?.password ?? ''
    const perfil   = sub.profile_number != null ? String(sub.profile_number) : ''
    const pin      = sub.pin ?? ''
    const fecha    = sub.renewal_date
      ? (() => { const [y,m,d] = sub.renewal_date!.split('-'); return `${d}-${m}-${y}` })()
      : ''

    if (type === 'bienvenida') {
      return [
        t('Tu cuenta *{service}* está activa ✅', { service: servicio }),
        `✉: ${correo}`,
        `🔐: ${clave}`,
        '',
        ...(fecha ? [t('📅: F. VENCIMIENTO: *{date}*', { date: fecha })] : []),
        '',
        t('*_Disfruta tu compra_*'),
      ].join('\n')
    } else {
      return [
        t('Hola! Informarte que hemos actualizado tu cuenta *{service}* debido a algunos inconvenientes por los que pasa la plataforma', { service: servicio }),
        t('_Por favor usa la siguiente:_ ⤵️'),
        `✉: ${correo}`,
        `🔐: ${clave}`,
        ...(perfil ? [`👤: ${perfil}`] : []),
        ...(pin    ? [`🔑: ${pin}`]    : []),
        t('_Disculpa los inconvenientes que te pueda causar, gracias_'),
      ].join('\n')
    }
  }

  function handleSendCred() {
    if (!whatsAppTarget || !whatsAppCredType) return
    const sub = whatsAppTarget.subs.find(s => s.id === selectedCredSub)
      ?? (whatsAppTarget.subs.length === 1 ? whatsAppTarget.subs[0] : null)
    if (!sub) { setError(t('Selecciona un servicio')); return }
    const phone = whatsAppTarget.phone.replace(/\D/g, '')
    const text  = buildCredMessage(whatsAppCredType, sub)
    window.open(`https://api.whatsapp.com/send?phone=${phone}&text=${encodeURIComponent(text)}`, '_blank')
    setWhatsAppTarget(null)
    setWhatsAppStep(null)
  }

  function handleSendWhatsApp() {
    if (!whatsAppTarget) return
    if (selectedToWhatsApp.size === 0) { setError(t('Selecciona al menos 1 servicio')); return }

    const nombre = whatsAppTarget.clientName ?? ''
    const phone  = whatsAppTarget.phone.replace(/\D/g, '')
    const subs   = whatsAppTarget.subs.filter(s => selectedToWhatsApp.has(s.id))

    const lines: string[] = []

    if (whatsAppMsgType === 'vence_manana') {
      lines.push(t('*¡Hola{name}!* 👋🏼', { name: nombre ? ` ${nombre}` : '' }))
      lines.push('')
      lines.push(t('Tus suscripciones vencen *MAÑANA*:'))
      for (const sub of subs) {
        const fecha = sub.renewal_date
          ? (() => { const [y,m,d] = sub.renewal_date!.split('-'); return `${d}-${m}-${y}` })()
          : '—'
        const dias  = sub.renewal_date ? calcDays(sub.renewal_date) : null
        const label = dias !== null ? t(dias === 1 ? '{count} día' : '{count} días', { count: dias }) : ''
        lines.push(`📺 *${sub.accounts?.services?.name ?? '—'}* — 📅 ${fecha}${label ? ` (${label})` : ''}`)
      }
      lines.push('')
      lines.push(t('_Realiza el pago *antes o el día del vencimiento* para renovar_'))
    } else {
      lines.push(t('*¡Hola{name}!* 🙋🏽‍♂️', { name: nombre ? ` ${nombre}` : '' }))
      lines.push('')
      lines.push(t('🚀 Tus suscripciones están *a punto de vencer*:'))
      for (const sub of subs) {
        const fecha = sub.renewal_date
          ? (() => { const [y,m,d] = sub.renewal_date!.split('-'); return `${d}-${m}-${y}` })()
          : '—'
        const dias  = sub.renewal_date ? calcDays(sub.renewal_date) : null
        const label = dias !== null ? t(dias === 1 ? '{count} día' : '{count} días', { count: dias }) : ''
        lines.push(`📺 *${sub.accounts?.services?.name ?? '—'}* — 📅 ${fecha}${label ? ` (${label})` : ''}`)
      }
      lines.push('')
      lines.push(t('🕒 *ESTÁN A PUNTO DE FINALIZAR*'))
      lines.push('')
      lines.push(t('_¡AVISANOS SI DESEAS RENOVAR!_'))
    }

    const text = lines.join('\n')
    window.open(`https://api.whatsapp.com/send?phone=${phone}&text=${encodeURIComponent(text)}`, '_blank')
    setWhatsAppTarget(null)
    setWhatsAppStep(null)
  }

  return (
    <div className="flex flex-col gap-4 flex-1 min-h-0">

      {/* Filtros */}
      <div className="flex flex-wrap items-center gap-3 bg-gray-900 border border-gray-800 rounded-xl px-4 py-3">
        <div className="flex gap-1 bg-gray-800 rounded-lg p-1">
          <button
            onClick={() => setFilterExpiring(false)}
            className={`px-3 py-1 text-sm rounded-md transition-colors ${!filterExpiring ? 'bg-gray-600 text-white' : 'text-gray-400 hover:text-white'}`}
          >
            {t('Todas')}
          </button>
          <button
            onClick={() => setFilterExpiring(true)}
            className={`px-3 py-1 text-sm rounded-md transition-colors ${filterExpiring ? 'bg-orange-600 text-white' : 'text-gray-400 hover:text-white'}`}
          >
            {t('Por vencer')}
          </button>
        </div>

        {filterExpiring && (
          <>
            <span className="text-gray-400 text-sm">{t('próximos')}</span>
            <input
              type="number"
              min={0}
              value={threshold}
              onChange={e => setThreshold(Math.max(0, parseInt(e.target.value) || 0))}
              className="w-16 bg-gray-800 text-white border border-gray-700 rounded-md px-2 py-1 text-sm outline-none focus:ring-2 focus:ring-blue-500 text-center"
            />
            <span className="text-gray-400 text-sm">{t('días')}</span>
          </>
        )}

        <input
          type="text"
          placeholder={t('Buscar por teléfono…')}
          value={filterPhone}
          onChange={e => setFilterPhone(e.target.value)}
          className="bg-gray-800 text-white border border-gray-700 rounded-md px-3 py-1 text-sm outline-none focus:ring-2 focus:ring-blue-500 w-44 placeholder-gray-500"
        />
        {filterPhone && (
          <button
            onClick={() => setFilterPhone('')}
            className="text-xs text-gray-500 hover:text-gray-300 transition-colors"
          >
            {t('Limpiar')}
          </button>
        )}

        <div className="ml-auto flex items-center gap-3">
          <button
            onClick={() => setShowNueva(true)}
            className="bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium px-4 py-1.5 rounded-lg transition-colors"
          >
            {t('+ Nueva suscripción')}
          </button>
          <span className="text-gray-500 text-sm">
            {clientGroups.length} {' '}{t(clientGroups.length === 1 ? 'cliente' : 'clientes')} · {totalSubs} {' '}{t(totalSubs === 1 ? 'suscripción' : 'suscripciones')}
          </span>
        </div>
      </div>

      {/* Tabla */}
      <div className="flex-1 overflow-auto rounded-xl border border-gray-800">
        <table className="w-full text-sm text-left">
          <thead className="text-gray-400 text-xs uppercase bg-gray-900 sticky top-0 border-b border-gray-800">
            <tr>
              <th className="px-4 py-3">{t('Teléfono')}</th>
              {!serviceId && <th className="px-4 py-3">{t('Servicio')}</th>}
              <th className="px-4 py-3">{t('Cliente')}</th>
              <th className="px-4 py-3">{t('Correo')}</th>
              <th className="px-4 py-3">{t('Contraseña')}</th>
              <th className="px-4 py-3">{t('Perfil')}</th>
              <th className="px-4 py-3">{t('PIN')}</th>
              <th className="px-4 py-3">{t('D. Restantes')}</th>
              <th className="px-4 py-3">{t('F. Renovación')}</th>
              <th className="px-4 py-3">{t('Acciones')}</th>
            </tr>
          </thead>
          <tbody>
            {clientGroups.length === 0 ? (
              <tr>
                <td colSpan={serviceId ? 9 : 10} className="px-4 py-10 text-center text-gray-500">{t('Sin resultados')}</td>
              </tr>
            ) : clientGroups.map(group =>
              group.subs.map((sub, i) => {
                const days    = daysCell(hydrated && sub.renewal_date ? calcDays(sub.renewal_date) : null)
                const isFirst = i === 0
                const isBad   = sub.accounts?.is_bad ?? false
                return (
                  <tr
                    key={sub.id}
                    onMouseEnter={() => setHoveredPhone(group.phone)}
                    onMouseLeave={() => setHoveredPhone(null)}
                    className={`border-t border-gray-800 transition-colors ${
                      isBad
                        ? hoveredPhone === group.phone ? 'bg-red-950/30' : 'bg-red-950/20'
                        : hoveredPhone === group.phone ? 'bg-gray-800/30' : ''
                    }`}
                  >
                    {isFirst && (
                      <td rowSpan={group.subs.length} className="px-4 py-2.5 align-top border-r border-gray-800/50">
                        <div className="flex flex-col gap-0.5">
                          <input
                            type="tel"
                            defaultValue={group.phone}
                            onFocus={() => setPhoneEditError(null)}
                            onBlur={e => handlePhoneBlur(group, e.target.value)}
                            className={`bg-transparent text-gray-200 font-medium text-sm w-36 outline-none focus:bg-gray-800 focus:ring-1 rounded px-1 py-0.5 ${
                              phoneEditError?.key === group.phone
                                ? 'ring-1 ring-red-500'
                                : 'focus:ring-gray-600'
                            }`}
                          />
                          {phoneEditError?.key === group.phone && (
                            <span className="text-red-400 text-xs px-1">{t(phoneEditError.msg)}</span>
                          )}
                        </div>
                      </td>
                    )}
                    {!serviceId && (
                      <td className={`px-4 py-2.5 capitalize ${isBad ? 'text-red-500' : 'text-gray-300'}`}>
                        {sub.accounts?.services?.name ?? '—'}
                      </td>
                    )}
                    <td className="px-4 py-2.5">
                      <input
                        type="text"
                        defaultValue={sub.client_name ?? ''}
                        onBlur={e => handleClientNameBlur(sub, e.target.value)}
                        placeholder="—"
                        className="bg-transparent text-gray-300 text-sm w-28 outline-none focus:bg-gray-800 focus:ring-1 focus:ring-gray-600 rounded px-1 py-0.5 placeholder-gray-600"
                      />
                    </td>
                    <td className={`px-4 py-2.5 font-mono text-xs ${isBad ? 'text-red-400 line-through' : 'text-gray-200'}`}>{sub.accounts?.email ?? '—'}</td>
                    <td className={`px-4 py-2.5 font-mono text-xs ${isBad ? 'text-red-400 line-through' : 'text-gray-300'}`}>
                      {canEditCredentials ? (
                        <input
                          type="text"
                          defaultValue={sub.accounts?.password ?? ''}
                          onBlur={e => handlePasswordBlur(sub, e.target.value)}
                          placeholder="—"
                          className="bg-transparent font-mono text-xs text-gray-300 w-28 outline-none focus:bg-gray-800 focus:ring-1 focus:ring-gray-600 rounded px-1 py-0.5 placeholder-gray-600"
                        />
                      ) : (sub.accounts?.password ?? '—')}
                    </td>
                    <td className="px-4 py-2.5 text-gray-300">{sub.profile_number ?? '—'}</td>
                    <td className="px-4 py-2.5 text-gray-300">
                      {canEditCredentials ? (
                        <input
                          type="text"
                          defaultValue={sub.pin ?? ''}
                          onBlur={e => handlePinBlur(sub, e.target.value)}
                          placeholder="—"
                          className="bg-transparent text-sm text-gray-300 w-16 outline-none focus:bg-gray-800 focus:ring-1 focus:ring-gray-600 rounded px-1 py-0.5 placeholder-gray-600"
                        />
                      ) : (sub.pin ?? '—')}
                    </td>
                    <td className={`px-4 py-2.5 ${days.cls}`}>{days.label}</td>
                    <td className="px-4 py-2.5 text-gray-300">{formatDate(sub.renewal_date)}</td>
                    {isFirst && (
                      <td rowSpan={group.subs.length} className="px-4 py-2.5 align-top">
                        <div className="flex flex-col gap-2 pt-0.5">
                          <button
                            onClick={() => { setRenewTarget(group); setSelectedToRenewal(new Set()); setNewRenewalDate(''); setError(null) }}
                            className="bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium px-3 py-1.5 rounded-lg transition-colors whitespace-nowrap"
                          >
                            {t('Renovar')}
                          </button>
                          <button
                            onClick={() => openWhatsAppOptions(group)}
                            className="bg-green-900/40 hover:bg-green-900/70 text-green-400 text-xs font-medium px-3 py-1.5 rounded-lg transition-colors whitespace-nowrap"
                          >
                            {t('WhatsApp')}
                          </button>
                          <button
                            onClick={() => openDeleteModal(group)}
                            className="bg-red-900/40 hover:bg-red-900/70 text-red-400 text-xs font-medium px-3 py-1.5 rounded-lg transition-colors whitespace-nowrap"
                          >
                            {t('Borrar perfil')}
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Modal Renovar */}
      {renewTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60">
          <div className="bg-gray-900 border border-gray-700 rounded-2xl p-6 w-80 flex flex-col gap-5 shadow-xl">
            <h2 className="text-white font-semibold text-lg">{t('Renovar')}</h2>
            <p className="text-gray-400 text-sm">
              {t('Se actualizará la fecha de renovación de')}{' '}
              <span className="text-white">{renewTarget.subs.length} {' '}{t(renewTarget.subs.length === 1 ? 'suscripción' : 'suscripciones')}</span>{' '}
              {t('del cliente')}{' '} <span className="text-white">{renewTarget.phone}</span>.
            </p>
            <div className="flex flex-col gap-1.5">
              <label className="flex items-center gap-3 px-1 py-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={renewTarget.subs.length > 0 && renewTarget.subs.every(s => selectedToRenewal.has(s.id))}
                  onChange={() => {
                    const allSelected = renewTarget.subs.every(s => selectedToRenewal.has(s.id))
                    setSelectedToRenewal(allSelected ? new Set() : new Set(renewTarget.subs.map(s => s.id)))
                  }}
                  className="accent-blue-500 w-4 h-4 shrink-0"
                />
                <span className="text-gray-400 text-xs uppercase tracking-wide">{t('Seleccionar todo')}</span>
              </label>
              {renewTarget.subs.map(sub => (
                <label
                  key={sub.id}
                  className="flex items-center gap-3 p-2.5 bg-gray-800 rounded-lg cursor-pointer hover:bg-gray-700 transition-colors"
                >
                  <input
                    type="checkbox"
                    checked={selectedToRenewal.has(sub.id)}
                    onChange={() => setSelectedToRenewal(prev => {
                      const n = new Set(prev)
                      n.has(sub.id) ? n.delete(sub.id) : n.add(sub.id)
                      return n
                    })}
                    className="accent-blue-500 w-4 h-4 shrink-0"
                  />
                  <div className="flex flex-col min-w-0">
                    <span className="text-white text-sm">
                      {sub.accounts?.services?.name ?? '—'}
                      {sub.client_name && <span className="text-gray-400"> — {sub.client_name}</span>}
                    </span>
                    <span className="text-gray-400 text-xs">
                      {t('Perfil')}{' '} {sub.profile_number ?? '—'} {' '}{t('· Vence')}{' '} {formatDate(sub.renewal_date)}
                    </span>
                  </div>
                </label>
              ))}
              <label className="text-gray-300 text-sm mt-1">{t('Nueva fecha de renovación')}</label>
              <input
                type="date"
                value={newRenewalDate}
                onChange={e => setNewRenewalDate(e.target.value)}
                className="bg-gray-800 text-white border border-gray-700 rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-blue-500 scheme-dark"
              />
            </div>
            {error && <p className="text-red-400 text-sm">{error}</p>}
            <div className="flex gap-3 justify-end">
              <button onClick={() => setRenewTarget(null)} className="text-gray-400 hover:text-white text-sm px-4 py-2 rounded-lg transition-colors">
                {t('Cancelar')}
              </button>
              <button
                onClick={handleRenew}
                disabled={saving || !newRenewalDate}
                className="bg-blue-600 hover:bg-blue-500 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-medium px-4 py-2 rounded-lg transition-colors"
              >
                {saving ? t('Guardando…') : t('Confirmar')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal WhatsApp */}
      {whatsAppTarget && whatsAppStep && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60">
          <div className="bg-gray-900 border border-gray-700 rounded-2xl p-6 w-96 flex flex-col gap-5 shadow-xl">

            {/* Header */}
            <div>
              <h2 className="text-white font-semibold text-lg">{t('Enviar WhatsApp')}</h2>
              <p className="text-gray-400 text-sm mt-0.5">
                {whatsAppTarget.phone}
                {whatsAppTarget.clientName && (
                  <span className="text-gray-300"> · {whatsAppTarget.clientName}</span>
                )}
              </p>
            </div>

            {/* Step: Opciones */}
            {whatsAppStep === 'options' && (
              <div className="flex flex-col gap-2">
                <button
                  onClick={() => { setWhatsAppStep('credenciales'); setWhatsAppCredType('bienvenida'); setSelectedCredSub(whatsAppTarget.subs.length === 1 ? whatsAppTarget.subs[0].id : null) }}
                  className="flex items-center gap-3 w-full p-3 bg-gray-800 hover:bg-gray-700 text-white rounded-xl transition-colors text-left"
                >
                  <span className="text-xl">✉️</span>
                  <div>
                    <p className="text-sm font-medium">{t('Bienvenida')}</p>
                    <p className="text-xs text-gray-400">{t('Credenciales de acceso')}</p>
                  </div>
                </button>
                <button
                  onClick={() => { setWhatsAppStep('credenciales'); setWhatsAppCredType('actualizacion'); setSelectedCredSub(whatsAppTarget.subs.length === 1 ? whatsAppTarget.subs[0].id : null) }}
                  className="flex items-center gap-3 w-full p-3 bg-gray-800 hover:bg-gray-700 text-white rounded-xl transition-colors text-left"
                >
                  <span className="text-xl">🔄</span>
                  <div>
                    <p className="text-sm font-medium">{t('Actualización')}</p>
                    <p className="text-xs text-gray-400">{t('Notifica cambios en la cuenta')}</p>
                  </div>
                </button>
                <button
                  onClick={() => { setWhatsAppStep('vencimiento'); setSelectedToWhatsApp(new Set()) }}
                  className="flex items-center gap-3 w-full p-3 bg-gray-800 hover:bg-gray-700 text-white rounded-xl transition-colors text-left"
                >
                  <span className="text-xl">📅</span>
                  <div>
                    <p className="text-sm font-medium">{t('Vencimiento')}</p>
                    <p className="text-xs text-gray-400">{t('Aviso de próximo vencimiento')}</p>
                  </div>
                </button>
              </div>
            )}

            {/* Step: Credenciales (bienvenida / actualizacion) */}
            {whatsAppStep === 'credenciales' && (
              whatsAppTarget.subs.length > 1 ? (
                <div className="flex flex-col gap-1.5">
                  <p className="text-gray-400 text-xs uppercase tracking-wide">{t('Selecciona el servicio')}</p>
                  {whatsAppTarget.subs.map(sub => (
                    <label
                      key={sub.id}
                      className="flex items-center gap-3 p-2.5 bg-gray-800 rounded-lg cursor-pointer hover:bg-gray-700 transition-colors"
                    >
                      <input
                        type="radio"
                        name="cred-sub"
                        checked={selectedCredSub === sub.id}
                        onChange={() => setSelectedCredSub(sub.id)}
                        className="accent-green-500 w-4 h-4 shrink-0"
                      />
                      <div className="flex flex-col min-w-0">
                        <span className="text-white text-sm">
                          {sub.accounts?.services?.name ?? '—'}
                          {sub.client_name && <span className="text-gray-400"> — {sub.client_name}</span>}
                        </span>
                        <span className="text-gray-400 text-xs">
                          {sub.accounts?.email ?? ''} {' '}{t('· Perfil')}{' '} {sub.profile_number ?? '—'}
                        </span>
                      </div>
                    </label>
                  ))}
                </div>
              ) : (
                <p className="text-gray-400 text-sm">
                  {t('Servicio:')}{' '} <span className="text-white">{whatsAppTarget.subs[0]?.accounts?.services?.name ?? '—'}</span>
                  {whatsAppTarget.subs[0]?.client_name && (
                    <span className="text-gray-400"> — {whatsAppTarget.subs[0].client_name}</span>
                  )}
                </p>
              )
            )}

            {/* Step: Vencimiento */}
            {whatsAppStep === 'vencimiento' && (
              <>
                <div className="flex gap-2">
                  <button
                    onClick={() => setWhatsAppMsgType('vence_manana')}
                    className={`flex-1 py-2 text-sm rounded-lg font-medium transition-colors ${whatsAppMsgType === 'vence_manana' ? 'bg-orange-600 text-white' : 'bg-gray-800 text-gray-400 hover:text-white'}`}
                  >
                    {t('📅 Vence mañana')}
                  </button>
                  <button
                    onClick={() => setWhatsAppMsgType('por_vencer')}
                    className={`flex-1 py-2 text-sm rounded-lg font-medium transition-colors ${whatsAppMsgType === 'por_vencer' ? 'bg-yellow-600 text-white' : 'bg-gray-800 text-gray-400 hover:text-white'}`}
                  >
                    {t('⏰ Por vencer')}
                  </button>
                </div>

                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between">
                    <p className="text-gray-400 text-xs uppercase tracking-wide">{t('Servicios a incluir')}</p>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={whatsAppTarget.subs.length > 0 && whatsAppTarget.subs.every(s => selectedToWhatsApp.has(s.id))}
                        onChange={() => {
                          const allSelected = whatsAppTarget.subs.every(s => selectedToWhatsApp.has(s.id))
                          setSelectedToWhatsApp(allSelected ? new Set() : new Set(whatsAppTarget.subs.map(s => s.id)))
                        }}
                        className="accent-green-500 w-4 h-4"
                      />
                      <span className="text-gray-400 text-xs">{t('Seleccionar todo')}</span>
                    </label>
                  </div>
                  {whatsAppTarget.subs.map(sub => {
                    const dias = sub.renewal_date ? calcDays(sub.renewal_date) : null
                    const dc   = daysCell(dias)
                    return (
                      <label
                        key={sub.id}
                        className="flex items-center gap-3 p-2.5 bg-gray-800 rounded-lg cursor-pointer hover:bg-gray-700 transition-colors"
                      >
                        <input
                          type="checkbox"
                          checked={selectedToWhatsApp.has(sub.id)}
                          onChange={() => setSelectedToWhatsApp(prev => {
                            const n = new Set(prev)
                            n.has(sub.id) ? n.delete(sub.id) : n.add(sub.id)
                            return n
                          })}
                          className="accent-green-500 w-4 h-4 shrink-0"
                        />
                        <div className="flex flex-col min-w-0 flex-1">
                          <span className="text-white text-sm">
                            {sub.accounts?.services?.name ?? '—'}
                            {sub.client_name && <span className="text-gray-400"> — {sub.client_name}</span>}
                          </span>
                          <div className="flex gap-2 text-xs">
                            <span className="text-gray-400">📅 {formatDate(sub.renewal_date)}</span>
                            <span className={dc.cls}>{dc.label} {' '}{t('días')}</span>
                          </div>
                        </div>
                      </label>
                    )
                  })}
                </div>
              </>
            )}

            {error && <p className="text-red-400 text-sm">{error}</p>}

            {/* Footer */}
            <div className="flex gap-3 justify-end">
              {whatsAppStep !== 'options' && (
                <button
                  onClick={() => { setWhatsAppStep('options'); setError(null) }}
                  className="text-gray-400 hover:text-white text-sm px-4 py-2 rounded-lg transition-colors"
                >
                  {t('← Volver')}
                </button>
              )}
              <button
                onClick={() => { setWhatsAppTarget(null); setWhatsAppStep(null); setError(null) }}
                className="text-gray-400 hover:text-white text-sm px-4 py-2 rounded-lg transition-colors"
              >
                {t('Cancelar')}
              </button>
              {whatsAppStep === 'vencimiento' && (
                <button
                  onClick={handleSendWhatsApp}
                  disabled={selectedToWhatsApp.size === 0}
                  className="bg-green-600 hover:bg-green-500 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-medium px-4 py-2 rounded-lg transition-colors"
                >
                  {t('Abrir WhatsApp')}
                </button>
              )}
              {whatsAppStep === 'credenciales' && (
                <button
                  onClick={handleSendCred}
                  disabled={!selectedCredSub && whatsAppTarget.subs.length > 1}
                  className="bg-green-600 hover:bg-green-500 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-medium px-4 py-2 rounded-lg transition-colors"
                >
                  {t('Abrir WhatsApp')}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal Nueva Suscripción */}
      {showNueva && (
        <NuevaSubscripcionModal
          onClose={() => setShowNueva(false)}
          onSuccess={refetch}
        />
      )}

      {/* Modal Borrar perfil */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60">
          <div className="bg-gray-900 border border-gray-700 rounded-2xl p-6 w-96 flex flex-col gap-5 shadow-xl">
            <h2 className="text-white font-semibold text-lg">{t('Borrar perfil')}</h2>
            <p className="text-gray-400 text-sm">
              {t('Selecciona los perfiles a borrar de')}{' '}
              <span className="text-white">{deleteTarget.phone}</span>:
            </p>
            <div className="flex flex-col gap-2">
              <label className="flex items-center gap-3 px-1 py-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={deleteTarget.subs.length > 0 && deleteTarget.subs.every(s => selectedToDelete.has(s.id))}
                  onChange={() => {
                    const allSelected = deleteTarget.subs.every(s => selectedToDelete.has(s.id))
                    setSelectedToDelete(allSelected ? new Set() : new Set(deleteTarget.subs.map(s => s.id)))
                  }}
                  className="accent-blue-500 w-4 h-4 shrink-0"
                />
                <span className="text-gray-400 text-xs uppercase tracking-wide">{t('Seleccionar todo')}</span>
              </label>
              {deleteTarget.subs.map(sub => (
                <label
                  key={sub.id}
                  className="flex items-center gap-3 p-2.5 bg-gray-800 rounded-lg cursor-pointer hover:bg-gray-700 transition-colors"
                >
                  <input
                    type="checkbox"
                    checked={selectedToDelete.has(sub.id)}
                    onChange={() => setSelectedToDelete(prev => {
                      const n = new Set(prev)
                      n.has(sub.id) ? n.delete(sub.id) : n.add(sub.id)
                      return n
                    })}
                    className="accent-blue-500 w-4 h-4 shrink-0"
                  />
                  <div className="flex flex-col min-w-0">
                    <span className="text-white text-sm">
                      {sub.accounts?.services?.name ?? '—'}
                      {sub.client_name && <span className="text-gray-400"> — {sub.client_name}</span>}
                    </span>
                    <span className="text-gray-400 text-xs">
                      {t('Perfil')}{' '} {sub.profile_number ?? '—'} {' '}{t('· Vence')}{' '} {formatDate(sub.renewal_date)}
                    </span>
                  </div>
                </label>
              ))}
            </div>
            {error && <p className="text-red-400 text-sm">{error}</p>}
            <div className="flex gap-3 justify-end">
              <button onClick={() => setDeleteTarget(null)} className="text-gray-400 hover:text-white text-sm px-4 py-2 rounded-lg transition-colors">
                {t('Cancelar')}
              </button>
              <button
                onClick={handleDelete}
                disabled={saving || selectedToDelete.size === 0}
                className="bg-red-600 hover:bg-red-500 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-medium px-4 py-2 rounded-lg transition-colors"
              >
                {saving ? t('Borrando…') : t(selectedToDelete.size === 1 ? 'Borrar perfil ({count})' : 'Borrar perfiles ({count})', { count: selectedToDelete.size })}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
