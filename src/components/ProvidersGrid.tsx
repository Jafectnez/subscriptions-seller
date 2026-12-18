'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { logChanges } from '@/lib/logChange'
import type { Provider, UserRole } from '@/types/database'
import ProviderFormModal from '@/components/ProviderFormModal'
import ConfirmDialog from '@/components/ConfirmDialog'
import { useT } from '@/i18n/client'

interface Props {
  rows: Provider[]
  userRole: UserRole
}

export default function ProvidersView({ rows: initialRows, userRole }: Props) {
  const t = useT()
  const [localRows, setLocalRows]       = useState<Provider[]>(initialRows)
  const [search, setSearch]             = useState('')
  const [formTarget, setFormTarget]     = useState<Provider | 'new' | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<Provider | null>(null)
  const canEdit = userRole !== 'vendedor'

  const refetch = useCallback(async () => {
    const { data } = await createClient().from('providers').select('*').order('name', { ascending: true })
    if (data) setLocalRows(data as Provider[])
  }, [])

  useEffect(() => {
    const supabase = createClient()
    const channel = supabase
      .channel('providers-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'providers' }, refetch)
      .subscribe()
    return () => { supabase.removeChannel(channel) }
  }, [refetch])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return localRows
    return localRows.filter(r =>
      r.name.toLowerCase().includes(q) ||
      r.phone?.toLowerCase().includes(q) ||
      r.email?.toLowerCase().includes(q)
    )
  }, [localRows, search])

  async function handleDelete() {
    if (!deleteTarget) return
    const supabase = createClient()
    await supabase.from('providers').delete().eq('id', deleteTarget.id)
    logChanges([{ serviceName: 'Proveedores', fieldLabel: 'Proveedor eliminado', oldValue: deleteTarget.name }])
    setDeleteTarget(null)
  }

  return (
    <div className="flex flex-col gap-4 flex-1 min-h-0">

      {/* Barra de filtros */}
      <div className="flex flex-wrap items-center gap-3 bg-gray-900 border border-gray-800 rounded-xl px-4 py-3">
        <input
          type="text"
          placeholder={t('Buscar por nombre, teléfono o correo…')}
          value={search}
          onChange={e => setSearch(e.target.value)}
          className="bg-gray-800 text-white border border-gray-700 rounded-md px-3 py-1 text-sm outline-none focus:ring-2 focus:ring-blue-500 w-72 placeholder-gray-500"
        />

        {canEdit && (
          <button
            onClick={() => setFormTarget('new')}
            className="bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium px-4 py-1.5 rounded-lg transition-colors"
          >
            {t('+ Nuevo proveedor')}
          </button>
        )}

        <span className="ml-auto text-gray-500 text-sm">
          {filtered.length} {' '}{t(filtered.length === 1 ? 'proveedor' : 'proveedores')}
        </span>
      </div>

      {/* Tabla */}
      <div className="flex-1 overflow-auto rounded-xl border border-gray-800">
        <table className="w-full text-sm text-left">
          <thead className="text-gray-400 text-xs uppercase bg-gray-900 sticky top-0 border-b border-gray-800">
            <tr>
              <th className="px-4 py-3">{t('Nombre')}</th>
              <th className="px-4 py-3">{t('Teléfono')}</th>
              <th className="px-4 py-3">{t('Correo')}</th>
              {canEdit && <th className="px-4 py-3 w-28">{t('Acciones')}</th>}
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={canEdit ? 4 : 3} className="px-4 py-10 text-center text-gray-500">
                  {t('Sin resultados')}
                </td>
              </tr>
            ) : filtered.map(r => (
              <tr key={r.id} className="border-t border-gray-800 hover:bg-gray-800/40 transition-colors">
                <td className="px-4 py-2.5 text-gray-200 font-medium">{r.name}</td>
                <td className="px-4 py-2.5 text-gray-300">{r.phone ?? '—'}</td>
                <td className="px-4 py-2.5 text-gray-300">{r.email ?? '—'}</td>
                {canEdit && (
                  <td className="px-4 py-2.5 align-top">
                    <div className="flex flex-col gap-2 pt-0.5">
                      <button
                        onClick={() => setFormTarget(r)}
                        className="bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium px-3 py-1.5 rounded-lg transition-colors whitespace-nowrap"
                      >
                        {t('Editar')}
                      </button>
                      <button
                        onClick={() => setDeleteTarget(r)}
                        className="bg-red-900/40 hover:bg-red-900/70 text-red-400 text-xs font-medium px-3 py-1.5 rounded-lg transition-colors whitespace-nowrap"
                      >
                        {t('Eliminar')}
                      </button>
                    </div>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {formTarget && (
        <ProviderFormModal
          provider={formTarget === 'new' ? null : formTarget}
          onSuccess={refetch}
          onClose={() => setFormTarget(null)}
        />
      )}

      {deleteTarget && (
        <ConfirmDialog
          title={t('Eliminar proveedor')}
          description={t('¿Eliminar al proveedor "{name}"? Las cuentas vinculadas quedarán sin proveedor asignado.', { name: deleteTarget.name })}
          confirmLabel={t('Eliminar')}
          danger
          onConfirm={handleDelete}
          onClose={() => setDeleteTarget(null)}
        />
      )}
    </div>
  )
}
