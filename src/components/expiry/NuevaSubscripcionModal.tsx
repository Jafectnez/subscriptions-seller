'use client'

import { useEffect, useRef, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { validatePhone } from '@/lib/strings'
import PhoneInput from '@/components/PhoneInput'
import { logChanges } from '@/lib/logChange'
import { useT } from '@/i18n/client'
import type { MessageKey } from '@/i18n/translate'

interface AvailableService {
  name: string
  count: number
}

interface SelectedSlot {
  serviceName: string
  subscriptionId: string
  email: string
  password: string
  profileNumber: number | null
  isVip: boolean
}

interface Props {
  onClose: () => void
  onSuccess: () => void
}

export default function NuevaSubscripcionModal({ onClose, onSuccess }: Props) {
  const t = useT()
  const [phone, setPhone]                       = useState('')
  const [clientName, setClientName]             = useState('')
  const [availableServices, setAvailableServices] = useState<AvailableService[]>([])
  const [loadingServices, setLoadingServices]   = useState(true)
  const [selectedSlots, setSelectedSlots]       = useState<SelectedSlot[]>([])
  const [showPicker, setShowPicker]             = useState(false)
  const [pickingService, setPickingService]     = useState<string | null>(null)
  const [pickError, setPickError]               = useState<string | null>(null)
  const [saving, setSaving]                     = useState(false)
  const [error, setError]                       = useState<string | null>(null)
  const [phoneError, setPhoneError]             = useState<MessageKey | null>(null)
  const [vipPick, setVipPick]                   = useState(false)
  const lockedIdsRef                            = useRef<string[]>([])

  /* ─── Libera todos los locks al desmontar (cancel/confirm) o al cerrar/recargar la pestaña ─── */
  useEffect(() => {
    function releaseLocks() {
      if (lockedIdsRef.current.length === 0) return
      fetch('/api/subscriptions/lock', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids: lockedIdsRef.current }),
        keepalive: true,
      })
    }
    window.addEventListener('beforeunload', releaseLocks)
    return () => {
      window.removeEventListener('beforeunload', releaseLocks)
      releaseLocks()
    }
  }, [])

  /* ─── Conteo en tiempo real: se actualiza con cada cambio en subscriptions ─── */
  useEffect(() => {
    const supabase = createClient()

    async function fetchCounts() {
      const now = new Date().toISOString()
      const [{ data: allSlots }, { data: lockedSlots }] = await Promise.all([
        supabase
          .from('subscriptions_view')
          .select('id, service_name')
          .is('phone', null)
          .eq('is_bad', false),
        supabase
          .from('subscriptions')
          .select('id')
          .not('locked_until', 'is', null)
          .gt('locked_until', now),
      ])
      setLoadingServices(false)
      if (!allSlots) return
      const lockedIds = new Set(lockedSlots?.map(s => s.id) ?? [])
      const counts = allSlots
        .filter(row => !lockedIds.has(row.id))
        .reduce<Record<string, number>>((acc, row) => {
          acc[row.service_name] = (acc[row.service_name] ?? 0) + 1
          return acc
        }, {})
      setAvailableServices(
        Object.entries(counts)
          .map(([name, count]) => ({ name, count }))
          .sort((a, b) => a.name.localeCompare(b.name))
      )
    }

    fetchCounts()

    const channel = supabase
      .channel('slot-availability')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'subscriptions' }, fetchCounts)
      .subscribe()

    return () => { supabase.removeChannel(channel) }
  }, [])

  /* ─── Servicios que aún se pueden elegir (mismo servicio N veces si hay slots) ─── */
  const pickableServices = availableServices

  /* ─── Elegir un servicio: reserva el perfil con lock en la DB ─── */
  async function handlePickService(serviceName: string) {
    setPickingService(serviceName)
    setPickError(null)

    const excludeIds = selectedSlots.map(s => s.subscriptionId)
    const supabase   = createClient()
    const isNetflix  = serviceName.toLowerCase() === 'netflix'

    // Para Netflix: filtrar cuentas VIP (1 perfil total) o corrientes (>1 perfil)
    let accountIdFilter: string[] | null = null
    if (isNetflix) {
      const { data: allSlots } = await supabase
        .from('subscriptions_view')
        .select('account_id')
        .eq('service_name', serviceName)
        .eq('is_bad', false)

      if (allSlots) {
        const countMap = new Map<string, number>()
        for (const row of allSlots) {
          countMap.set(row.account_id, (countMap.get(row.account_id) ?? 0) + 1)
        }
        accountIdFilter = [...countMap.entries()]
          .filter(([, c]) => vipPick ? c === 1 : c > 1)
          .map(([id]) => id)

        if (accountIdFilter.length === 0) {
          setPickingService(null)
          setPickError(t(vipPick ? 'Sin perfiles VIP disponibles para {service}' : 'Sin perfiles corrientes disponibles para {service}', { service: serviceName }))
          return
        }
      }
    }

    const res = await fetch('/api/subscriptions/lock', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ serviceName, excludeIds, accountIdFilter }),
    })

    setPickingService(null)

    if (!res.ok) {
      setPickError(t('Sin perfiles disponibles para {service}', { service: serviceName }))
      return
    }

    const { slot } = await res.json() as { slot: { id: string; email: string; password: string; profile_number: number | null } }

    lockedIdsRef.current = [...lockedIdsRef.current, slot.id]

    setSelectedSlots(prev => [
      ...prev,
      {
        serviceName,
        subscriptionId: slot.id,
        email:          slot.email,
        password:       slot.password,
        profileNumber:  slot.profile_number,
        isVip:          isNetflix && vipPick,
      },
    ])

    // Descontar del contador local
    setAvailableServices(prev =>
      prev
        .map(s => s.name === serviceName ? { ...s, count: s.count - 1 } : s)
        .filter(s => s.count > 0)
    )

    setShowPicker(false)
  }

  /* ─── Quitar un servicio ya agregado ─── */
  function removeSlot(id: string) {
    const slot = selectedSlots.find(s => s.subscriptionId === id)
    if (!slot) return

    // Liberar el lock inmediatamente
    lockedIdsRef.current = lockedIdsRef.current.filter(lid => lid !== id)
    fetch('/api/subscriptions/lock', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ids: [id] }),
    })

    setSelectedSlots(prev => prev.filter(s => s.subscriptionId !== id))
    // Restaurar contador
    setAvailableServices(prev => {
      const existing = prev.find(s => s.name === slot.serviceName)
      return existing
        ? prev.map(s => s.name === slot.serviceName ? { ...s, count: s.count + 1 } : s)
        : [...prev, { name: slot.serviceName, count: 1 }].sort((a, b) => a.name.localeCompare(b.name))
    })
  }

  /* ─── Confirmar ─── */
  async function handleConfirm() {
    if (!phone.trim())            { setPhoneError('El teléfono es obligatorio'); return }
    const phoneErr = validatePhone(phone)
    if (phoneErr)                 { setPhoneError(phoneErr); return }
    if (selectedSlots.length === 0) { setError(t('Agrega al menos un servicio')); return }
    setSaving(true)
    setError(null)

    const supabase = createClient()
    const ids = selectedSlots.map(s => s.subscriptionId)

    // Re-validar disponibilidad: el lock pudo haber expirado si el modal estuvo
    // abierto demasiado tiempo y otro usuario tomó el mismo perfil.
    const { data: takenRows } = await supabase
      .from('subscriptions')
      .select('id')
      .in('id', ids)
      .not('phone', 'is', null)

    if (takenRows && takenRows.length > 0) {
      const takenIds   = new Set(takenRows.map(s => s.id))
      const takenSlots = selectedSlots.filter(s => takenIds.has(s.subscriptionId))
      const names      = takenSlots.map(s => s.serviceName)

      setSelectedSlots(prev => prev.filter(s => !takenIds.has(s.subscriptionId)))
      lockedIdsRef.current = lockedIdsRef.current.filter(id => !takenIds.has(id))
      setAvailableServices(prev => {
        let updated = [...prev]
        for (const slot of takenSlots) {
          const existing = updated.find(s => s.name === slot.serviceName)
          updated = existing
            ? updated.map(s => s.name === slot.serviceName ? { ...s, count: s.count + 1 } : s)
            : [...updated, { name: slot.serviceName, count: 1 }].sort((a, b) => a.name.localeCompare(b.name))
        }
        return updated
      })

      setSaving(false)
      setError(
        t(names.length === 1
          ? '{names} ya fue asignado a otro cliente. Volvé a elegir ese perfil.'
          : '{names} ya fueron asignados a otro cliente. Volvé a elegir esos perfiles.', { names: names.join(', ') })
      )
      return
    }

    const { error: dbError } = await supabase
      .from('subscriptions')
      .update({ phone: phone.trim(), client_name: clientName.trim() || null })
      .in('id', ids)

    setSaving(false)
    if (dbError) { setError(dbError.message); return }
    lockedIdsRef.current = []
    logChanges(selectedSlots.map(slot => ({
      subscriptionId: slot.subscriptionId,
      serviceName:    slot.serviceName,
      fieldLabel:     'Suscripción creada',
      newValue:       phone.trim(),
      changeType:     'create' as const,
      accountEmail:   slot.email,
      clientPhone:    phone.trim(),
      profileNumber:  slot.profileNumber,
    })))
    onSuccess()
    onClose()
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60">
      <div className="bg-gray-900 border border-gray-700 rounded-2xl p-6 w-130 max-h-[85vh] overflow-y-auto flex flex-col gap-5 shadow-xl">

        {/* Header */}
        <div className="flex items-center justify-between">
          <h2 className="text-white font-semibold text-lg">{t('Nueva suscripción')}</h2>
          <button onClick={onClose} className="text-gray-500 hover:text-white text-2xl leading-none transition-colors">×</button>
        </div>

        {/* Datos del cliente */}
        <div className="flex flex-col gap-2.5">
          <div className="flex flex-col gap-1">
            <PhoneInput
              value={phone}
              onChange={v => { setPhone(v); setPhoneError(null) }}
              onBlur={() => setPhoneError(validatePhone(phone))}
              invalid={!!phoneError}
              placeholder="555 123-4567 *"
            />
            {phoneError && <p className="text-red-400 text-xs px-1">{t(phoneError)}</p>}
          </div>
          <input
            type="text"
            placeholder={t('Nombre del cliente')}
            value={clientName}
            onChange={e => setClientName(e.target.value)}
            className="bg-gray-800 text-white border border-gray-700 rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-blue-500 placeholder-gray-500"
          />
        </div>

        {/* Servicios seleccionados */}
        {selectedSlots.length > 0 && (
          <div className="flex flex-col gap-2">
            <p className="text-gray-400 text-xs uppercase tracking-wide">{t('Servicios asignados')}</p>
            {selectedSlots.map(slot => (
              <div
                key={slot.subscriptionId}
                className="bg-gray-800 border border-gray-700 rounded-xl p-3 flex items-start justify-between gap-3"
              >
                <div className="flex flex-col gap-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-white text-sm font-medium capitalize">{slot.serviceName}</span>
                    {slot.isVip && (
                      <span className="text-yellow-400 text-xs font-semibold bg-yellow-400/10 px-1.5 py-0.5 rounded">{t('VIP')}</span>
                    )}
                  </div>
                  <span className="text-gray-300 text-xs font-mono">{slot.email}</span>
                  <div className="flex flex-wrap gap-3 text-xs text-gray-400 font-mono">
                    <span>🔐 {slot.password}</span>
                    {slot.profileNumber != null && (
                      <span>{t('👤 Perfil')}{' '} {slot.profileNumber}</span>
                    )}
                  </div>
                </div>
                <button
                  onClick={() => removeSlot(slot.subscriptionId)}
                  className="text-gray-600 hover:text-red-400 transition-colors text-xl leading-none shrink-0"
                  title={t('Quitar')}
                >
                  ×
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Picker de servicio */}
        {showPicker ? (
          <div className="flex flex-col gap-2">
            <p className="text-gray-400 text-xs uppercase tracking-wide">{t('Elige un servicio')}</p>

            {loadingServices && (
              <p className="text-gray-500 text-sm">{t('Cargando…')}</p>
            )}

            {!loadingServices && pickableServices.length === 0 && (
              <p className="text-gray-500 text-sm">{t('Sin servicios disponibles')}</p>
            )}

            {pickableServices.map(s => {
              const loading    = pickingService === s.name
              const isNetflix  = s.name.toLowerCase() === 'netflix'
              const style =
                s.count > 5  ? 'text-green-300 bg-green-900/40'  :
                s.count >= 2 ? 'text-yellow-300 bg-yellow-900/40' :
                               'text-red-300 bg-red-900/40'
              return (
                <div key={s.name} className="flex flex-col gap-1">
                  <button
                    onClick={() => handlePickService(s.name)}
                    disabled={!!pickingService}
                    className="flex items-center justify-between bg-gray-800 hover:bg-gray-700 border border-gray-700 rounded-lg px-3 py-2.5 transition-colors disabled:opacity-60 disabled:cursor-wait text-left"
                  >
                    <span className="text-white text-sm capitalize">
                      {loading ? t('Buscando perfil…') : s.name}
                    </span>
                    <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${style}`}>
                      {s.count} {' '}{t('disponible')}{s.count !== 1 ? 's' : ''}
                    </span>
                  </button>
                  {isNetflix && (
                    <label className="flex items-center gap-2 pl-1 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={vipPick}
                        onChange={e => setVipPick(e.target.checked)}
                        className="accent-yellow-500 w-3.5 h-3.5"
                      />
                      <span className="text-xs text-gray-400">{t('Perfil VIP')}{' '} <span className="text-gray-500">{t('(cuenta exclusiva de 1 perfil)')}</span></span>
                    </label>
                  )}
                </div>
              )
            })}

            {pickError && (
              <p className="text-red-400 text-xs">{pickError}</p>
            )}

            <button
              onClick={() => { setShowPicker(false); setPickError(null) }}
              className="text-gray-500 hover:text-gray-300 text-xs text-left transition-colors mt-1"
            >
              {t('Cancelar')}
            </button>
          </div>
        ) : (
          <button
            onClick={() => { setShowPicker(true); setPickError(null) }}
            disabled={pickableServices.length === 0 && !loadingServices}
            className="flex items-center gap-1.5 text-sm text-blue-400 hover:text-blue-300 disabled:text-gray-600 disabled:cursor-not-allowed transition-colors self-start"
          >
            <span className="text-lg leading-none font-light">+</span>
            {t('Agregar servicio')}
          </button>
        )}

        {error && <p className="text-red-400 text-sm">{error}</p>}

        {/* Acciones */}
        <div className="flex gap-3 justify-end pt-1 border-t border-gray-800">
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-white text-sm px-4 py-2 rounded-lg transition-colors"
          >
            {t('Cancelar')}
          </button>
          <button
            onClick={handleConfirm}
            disabled={saving || !phone.trim() || selectedSlots.length === 0}
            className="bg-blue-600 hover:bg-blue-500 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-medium px-5 py-2 rounded-lg transition-colors"
          >
            {saving ? t('Guardando…') : selectedSlots.length > 0 ? t('Confirmar ({count})', { count: selectedSlots.length }) : t('Confirmar')}
          </button>
        </div>
      </div>
    </div>
  )
}
