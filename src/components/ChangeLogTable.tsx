'use client'

import { useEffect, useMemo, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import ConfirmDialog from '@/components/ConfirmDialog'
import { formatDateTime, todayISO } from '@/lib/dates'
import LocalDateTime from '@/components/LocalDateTime'
import { escapeCsvField } from '@/lib/csv'

type ChangeLogEntry = {
  id: string
  subscription_id: string
  service_name: string
  changed_by_name: string
  field_label: string
  old_value: string | null
  new_value: string | null
  change_type: 'create' | 'update' | 'delete' | null
  changed_at: string
  account_email: string | null
  client_phone: string | null
  profile_number: number | null
}

const ROW_CLS: Record<string, string> = {
  create: 'bg-green-950/50 hover:bg-green-950/70',
  update: 'bg-cyan-950/60 hover:bg-cyan-950/80',
  delete: 'bg-red-950/50 hover:bg-red-950/70',
}

interface Props {
  initialRows: ChangeLogEntry[]
  isAdmin: boolean
}

const PAGE = 100

export default function ChangeLogTable({ initialRows, isAdmin }: Props) {
  const [rows, setRows] = useState(initialRows)
  const [showConfirm, setShowConfirm] = useState(false)
  const [clearing, setClearing] = useState(false)
  const [downloading, setDownloading] = useState(false)
  const [hasMore, setHasMore] = useState(initialRows.length === PAGE)
  const [loadingMore, setLoadingMore] = useState(false)
  const [filterUser, setFilterUser] = useState('')
  const [filterService, setFilterService] = useState('')
  const [filterFrom, setFilterFrom] = useState('')
  const [filterTo, setFilterTo] = useState('')

  const users = useMemo(() =>
    [...new Set(rows.map(r => r.changed_by_name))].sort()
  , [rows])

  const services = useMemo(() =>
    [...new Set(rows.map(r => r.service_name))].sort()
  , [rows])

  const visible = useMemo(() => {
    const from = filterFrom ? new Date(filterFrom + 'T00:00:00').getTime() : null
    const to   = filterTo   ? new Date(filterTo + 'T23:59:59').getTime() : null
    return rows.filter(r => {
      if (filterUser    && r.changed_by_name !== filterUser)    return false
      if (filterService && r.service_name    !== filterService) return false
      const t = new Date(r.changed_at).getTime()
      if (from && t < from) return false
      if (to   && t > to)   return false
      return true
    })
  }, [rows, filterUser, filterService, filterFrom, filterTo])

  useEffect(() => {
    const supabase = createClient()
    const channel = supabase
      .channel('change-log-realtime')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'subscription_change_log' },
        (payload) => {
          setRows(prev => [payload.new as ChangeLogEntry, ...prev])
        }
      )
      .subscribe()
    return () => { supabase.removeChannel(channel) }
  }, [])

  async function handleLoadMore() {
    if (!rows.length) return
    setLoadingMore(true)
    const supabase = createClient()
    const oldest = rows[rows.length - 1].changed_at
    // RLS filtra automáticamente para vendedores; el .lt() pagina por cursor
    const { data } = await supabase
      .from('subscription_change_log')
      .select('*')
      .lt('changed_at', oldest)
      .order('changed_at', { ascending: false })
      .limit(PAGE)
    if (data) {
      setRows(prev => [...prev, ...data as ChangeLogEntry[]])
      setHasMore(data.length === PAGE)
    }
    setLoadingMore(false)
  }

  async function handleDownload() {
    setDownloading(true)
    const res = await fetch('/api/admin/cambios')
    const all: ChangeLogEntry[] = await res.json()
    setDownloading(false)

    const lines = [
      ['Fecha', 'Usuario', 'Servicio', 'Campo', 'Antes', 'Después'].join(','),
      ...all.map(r => [
        formatDateTime(r.changed_at),
        r.changed_by_name,
        r.service_name,
        r.field_label,
        r.old_value ?? '',
        r.new_value ?? '',
      ].map(escapeCsvField).join(',')),
    ]
    const blob = new Blob(['﻿' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `cambios-${todayISO()}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  async function handleClear() {
    setClearing(true)
    await fetch('/api/admin/cambios', { method: 'DELETE' })
    setRows([])
    setHasMore(false)
    setClearing(false)
    setShowConfirm(false)
  }

  const selectClass = 'bg-gray-800 text-gray-300 text-sm rounded-lg px-3 py-1.5 border border-gray-700 outline-none focus:ring-2 focus:ring-blue-500'

  return (
    <>
      <div className="flex flex-wrap items-center gap-3 mb-4">
        {isAdmin && (
          <select value={filterUser} onChange={e => setFilterUser(e.target.value)} className={selectClass}>
            <option value="">Todos los usuarios</option>
            {users.map(u => <option key={u} value={u}>{u}</option>)}
          </select>
        )}

        <select value={filterService} onChange={e => setFilterService(e.target.value)} className={selectClass}>
          <option value="">Todos los servicios</option>
          {services.map(s => <option key={s} value={s} className="capitalize">{s}</option>)}
        </select>

        <input
          type="date"
          value={filterFrom}
          onChange={e => setFilterFrom(e.target.value)}
          className={selectClass}
          title="Desde"
        />
        <input
          type="date"
          value={filterTo}
          onChange={e => setFilterTo(e.target.value)}
          className={selectClass}
          title="Hasta"
        />

        {(filterUser || filterService || filterFrom || filterTo) && (
          <button
            onClick={() => { setFilterUser(''); setFilterService(''); setFilterFrom(''); setFilterTo('') }}
            className="text-sm text-gray-500 hover:text-gray-300 transition-colors"
          >
            Limpiar filtros
          </button>
        )}

        <div className="ml-auto flex items-center gap-2">
          {isAdmin && (
            <button
              onClick={handleDownload}
              disabled={downloading}
              className="text-sm text-gray-300 hover:text-white border border-gray-700 hover:border-gray-500 rounded-lg px-3 py-1.5 transition-colors disabled:opacity-40"
            >
              {downloading ? 'Generando...' : 'Descargar reporte'}
            </button>
          )}
          {isAdmin && (
            <button
              onClick={() => setShowConfirm(true)}
              disabled={clearing || rows.length === 0}
              className="text-sm text-red-400 hover:text-red-300 border border-red-800 hover:border-red-600 rounded-lg px-3 py-1.5 transition-colors disabled:opacity-40"
            >
              Limpiar registros
            </button>
          )}
        </div>
      </div>

      <div className="rounded-xl overflow-auto border border-gray-800">
        {visible.length === 0 ? (
          <div className="bg-gray-900 text-gray-500 text-sm text-center py-12">Sin registros</div>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-gray-800 text-gray-400">
              <tr>
                <th className="text-left px-4 py-3">Fecha</th>
                <th className="text-left px-4 py-3">Usuario</th>
                <th className="text-left px-4 py-3">Servicio</th>
                <th className="text-left px-4 py-3">Cuenta</th>
                <th className="text-left px-4 py-3">Teléfono</th>
                <th className="text-left px-4 py-3">Perfil</th>
                <th className="text-left px-4 py-3">Campo</th>
                <th className="text-left px-4 py-3">Antes</th>
                <th className="text-left px-4 py-3">Después</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-800">
              {visible.map(row => (
                <tr key={row.id} className={`transition-colors ${ROW_CLS[row.change_type ?? 'update'] ?? ROW_CLS.update}`}>
                  <td className="px-4 py-3 text-gray-400 whitespace-nowrap"><LocalDateTime iso={row.changed_at} /></td>
                  <td className="px-4 py-3 text-white">{row.changed_by_name}</td>
                  <td className="px-4 py-3 text-gray-400 capitalize">{row.service_name}</td>
                  <td className="px-4 py-3 text-gray-300 font-mono text-xs max-w-40 truncate" title={row.account_email ?? ''}>
                    {row.account_email ?? <span className="text-gray-600 font-sans">—</span>}
                  </td>
                  <td className="px-4 py-3 text-gray-300 whitespace-nowrap">
                    {row.client_phone ?? <span className="text-gray-600">—</span>}
                  </td>
                  <td className="px-4 py-3 text-gray-400 text-center">
                    {row.profile_number != null ? row.profile_number : <span className="text-gray-600">—</span>}
                  </td>
                  <td className="px-4 py-3 text-gray-300">{row.field_label}</td>
                  <td className="px-4 py-3 text-red-400 font-mono">
                    {row.old_value ?? <span className="text-gray-600 font-sans not-italic">vacío</span>}
                  </td>
                  <td className="px-4 py-3 text-green-400 font-mono">
                    {row.new_value ?? <span className="text-gray-600 font-sans not-italic">vacío</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {hasMore && (
        <div className="flex justify-center mt-4">
          <button
            onClick={handleLoadMore}
            disabled={loadingMore}
            className="text-sm text-gray-400 hover:text-white border border-gray-700 hover:border-gray-500 rounded-lg px-4 py-2 transition-colors disabled:opacity-50"
          >
            {loadingMore ? 'Cargando...' : 'Cargar más'}
          </button>
        </div>
      )}

      {showConfirm && (
        <ConfirmDialog
          title="Limpiar registro de cambios"
          description="¿Eliminar todos los registros de cambios? Esta acción no se puede deshacer."
          confirmLabel="Limpiar"
          danger
          onConfirm={handleClear}
          onClose={() => setShowConfirm(false)}
        />
      )}
    </>
  )
}
