'use client'

import { Fragment, useCallback, useEffect, useMemo, useState } from 'react'
import type { UserRole } from '@/types/database'
import { createClient } from '@/lib/supabase/client'
import { logChanges } from '@/lib/logChange'
import AccountEditModal from '@/components/AccountEditModal'
import BulkCreateModal from '@/components/BulkCreateModal'
import CreateAccountModal from '@/components/CreateAccountModal'
import { formatDate, calcDays, daysCell } from '@/lib/dates'
import { useHydrated } from '@/lib/useHydrated'
import { useT } from '@/i18n/client'

interface AccountEntry {
  id: string
  email: string
  password: string
  cut_date: string | null
  creation_date: string | null
  service_id: string
  provider_id: string | null
  is_bad: boolean
  services:  { name: string } | null
  providers: { name: string } | null
}

interface Props {
  rows: AccountEntry[]
  userRole: UserRole
  service?: string
  serviceId?: string
}


export default function CuentasView({ rows: initialRows, service, serviceId }: Props) {
  const t = useT()
  const serviceName = service ? service.replace(/-/g, ' ') : ''

  const hydrated = useHydrated()
  const [localRows, setLocalRows]           = useState<AccountEntry[]>(initialRows)
  const [filterExpiring, setFilterExpiring]     = useState(false)
  const [threshold, setThreshold]               = useState(10)
  const [filterService, setFilterService]       = useState('')
  const [filterCreationFrom, setFilterCreationFrom] = useState('')
  const [filterCreationTo, setFilterCreationTo]     = useState('')
  const [search, setSearch]                     = useState('')
  const [renewMode, setRenewMode]               = useState(false)
  const [emailSearch, setEmailSearch]           = useState('')
  const [selected, setSelected]                 = useState<Set<string>>(new Set())
  const [showModal, setShowModal]               = useState(false)
  const [newCutDate, setNewCutDate]             = useState('')
  const [saving, setSaving]                     = useState(false)
  const [error, setError]                       = useState<string | null>(null)
  const [editTarget, setEditTarget]             = useState<AccountEntry | null>(null)
  const [showBulk, setShowBulk]                 = useState(false)
  const [showNewAccount, setShowNewAccount]     = useState(false)
  const [showServicePicker, setShowServicePicker] = useState(false)
  const [pendingServiceId, setPendingServiceId]   = useState<string | null>(null)
  const [pendingServiceName, setPendingServiceName] = useState('')

  const refetch = useCallback(async () => {
    const supabase = createClient()
    let q = supabase
      .from('accounts')
      .select('*, services(name), providers(name)')
      .order('cut_date', { ascending: true, nullsFirst: false })
    if (serviceName) q = q.ilike('services.name', serviceName)
    const { data } = await q
    if (data) setLocalRows(data as AccountEntry[])
  }, [serviceName])

  useEffect(() => {
    const supabase = createClient()
    let channel: ReturnType<typeof supabase.channel> | null = null

    async function setup() {
      const { data: { session } } = await supabase.auth.getSession()
      if (!session) return
      channel = supabase
        .channel(`cuentas-${serviceName || 'global'}`)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'accounts' }, refetch)
        .subscribe((status, err) => {
          if (err) console.error('[Realtime/cuentas] error:', status, err)
        })
    }

    setup()
    return () => { if (channel) supabase.removeChannel(channel) }
  }, [serviceName, refetch])

  const daysFor = (r: AccountEntry) => r.cut_date ? calcDays(r.cut_date) : null

  const serviceOptions = useMemo(() => {
    const names = new Set<string>()
    for (const r of localRows) { if (r.services?.name) names.add(r.services.name) }
    return [...names].sort()
  }, [localRows])

  const serviceList = useMemo(() => {
    const map = new Map<string, string>()
    for (const r of localRows) {
      if (r.service_id && r.services?.name) map.set(r.service_id, r.services.name)
    }
    return Array.from(map.entries())
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name))
  }, [localRows])

  const filtered = useMemo(() => {
    let base = localRows
    if (filterService)      base = base.filter(r => r.services?.name === filterService)
    if (filterExpiring)     base = base.filter(r => { const d = daysFor(r); return d !== null && d <= threshold })
    if (filterCreationFrom) base = base.filter(r => !!r.creation_date && r.creation_date >= filterCreationFrom)
    if (filterCreationTo)   base = base.filter(r => !!r.creation_date && r.creation_date <= filterCreationTo)
    const q = search.trim().toLowerCase()
    if (!q) return base
    return base.filter(r =>
      r.email.toLowerCase().includes(q) ||
      (r.services?.name ?? '').toLowerCase().includes(q)
    )
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [localRows, filterService, filterExpiring, filterCreationFrom, filterCreationTo, threshold, search])

  const providerGroups = useMemo(() => {
    const map = new Map<string, AccountEntry[]>()
    for (const r of filtered) {
      const key = r.providers?.name ?? ''
      if (!map.has(key)) map.set(key, [])
      map.get(key)!.push(r)
    }
    return [...map.entries()]
      .sort(([a], [b]) => {
        if (!a && b) return 1   // Sin proveedor → al final
        if (a && !b) return -1
        return a.localeCompare(b)
      })
      .map(([name, rows]) => ({ name, rows }))
  }, [filtered])

  const allSelected = filtered.length > 0 && filtered.every(r => selected.has(r.id))

  function toggleAll() {
    if (allSelected) {
      setSelected(prev => { const n = new Set(prev); filtered.forEach(r => n.delete(r.id)); return n })
    } else {
      setSelected(prev => { const n = new Set(prev); filtered.forEach(r => n.add(r.id)); return n })
    }
  }

  function toggleOne(id: string) {
    setSelected(prev => { const n = new Set(prev); n.has(id) ? n.delete(id) : n.add(id); return n })
  }

  function exitRenewMode() {
    setRenewMode(false)
    setSelected(new Set())
    setEmailSearch('')
  }

  function applyEmailSearch() {
    const emails = emailSearch.split(',').map(e => e.trim().toLowerCase()).filter(Boolean)
    if (!emails.length) return
    const toAdd = filtered.filter(r => emails.includes(r.email.toLowerCase()))
    setSelected(prev => { const n = new Set(prev); toAdd.forEach(r => n.add(r.id)); return n })
  }

  async function toggleBad(account: AccountEntry) {
    const newValue = !account.is_bad
    setLocalRows(prev => prev.map(r => r.id === account.id ? { ...r, is_bad: newValue } : r))
    const supabase = createClient()
    const { error } = await supabase.from('accounts').update({ is_bad: newValue }).eq('id', account.id)
    if (error) {
      setLocalRows(prev => prev.map(r => r.id === account.id ? { ...r, is_bad: account.is_bad } : r))
      return
    }
    logChanges([{ serviceName: account.services?.name ?? '', fieldLabel: 'Cuenta inactiva', oldValue: String(account.is_bad), newValue: String(newValue) }])
  }

  async function handleRenew() {
    if (!newCutDate) { setError(t('Selecciona una fecha')); return }
    setSaving(true)
    setError(null)
    const supabase = createClient()
    const ids = Array.from(selected)
    const { error: dbError } = await supabase.from('accounts').update({ cut_date: newCutDate }).in('id', ids)
    setSaving(false)
    if (dbError) { setError(dbError.message); return }
    const newDays = calcDays(newCutDate)
    setLocalRows(prev => prev.map(r => ids.includes(r.id) ? { ...r, cut_date: newCutDate } : r))
    logChanges(filtered
      .filter(r => ids.includes(r.id))
      .map(r => ({
        serviceName: r.services?.name ?? '',
        fieldLabel:  'F. Corte',
        oldValue:    r.cut_date,
        newValue:    newCutDate,
      }))
    )
    void newDays
    setSelected(new Set())
    setShowModal(false)
    setRenewMode(false)
  }

  const showServiceCol = !serviceName
  // Columnas fijas: D. Falta, F. Corte, Correo, Contraseña (4)
  // + Servicio (opcional) + Acciones/checkbox (siempre 1)
  const colSpan = (showServiceCol ? 1 : 0) + 5

  return (
    <div className="flex flex-col gap-4 flex-1 min-h-0">

      {/* Filtros */}
      <div className="flex flex-col gap-2 bg-gray-900 border border-gray-800 rounded-xl px-4 py-3">
        <div className="flex flex-wrap items-center gap-3">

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
                type="number" min={0} value={threshold}
                onChange={e => setThreshold(Math.max(0, parseInt(e.target.value) || 0))}
                className="w-16 bg-gray-800 text-white border border-gray-700 rounded-md px-2 py-1 text-sm outline-none focus:ring-2 focus:ring-blue-500 text-center"
              />
              <span className="text-gray-400 text-sm">{t('días')}</span>
            </>
          )}

          {showServiceCol && serviceOptions.length > 0 && (
            <select
              value={filterService}
              onChange={e => setFilterService(e.target.value)}
              className="bg-gray-800 text-gray-300 text-sm rounded-md px-3 py-1 border border-gray-700 outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="">{t('Todos los servicios')}</option>
              {serviceOptions.map(s => <option key={s} value={s}>{s}</option>)}
            </select>
          )}

          <input
            type="text"
            placeholder={showServiceCol ? t('Buscar por correo o servicio…') : t('Buscar por correo…')}
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="bg-gray-800 text-white border border-gray-700 rounded-md px-3 py-1 text-sm outline-none focus:ring-2 focus:ring-blue-500 w-52 placeholder-gray-500"
          />

          <div className="ml-auto flex items-center gap-3">
            {renewMode ? (
              <>
                <button
                  onClick={() => { setNewCutDate(''); setError(null); setShowModal(true) }}
                  disabled={selected.size === 0}
                  className="bg-blue-600 hover:bg-blue-500 disabled:opacity-40 disabled:cursor-not-allowed text-white text-sm font-medium px-4 py-1.5 rounded-lg transition-colors"
                >
                  {t('Renovar')}{' '} {selected.size > 0 ? t(selected.size === 1 ? '{count} cuenta' : '{count} cuentas', { count: selected.size }) : ''}
                </button>
                <button onClick={exitRenewMode} className="text-gray-400 hover:text-white text-sm transition-colors">
                  {t('Cancelar')}
                </button>
              </>
            ) : (
              <>
                <div className="relative">
                  <button
                    onClick={() => serviceId ? setShowNewAccount(true) : setShowServicePicker(p => !p)}
                    className="bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium px-4 py-1.5 rounded-lg transition-colors"
                  >
                    {t('+ Nueva cuenta')}
                  </button>
                  {showServicePicker && !serviceId && (
                    <div className="absolute right-0 top-full mt-1 z-20 bg-gray-800 border border-gray-700 rounded-xl shadow-xl py-1 min-w-max">
                      {serviceList.map(s => (
                        <button
                          key={s.id}
                          onClick={() => {
                            setPendingServiceId(s.id)
                            setPendingServiceName(s.name)
                            setShowServicePicker(false)
                            setShowNewAccount(true)
                          }}
                          className="w-full text-left px-4 py-2 text-sm text-gray-200 hover:bg-gray-700 capitalize transition-colors"
                        >
                          {s.name}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <button
                  onClick={() => setShowBulk(true)}
                  className="bg-gray-700 hover:bg-gray-600 text-white text-sm font-medium px-4 py-1.5 rounded-lg transition-colors"
                >
                  {t('Carga masiva')}
                </button>
                <button
                  onClick={() => setRenewMode(true)}
                  className="bg-gray-700 hover:bg-gray-600 text-white text-sm font-medium px-4 py-1.5 rounded-lg transition-colors"
                >
                  {t('Renovar cuentas')}
                </button>
              </>
            )}
            <span className="text-gray-500 text-sm">{filtered.length} {' '}{t(filtered.length === 1 ? 'cuenta' : 'cuentas')}</span>
          </div>
        </div>

        {/* Filtro por fecha de creación */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-gray-500 text-xs">{t('Creación:')}</span>
          <input
            type="date" value={filterCreationFrom}
            onChange={e => setFilterCreationFrom(e.target.value)}
            title={t('Creación desde')}
            className="bg-gray-800 text-gray-300 text-sm rounded-md px-2 py-1 border border-gray-700 outline-none focus:ring-2 focus:ring-blue-500 scheme-dark"
          />
          <span className="text-gray-600 text-xs">—</span>
          <input
            type="date" value={filterCreationTo}
            onChange={e => setFilterCreationTo(e.target.value)}
            title={t('Creación hasta')}
            className="bg-gray-800 text-gray-300 text-sm rounded-md px-2 py-1 border border-gray-700 outline-none focus:ring-2 focus:ring-blue-500 scheme-dark"
          />
          {(filterCreationFrom || filterCreationTo) && (
            <button
              onClick={() => { setFilterCreationFrom(''); setFilterCreationTo('') }}
              className="text-xs text-gray-500 hover:text-gray-300 transition-colors"
            >
              {t('Limpiar')}
            </button>
          )}
        </div>

        {/* Buscador de correos en modo renovar */}
        {renewMode && (
          <div className="flex items-center gap-2">
            <input
              type="text"
              placeholder={t('Pega correos separados por coma para seleccionar…')}
              value={emailSearch}
              onChange={e => setEmailSearch(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') applyEmailSearch() }}
              className="flex-1 bg-gray-800 text-white border border-gray-700 rounded-md px-3 py-1 text-sm outline-none focus:ring-2 focus:ring-blue-500 placeholder-gray-500"
            />
            <button
              onClick={applyEmailSearch}
              disabled={!emailSearch.trim()}
              className="bg-gray-700 hover:bg-gray-600 disabled:opacity-40 text-white text-sm px-3 py-1 rounded-md transition-colors"
            >
              {t('Seleccionar')}
            </button>
          </div>
        )}
      </div>

      {/* Tabla */}
      <div className="flex-1 overflow-auto rounded-xl border border-gray-800">
        <table className="w-full text-sm text-left">
          <thead className="text-gray-400 text-xs uppercase bg-gray-900 sticky top-0 border-b border-gray-800">
            <tr>
              {renewMode && (
                <th className="px-4 py-3 w-10">
                  <input type="checkbox" checked={allSelected} onChange={toggleAll} className="accent-blue-500 w-4 h-4 cursor-pointer" />
                </th>
              )}
              {showServiceCol && <th className="px-4 py-3">{t('Servicio')}</th>}
              <th className="px-4 py-3">{t('D. Falta')}</th>
              <th className="px-4 py-3">{t('F. Corte')}</th>
              <th className="px-4 py-3">{t('Correo')}</th>
              <th className="px-4 py-3">{t('Contraseña')}</th>
              {!renewMode && <th className="px-4 py-3 w-20">{t('Acciones')}</th>}
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr><td colSpan={colSpan} className="px-4 py-10 text-center text-gray-500">{t('Sin resultados')}</td></tr>
            ) : providerGroups.map(group => (
              <Fragment key={group.name || '__sin_proveedor__'}>
                {/* Encabezado de grupo */}
                <tr className="border-t border-gray-700 bg-gray-800/50">
                  <td colSpan={colSpan} className="px-4 py-1.5">
                    <span className="text-gray-300 text-xs font-semibold uppercase tracking-wide">
                      {group.name || t('Sin proveedor')}
                    </span>
                    <span className="ml-2 text-gray-500 text-xs">
                      {group.rows.length} {' '}{t(group.rows.length === 1 ? 'cuenta' : 'cuentas')}
                    </span>
                  </td>
                </tr>

                {/* Filas de cuentas del grupo */}
                {group.rows.map(r => {
                  const days  = daysCell(hydrated ? daysFor(r) : null)
                  const isSel = selected.has(r.id)
                  const isBad = r.is_bad
                  return (
                    <tr
                      key={r.id}
                      onClick={() => renewMode && toggleOne(r.id)}
                      className={`border-t border-gray-800 transition-colors ${renewMode ? 'cursor-pointer' : ''} ${isSel ? 'bg-blue-950/40' : isBad ? 'bg-red-950/20 hover:bg-red-950/30' : 'hover:bg-gray-800/40'}`}
                    >
                      {renewMode && (
                        <td className="px-4 py-2.5" onClick={e => e.stopPropagation()}>
                          <input type="checkbox" checked={isSel} onChange={() => toggleOne(r.id)} className="accent-blue-500 w-4 h-4 cursor-pointer" />
                        </td>
                      )}
                      {showServiceCol && <td className={`px-4 py-2.5 capitalize ${isBad ? 'text-red-500' : 'text-gray-300'}`}>{r.services?.name ?? '—'}</td>}
                      <td className={`px-4 py-2.5 ${days.cls}`}>{days.label}</td>
                      <td className={`px-4 py-2.5 ${isBad ? 'text-red-500' : 'text-gray-300'}`}>{formatDate(r.cut_date)}</td>
                      <td className={`px-4 py-2.5 font-mono text-xs ${isBad ? 'text-red-400 line-through' : 'text-gray-200'}`}>{r.email}</td>
                      <td className={`px-4 py-2.5 font-mono text-xs ${isBad ? 'text-red-400 line-through' : 'text-gray-300'}`}>{r.password}</td>
                      {!renewMode && (
                        <td className="px-4 py-2.5">
                          <div className="flex items-center gap-2">
                            <button
                              onClick={() => setEditTarget(r)}
                              className="text-xs text-blue-400 hover:text-blue-300 transition-colors"
                            >
                              {t('Editar')}
                            </button>
                            <button
                              onClick={() => toggleBad(r)}
                              className={`text-xs transition-colors ${isBad ? 'text-red-400 hover:text-gray-400' : 'text-gray-600 hover:text-red-400'}`}
                              title={isBad ? t('Desmarcar como mala') : t('Marcar como mala')}
                            >
                              {isBad ? t('✕ Mala') : t('Mala')}
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  )
                })}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>

      {/* Modal renovación */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60">
          <div className="bg-gray-900 border border-gray-700 rounded-2xl p-6 w-80 flex flex-col gap-5 shadow-xl">
            <h2 className="text-white font-semibold text-lg">{t('Renovar cuentas')}</h2>
            <p className="text-gray-400 text-sm">
              {t('Se actualizará la fecha de corte de')}{' '} {selected.size} {' '}{t(selected.size === 1 ? 'cuenta' : 'cuentas')}.
            </p>
            <div className="flex flex-col gap-1.5">
              <label className="text-gray-300 text-sm">{t('Nueva fecha de corte')}</label>
              <input
                type="date" value={newCutDate}
                onChange={e => setNewCutDate(e.target.value)}
                className="bg-gray-800 text-white border border-gray-700 rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-blue-500 scheme-dark"
              />
            </div>
            {error && <p className="text-red-400 text-sm">{error}</p>}
            <div className="flex gap-3 justify-end">
              <button onClick={() => setShowModal(false)} className="text-gray-400 hover:text-white text-sm px-4 py-2 rounded-lg transition-colors">
                {t('Cancelar')}
              </button>
              <button
                onClick={handleRenew}
                disabled={saving || !newCutDate}
                className="bg-blue-600 hover:bg-blue-500 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-medium px-4 py-2 rounded-lg transition-colors"
              >
                {saving ? t('Guardando…') : t('Confirmar')}
              </button>
            </div>
          </div>
        </div>
      )}

      {editTarget && (
        <AccountEditModal
          accountId={editTarget.id}
          email={editTarget.email}
          serviceName={editTarget.services?.name ?? ''}
          onClose={() => { setEditTarget(null); refetch() }}
        />
      )}

      {showNewAccount && (serviceId ?? pendingServiceId) && (
        <CreateAccountModal
          serviceId={(serviceId ?? pendingServiceId)!}
          serviceName={serviceName || pendingServiceName}
          onSuccess={() => { setShowNewAccount(false); setPendingServiceId(null); refetch() }}
          onClose={() => { setShowNewAccount(false); setPendingServiceId(null) }}
        />
      )}

      {showBulk && (
        <BulkCreateModal
          onSuccess={refetch}
          onClose={() => setShowBulk(false)}
        />
      )}
    </div>
  )
}
