'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import ConfirmDialog from '@/components/ConfirmDialog'
import { formatDateTime, todayISO } from '@/lib/dates'
import { escapeCsvField } from '@/lib/csv'
import { useLocale, useT } from '@/i18n/client'
import { translateText } from '@/i18n/translate'

export default function ActivityControls() {
  const t = useT()
  const locale = useLocale()
  const router = useRouter()
  const [refreshing, setRefreshing]     = useState(false)
  const [clearing, setClearing]         = useState(false)
  const [confirmClear, setConfirmClear] = useState(false)
  const [downloading, setDownloading]   = useState(false)

  async function handleRefresh() {
    setRefreshing(true)
    router.refresh()
    setTimeout(() => setRefreshing(false), 800)
  }

  async function handleDownload() {
    setDownloading(true)
    const res = await fetch('/api/admin/actividad')
    const all: { user_name: string; role: string; connected_at: string; disconnected_at: string | null; duration: string; status: string }[] = await res.json()
    setDownloading(false)

    const lines = [
      [t('Usuario'), t('Rol'), t('Conexión'), t('Desconexión'), t('Duración'), t('Estado')].join(','),
      ...all.map(r => [
        r.user_name, translateText(locale, r.role),
        formatDateTime(r.connected_at, locale), formatDateTime(r.disconnected_at, locale),
        r.duration, translateText(locale, r.status),
      ].map(escapeCsvField).join(',')),
    ]
    const blob = new Blob(['﻿' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' })
    const url  = URL.createObjectURL(blob)
    const a    = document.createElement('a')
    a.href     = url
    a.download = `actividad-${todayISO()}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  async function handleClear() {
    setClearing(true)
    await fetch('/api/admin/actividad', { method: 'DELETE' })
    setClearing(false)
    setConfirmClear(false)
    router.refresh()
  }

  return (
    <>
      <div className="flex items-center gap-2">
        <button
          onClick={handleRefresh}
          disabled={refreshing}
          className="text-sm text-gray-400 hover:text-white border border-gray-700 hover:border-gray-500 rounded-lg px-3 py-1.5 transition-colors disabled:opacity-50"
        >
          {refreshing ? t('Actualizando...') : t('↻ Actualizar')}
        </button>
        <button
          onClick={handleDownload}
          disabled={downloading}
          className="text-sm text-gray-300 hover:text-white border border-gray-700 hover:border-gray-500 rounded-lg px-3 py-1.5 transition-colors disabled:opacity-50"
        >
          {downloading ? t('Generando...') : t('Descargar reporte')}
        </button>
        <button
          onClick={() => setConfirmClear(true)}
          disabled={clearing}
          className="text-sm text-red-400 hover:text-red-300 border border-red-900/50 hover:border-red-700 rounded-lg px-3 py-1.5 transition-colors disabled:opacity-50"
        >
          {t('Limpiar registros')}
        </button>
      </div>

      {confirmClear && (
        <ConfirmDialog
          title={t('Limpiar registro de actividad')}
          description={t('Se eliminarán todos los registros de actividad de forma permanente. Esta acción no se puede deshacer.')}
          confirmLabel={t('Limpiar')}
          danger
          onConfirm={handleClear}
          onClose={() => setConfirmClear(false)}
        />
      )}
    </>
  )
}
