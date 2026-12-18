'use client'

import { useState } from 'react'
import ModalBackdrop from '@/components/ModalBackdrop'
import { createClient } from '@/lib/supabase/client'
import { parseLine, markDuplicateEmails, type ParsedRow } from '@/lib/parsing'
import { formatDate } from '@/lib/dates'
import { logChanges } from '@/lib/logChange'
import type { MessageKey } from '@/i18n/translate'
import { useT } from '@/i18n/client'

interface Props {
  serviceId?: string
  serviceName?: string
  onSuccess: () => void
  onClose: () => void
}

export default function BulkCreateModal({ serviceId, serviceName, onSuccess, onClose }: Props) {
  const t = useT()
  const globalMode = !serviceId
  const [text, setText]           = useState('')
  const [rows, setRows]           = useState<ParsedRow[]>([])
  const [dbErrors, setDbErrors]   = useState<Record<number, string>>({})
  const [saving, setSaving]       = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)

  function handleTextChange(value: string) {
    const lines = value.split('\n').map(l => l.trim()).filter(Boolean)
    const parsed = lines.map((l, i) => parseLine(l, i))

    // Servicio requerido cuando no viene por prop
    if (globalMode) {
      for (const r of parsed) {
        if (!r.rowServiceName) r.errors.push('Servicio requerido')
      }
    }

    markDuplicateEmails(parsed)

    setText(value)
    setRows(parsed)
    setDbErrors({})
  }

  const locallyValid = rows.length > 0 && rows.every(r => r.errors.length === 0)
  const canCreate    = locallyValid && rows.length > 0

  async function handleCreate() {
    setSaving(true)
    setSaveError(null)
    setDbErrors({})
    const supabase = createClient()

    // Resolver servicios (modo global)
    const serviceIdMap = new Map<string, string>() // name.lower → id
    if (globalMode) {
      const serviceNameSet = new Set(rows.map(r => r.rowServiceName).filter(Boolean))
      if (serviceNameSet.size > 0) {
        const { data: allServices } = await supabase.from('services').select('id, name')
        for (const s of allServices ?? []) {
          serviceIdMap.set(s.name.toLowerCase(), s.id)
        }
        const errs: Record<number, string> = {}
        for (const r of rows) {
          if (r.rowServiceName && !serviceIdMap.has(r.rowServiceName.toLowerCase())) {
            errs[r.index] = t('Servicio "{name}" no existe', { name: r.rowServiceName })
          }
        }
        if (Object.keys(errs).length) {
          setDbErrors(errs)
          setSaving(false)
          return
        }
      }
    }

    // Verificar correos duplicados en DB por servicio
    const emails = rows.map(r => r.email)
    const resolvedServiceId = (r: ParsedRow) =>
      globalMode ? serviceIdMap.get(r.rowServiceName.toLowerCase())! : serviceId!

    // Agrupar por servicio para verificar duplicados
    const byService: Record<string, ParsedRow[]> = {}
    for (const r of rows) {
      const sid = resolvedServiceId(r)
      if (!byService[sid]) byService[sid] = []
      byService[sid].push(r)
    }
    const dupErrs: Record<number, string> = {}
    for (const [sid, sRows] of Object.entries(byService)) {
      const sEmails = sRows.map(r => r.email)
      const { data: existing } = await supabase.from('accounts').select('email').in('email', sEmails).eq('service_id', sid)
      if (existing?.length) {
        const taken = new Set(existing.map((d: { email: string }) => d.email))
        for (const r of sRows) {
          if (taken.has(r.email)) dupErrs[r.index] = t('Correo ya existe en la base de datos')
        }
      }
    }
    if (Object.keys(dupErrs).length) {
      setDbErrors(dupErrs)
      setSaving(false)
      return
    }

    // Resolver proveedores
    const providerNameSet = new Set(rows.map(r => r.providerName).filter(Boolean))
    const providerIdMap = new Map<string, string>() // name.lower → id
    if (providerNameSet.size > 0) {
      const { data: allProviders } = await supabase.from('providers').select('id, name')
      for (const p of allProviders ?? []) {
        providerIdMap.set(p.name.toLowerCase(), p.id)
      }
      const errs: Record<number, string> = {}
      for (const r of rows) {
        if (r.providerName && !providerIdMap.has(r.providerName.toLowerCase())) {
          errs[r.index] = t('Proveedor "{name}" no existe', { name: r.providerName })
        }
      }
      if (Object.keys(errs).length) {
        setDbErrors(errs)
        setSaving(false)
        return
      }
    }

    for (const r of rows) {
      const providerId = r.providerName ? providerIdMap.get(r.providerName.toLowerCase()) ?? null : null
      const sid = resolvedServiceId(r)

      const { data: account, error: accErr } = await supabase
        .from('accounts')
        .insert({
          service_id:    sid,
          provider_id:   providerId,
          email:         r.email,
          password:      r.password,
          creation_date: r.creationDate || null,
          cut_date:      r.cutDate      || null,
        })
        .select('id')
        .single()

      if (accErr || !account) {
        setSaveError(t('Error en "{email}": {message}', { email: r.email, message: accErr?.message ?? t('desconocido') }))
        setSaving(false)
        return
      }

      const subs = Array.from({ length: r.profiles }, (_, i) => ({
        account_id:     account.id,
        profile_number: i + 1,
      }))
      const { error: subErr } = await supabase.from('subscriptions').insert(subs)
      if (subErr) {
        setSaveError(t('Error al crear perfiles de "{email}": {message}', { email: r.email, message: subErr.message }))
        setSaving(false)
        return
      }
    }

    setSaving(false)
    logChanges(rows.map(r => {
      const svcName = globalMode ? r.rowServiceName : (serviceName ?? '')
      return { serviceName: svcName, fieldLabel: 'Cuenta creada', newValue: r.email, changeType: 'create' as const }
    }))
    onSuccess()
    onClose()
  }

  const formatLine = globalMode
    ? t('correo | contraseña (opc.) | YYYY-MM-DD (creación, opc.) | YYYY-MM-DD (corte*) | perfiles | proveedor | servicio')
    : t('correo | contraseña (opc.) | YYYY-MM-DD (creación, opc.) | YYYY-MM-DD (corte*) | perfiles | proveedor')

  const placeholderText = globalMode
    ? `usuario@ejemplo.com||2025-01-01|2025-02-01|4|Netflix|Disney Plus\notro@ejemplo.com|pass456||2025-03-01|1|Spotify`
    : `usuario@ejemplo.com||2025-01-01|2025-02-01|4|Netflix\notro@ejemplo.com|pass456||2025-03-01|1`

  return (
    <ModalBackdrop className="p-4">
      <div className="bg-gray-900 border border-gray-700 rounded-2xl w-full max-w-5xl flex flex-col max-h-[90vh] shadow-2xl">

        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-800 shrink-0">
          <h2 className="text-white font-semibold capitalize">
            {t('Carga masiva')}{serviceName ? ` — ${serviceName}` : ''}
          </h2>
          <button onClick={onClose} className="text-gray-400 hover:text-white transition-colors text-lg leading-none">✕</button>
        </div>

        <div className="flex flex-col gap-4 p-6 overflow-y-auto flex-1 min-h-0">

          <p className="text-gray-400 text-sm">
            {t('Pega las cuentas, una por línea, con campos separados por')}{' '} <code className="bg-gray-800 px-1 rounded text-gray-200">|</code> {' '}{t('y sin encabezado:')}
          </p>
          <p className="text-gray-500 text-xs font-mono bg-gray-800/60 border border-gray-700 rounded-lg px-3 py-2">
            {formatLine}
          </p>

          <textarea
            value={text}
            onChange={e => handleTextChange(e.target.value)}
            placeholder={placeholderText}
            rows={5}
            className="bg-gray-800 text-gray-100 border border-gray-700 rounded-xl px-4 py-3 text-sm font-mono outline-none focus:ring-2 focus:ring-blue-500 resize-y placeholder-gray-600"
          />

          {rows.length > 0 && (
            <div className="overflow-auto rounded-xl border border-gray-800">
              <table className="w-full text-sm text-left">
                <thead className="text-gray-400 text-xs uppercase bg-gray-900 border-b border-gray-800">
                  <tr>
                    <th className="px-3 py-2">#</th>
                    <th className="px-3 py-2">{t('Correo')}</th>
                    <th className="px-3 py-2">{t('Contraseña')}</th>
                    <th className="px-3 py-2">{t('F. Creación')}</th>
                    <th className="px-3 py-2">{t('F. Corte')}</th>
                    <th className="px-3 py-2">{t('# Perfiles')}</th>
                    <th className="px-3 py-2">{t('Proveedor')}</th>
                    {globalMode && <th className="px-3 py-2">{t('Servicio')}</th>}
                    <th className="px-3 py-2">{t('Estado')}</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map(r => {
                    const allErrors = [...r.errors, ...(dbErrors[r.index] ? [dbErrors[r.index]] : [])]
                    const ok = allErrors.length === 0
                    return (
                      <tr key={r.index} className={`border-t border-gray-800 ${ok ? '' : 'bg-red-950/20'}`}>
                        <td className="px-3 py-2 text-gray-500">{r.index + 1}</td>
                        <td className="px-3 py-2 text-gray-200">{r.email || <span className="text-gray-600">—</span>}</td>
                        <td className="px-3 py-2 text-gray-300">{r.password || <span className="text-gray-600">—</span>}</td>
                        <td className="px-3 py-2 text-gray-300">{formatDate(r.creationDate)}</td>
                        <td className="px-3 py-2 text-gray-300">{formatDate(r.cutDate)}</td>
                        <td className="px-3 py-2">
                          <input
                            type="number"
                            min={1}
                            value={r.profiles}
                            onChange={e => {
                              const val = Math.max(1, parseInt(e.target.value, 10) || 1)
                              setRows(prev => prev.map(row => row.index === r.index ? { ...row, profiles: val } : row))
                            }}
                            className="w-14 bg-gray-700 text-gray-200 text-sm rounded px-2 py-0.5 border border-gray-600 outline-none focus:ring-1 focus:ring-blue-500"
                          />
                        </td>
                        <td className="px-3 py-2 text-gray-300">{r.providerName || <span className="text-gray-600">—</span>}</td>
                        {globalMode && <td className="px-3 py-2 text-gray-300">{r.rowServiceName || <span className="text-gray-600">—</span>}</td>}
                        <td className="px-3 py-2">
                          {ok
                            ? <span className="text-green-400 text-xs">{t('✓ Válido')}</span>
                            : <span className="text-red-400 text-xs">{allErrors.map(e => t(e as MessageKey)).join(' · ')}</span>
                          }
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}

          {saveError && (
            <p className="text-red-400 text-sm bg-red-950/50 border border-red-800 rounded-lg px-3 py-2">{saveError}</p>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-6 py-4 border-t border-gray-800 shrink-0">
          <span className="text-gray-500 text-sm">
            {rows.length > 0 ? t(rows.length === 1 ? '{count} cuenta detectada' : '{count} cuentas detectadas', { count: rows.length }) : t('Sin datos')}
          </span>
          <div className="flex gap-3">
            <button
              onClick={onClose}
              className="text-gray-400 hover:text-white text-sm px-4 py-2 rounded-lg transition-colors"
            >
              {t('Cancelar')}
            </button>
            <button
              onClick={handleCreate}
              disabled={!canCreate || saving}
              className="bg-blue-600 hover:bg-blue-500 disabled:opacity-40 disabled:cursor-not-allowed text-white text-sm font-medium px-5 py-2 rounded-lg transition-colors"
            >
              {saving ? t('Creando...') : rows.length === 0 ? t('Crear cuentas') : t(rows.length === 1 ? 'Crear {count} cuenta' : 'Crear {count} cuentas', { count: rows.length })}
            </button>
          </div>
        </div>
      </div>
    </ModalBackdrop>
  )
}
