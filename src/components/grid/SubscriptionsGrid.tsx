'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import CreateAccountModal from '@/components/CreateAccountModal'
import BulkCreateModal from '@/components/BulkCreateModal'
import AddColumnModal from '@/components/AddColumnModal'
import ConfirmDialog from '@/components/ConfirmDialog'
import TextFilter from '@/components/grid/filters/TextFilter'
import NumberDateFilter from '@/components/grid/filters/NumberDateFilter'
import { AgGridReact } from 'ag-grid-react'
import {
  ModuleRegistry,
  AllCommunityModule,
  type ColDef,
  type CellValueChangedEvent,
  type CellFocusedEvent,
  type GetRowIdParams,
  type CellContextMenuEvent,
  type RowClassParams,
  type ValueGetterParams,
  type ValueSetterParams,
  type IRowNode,
  type ITooltipParams,
} from 'ag-grid-community'
import 'ag-grid-community/styles/ag-grid.css'
import 'ag-grid-community/styles/ag-theme-alpine.css'
import { createClient } from '@/lib/supabase/client'
import type { ServiceColumn, SubscriptionRow, UserRole } from '@/types/database'

ModuleRegistry.registerModules([AllCommunityModule])


interface Props {
  rows: SubscriptionRow[]
  userRole: UserRole
  serviceId: string
  serviceName: string
}

// Colorea celdas según days_until_cut: verde >10, amarillo 1-10, rojo ≤0
const localeText = {
  // Filtros — condiciones
  filterOoo:             'Filtrar...',
  contains:              'Contiene',
  notContains:           'No contiene',
  equals:                'Igual a',
  notEqual:              'No igual a',
  startsWith:            'Comienza con',
  endsWith:              'Termina con',
  blank:                 'Vacío',
  notBlank:              'No vacío',
  lessThan:              'Menor que',
  lessThanOrEqual:       'Menor o igual que',
  greaterThan:           'Mayor que',
  greaterThanOrEqual:    'Mayor o igual que',
  inRange:               'En el rango',
  inRangeStart:          'Desde',
  inRangeEnd:            'Hasta',
  // Filtros — operadores y botones
  andCondition:          'Y',
  orCondition:           'O',
  applyFilter:           'Aplicar',
  clearFilter:           'Limpiar',
  resetFilter:           'Reiniciar',
  cancelFilter:          'Cancelar',
  searchOoo:             'Buscar...',
  // Fechas
  dateFormatOoo:         'yyyy-mm-dd',
  // Columnas y menú
  columns:               'Columnas',
  filters:               'Filtros',
  sortAscending:         'Orden ascendente',
  sortDescending:        'Orden descendente',
  columnMenuTab:         'Columna',
  filterMenuTab:         'Filtro',
  // General
  noRowsToShow:          'Sin registros',
  noMatchingRows:        'Sin coincidencias',
  loadingOoo:            'Cargando...',
  selectAll:             'Seleccionar todo',
  selectAllSearchResults:'Seleccionar resultados',
  // Paginación (por si se agrega)
  page:                  'Página',
  of:                    'de',
  to:                    'a',
  next:                  'Siguiente',
  previous:              'Anterior',
  first:                 'Primero',
  last:                  'Último',
}

import { hashUserId } from '@/lib/presenceColors'
import { formatDate as libFormatDate, daysStyle, calcDays } from '@/lib/dates'
import { hashString } from '@/lib/strings'
import { useLocale, useT } from '@/i18n/client'
import type { MessageKey } from '@/i18n/translate'

type RemoteUser = { userId: string; name: string; rowId: string; colField: string; color: string }
type PresencePayload = { userId: string; name: string; rowId: string | null; colField: string | null }
type TooltipValue = { name: string; color: string }

function RemoteUserTooltip(props: ITooltipParams<SubscriptionRow, TooltipValue>) {
  const v = props.value
  if (!v) return null
  return (
    <div style={{ backgroundColor: v.color, color: '#fff', fontSize: 11, padding: '2px 8px', borderRadius: 4, fontWeight: 700, whiteSpace: 'nowrap' }}>
      {v.name}
    </div>
  )
}

const ROW_COLORS = [
  '#dbeafe', // blue-100
  '#e0e7ff', // indigo-100
  '#ede9fe', // violet-100
  '#cffafe', // cyan-100
  '#d1fae5', // teal-100  (frío, no confundir con el verde de validación que es más saturado)
  '#e0f2fe', // sky-100
  '#f0f9ff', // light blue-50
  '#eef2ff', // indigo-50
]

function rowColorStyle(params: RowClassParams<SubscriptionRow>) {
  if (params.data?.is_bad) {
    return { backgroundColor: '#1c0505', color: '#f87171', textDecoration: 'line-through' } as const
  }
  const email = params.data?.email
  if (!email) return undefined
  return { backgroundColor: ROW_COLORS[hashString(email) % ROW_COLORS.length], color: '#111827', textDecoration: 'none' } as const
}

function formatDate(params: { value?: string | null }): string {
  return params.value ? libFormatDate(params.value) : ''
}

const daysFrom = (date: string | null | undefined) => (date ? calcDays(date) : null)
function cutDateStyle(params: { data?: SubscriptionRow })      { return daysStyle(daysFrom(params.data?.cut_date)) }
function renewalDateStyle(params: { data?: SubscriptionRow })  { return daysStyle(daysFrom(params.data?.renewal_date)) }

// Fields that live in the `subscriptions` table (keyed by `id`)
const SUBSCRIPTION_FIELDS = new Set([
  'client_name', 'phone', 'profile_number', 'pin',
  'price_client', 'start_date', 'renewal_date',
])

// Campos que requieren confirmación antes de guardar
const CONFIRM_FIELDS: Record<string, string> = {
  email:     'Correo',
  password:  'Contraseña',
  email_key: 'Clave Correo',
  phone:     'Teléfono',
  pin:       'PIN',
}

// Campos que no pueden quedar vacíos
const REQUIRED_FIELDS = new Set(['email', 'password', 'email_key', 'pin'])

const FIELD_LABELS: Record<string, string> = {
  creation_date:  'F. Creación',
  cut_date:       'F. Corte',
  email_key:      'Clave Correo',
  email:          'Correo',
  password:       'Contraseña',
  client_name:    'Cliente',
  phone:          'Teléfono',
  profile_number: 'Perfil',
  pin:            'PIN',
  start_date:     'F. Inicio',
  renewal_date:   'F. Renov.',
  price_client:   'Precio',
}

type PendingEdit = {
  field: string
  newValue: unknown
  oldValue: unknown
  row: SubscriptionRow
}

export default function SubscriptionsGrid({ rows, userRole, serviceId, serviceName }: Props) {
  const t = useT()
  const locale = useLocale()
  const isAdmin = userRole === 'admin'
  const gridRef             = useRef<AgGridReact<SubscriptionRow>>(null)
  const focusedRowIdRef     = useRef<string | null>(null)
  const myUserIdRef         = useRef<string>('')
  const myNameRef           = useRef<string>('')
  const remoteSelectionsRef = useRef<Map<string, RemoteUser>>(new Map())
  const gridPresenceRef     = useRef<{ track: (s: PresencePayload) => void } | null>(null)
  const presenceDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const gridWrapperRef = useRef<HTMLDivElement>(null)
  const [rowData, setRowData] = useState<SubscriptionRow[]>(rows)
  const [showModal, setShowModal]                     = useState(false)
  const [showBulkModal, setShowBulkModal]             = useState(false)
  const [showAddColumn, setShowAddColumn]             = useState(false)
  const [serviceColumns, setServiceColumns]           = useState<ServiceColumn[]>([])
  const [pendingEdit, setPendingEdit]                 = useState<PendingEdit | null>(null)
  const [, setRemoteSelectionsState] = useState<Map<string, RemoteUser>>(new Map())
  const [filterProvider, setFilterProvider]           = useState('')
  const [copyTextModal, setCopyTextModal]             = useState<{ text: string; phone: string; label: string } | null>(null)
  const [copied, setCopied]                           = useState(false)

  // Cargar columnas dinámicas del servicio
  useEffect(() => {
    const supabase = createClient()
    supabase
      .from('service_columns')
      .select('*')
      .eq('service_id', serviceId)
      .order('position', { ascending: true })
      .then(({ data }) => { if (data) setServiceColumns(data as ServiceColumn[]) })
  }, [serviceId])

  // El Realtime maneja el INSERT en la grilla; onSuccess solo sirve para cerrar el modal
  const handleNewRows = useCallback((_rows: SubscriptionRow[]) => {}, [])

  const handleBulkSuccess = useCallback(async () => {
    const supabase = createClient()
    const { data } = await supabase
      .from('subscriptions_view')
      .select('*')
      .ilike('service_name', serviceName)
      .order('provider_name',  { ascending: true, nullsFirst: false })
      .order('email',          { ascending: true })
      .order('profile_number', { ascending: true })
    if (data) setRowData(data as SubscriptionRow[])
  }, [serviceName])

  type ConfirmState =
    | { type: 'delete-row';     row: SubscriptionRow }
    | { type: 'delete-account'; row: SubscriptionRow }

  const [confirmState, setConfirmState] = useState<ConfirmState | null>(null)
  const [whatsAppSubmenuOpen, setWhatsAppSubmenuOpen] = useState(false)
  const [notification, setNotification] = useState<{ message: string; type: 'success' | 'error' } | null>(null)

  const handleAddRow = useCallback(async (row: SubscriptionRow) => {
    let maxProfile = 0
    gridRef.current?.api.forEachNode(node => {
      if (node.data?.account_id === row.account_id && node.data.profile_number) {
        maxProfile = Math.max(maxProfile, node.data.profile_number)
      }
    })
    const supabase = createClient()
    await supabase
      .from('subscriptions')
      .insert({ account_id: row.account_id, profile_number: maxProfile + 1 })
    // Refetch directo — no depender de Realtime
    const { data } = await supabase
      .from('subscriptions_view')
      .select('*')
      .ilike('service_name', serviceName)
      .order('provider_name',  { ascending: true, nullsFirst: false })
      .order('email',          { ascending: true })
      .order('profile_number', { ascending: true })
    if (data) setRowData(data as SubscriptionRow[])
  }, [serviceName])

  const logChange = useCallback((fieldLabel: string, oldValue: unknown, newValue: unknown, row: SubscriptionRow, changeType: 'create' | 'update' | 'delete' = 'update') => {
    if (!myUserIdRef.current) return
    const supabase = createClient()
    supabase.from('subscription_change_log').insert({
      subscription_id:    row.id,
      service_name:       serviceName,
      changed_by_user_id: myUserIdRef.current,
      changed_by_name:    myNameRef.current,
      field_label:        fieldLabel,
      old_value:          oldValue !== null && oldValue !== undefined ? String(oldValue) : null,
      new_value:          newValue !== null && newValue !== undefined ? String(newValue) : null,
      change_type:        changeType,
    }).then()
  }, [serviceName])

  const handleDeleteRow = useCallback(async () => {
    if (confirmState?.type !== 'delete-row') return
    logChange('Perfil eliminado', `Perfil ${confirmState.row.profile_number ?? '—'} — ${confirmState.row.email}`, null, confirmState.row, 'delete')
    const supabase = createClient()
    await supabase.from('subscriptions').delete().eq('id', confirmState.row.id)
    setConfirmState(null)
    const { data } = await supabase
      .from('subscriptions_view').select('*')
      .ilike('service_name', serviceName)
      .order('provider_name',  { ascending: true, nullsFirst: false })
      .order('email',          { ascending: true })
      .order('profile_number', { ascending: true })
    if (data) setRowData(data as SubscriptionRow[])
  }, [confirmState, serviceName])

  const handleToggleBad = useCallback(async (row: SubscriptionRow) => {
    setContextMenu(null)
    const newValue = !row.is_bad
    const supabase = createClient()
    await supabase.from('accounts').update({ is_bad: newValue }).eq('id', row.account_id)
    logChange('Cuenta inactiva', String(row.is_bad), String(newValue), row)
  }, [logChange])

  const handleDeleteAccount = useCallback(async () => {
    if (confirmState?.type !== 'delete-account') return
    logChange('Cuenta eliminada', confirmState.row.email, null, confirmState.row, 'delete')
    const supabase = createClient()
    await supabase.from('subscriptions').delete().eq('account_id', confirmState.row.account_id)
    await supabase.from('accounts').delete().eq('id', confirmState.row.account_id)
    setConfirmState(null)
    const { data } = await supabase
      .from('subscriptions_view').select('*')
      .ilike('service_name', serviceName)
      .order('provider_name',  { ascending: true, nullsFirst: false })
      .order('email',          { ascending: true })
      .order('profile_number', { ascending: true })
    if (data) setRowData(data as SubscriptionRow[])
  }, [confirmState, serviceName])

  const WHATSAPP_OPTIONS = [
    { type: 'activacion',    label: t('Activación completa'),    icon: '✅' },
    { type: 'bienvenida',    label: t('Bienvenida simple'),      icon: '✉️' },
    { type: 'actualizacion', label: t('Actualización de cuenta'),icon: '🔄' },
    { type: 'cambio_clave',  label: t('Cambio de contraseña'),   icon: '🔐' },
    { type: 'vence_manana',  label: t('Vence mañana'),           icon: '📅' },
    { type: 'por_vencer',    label: t('Por vencer'),             icon: '⏰' },
  ] as const

  type WhatsAppType = typeof WHATSAPP_OPTIONS[number]['type']

  function buildWhatsAppMessage(type: WhatsAppType, row: SubscriptionRow): string {
    const servicio = row.service_name
    const correo   = row.email_key ?? row.email
    const clave    = row.password
    const perfil   = row.profile_number != null ? String(row.profile_number) : ''
    const pin      = row.pin ?? ''
    const nombre   = row.client_name ?? ''
    const fecha    = row.renewal_date
      ? (() => { const [y,m,d] = row.renewal_date!.split('-'); return `${d}-${m}-${y}` })()
      : ''

    switch (type) {
      case 'activacion':
        return [
          t('Tu cuenta *{service}* está activa ✅', { service: servicio }),
          `✉: ${correo}`,
          `🔐: ${clave}`,
          ...(perfil ? [`👤: ${perfil}`] : []),
          ...(pin    ? [`🔑: ${pin}`]    : []),
          '',
          ...(fecha  ? [t('📅: F. VENCIMIENTO: *{date}*', { date: fecha })] : []),
          '',
          t('🧾: Condiciones del servicio:'),
          t('❎: Cuenta para 1 dispositivo'),
          t('❎: No compartir la cuenta 🧾'),
          t('❎: No eliminar perfiles 👥'),
          '',
          t('*_Disfruta tu compra_*'),
        ].join('\n')

      case 'bienvenida':
        return [
          t('Tu cuenta *{service}* está activa ✅', { service: servicio }),
          `✉: ${correo}`,
          `🔐: ${clave}`,
          '',
          ...(fecha ? [t('📅: F. VENCIMIENTO: *{date}*', { date: fecha })] : []),
          '',
          t('*_Disfruta tu compra_*'),
        ].join('\n')

      case 'actualizacion':
        return [
          t('Hola! Informarte que hemos actualizado tu cuenta *{service}* debido a algunos inconvenientes por los que pasa la plataforma', { service: servicio }),
          t('_Por favor usa la siguiente:_ ⤵️'),
          `✉: ${correo}`,
          `🔐: ${clave}`,
          ...(perfil ? [`👤: ${perfil}`] : []),
          ...(pin    ? [`🔑: ${pin}`]    : []),
          t('_Disculpa los inconvenientes que te pueda causar, gracias_'),
        ].join('\n')

      case 'cambio_clave':
        return [
          t('Informarte que hemos cambiado la *contraseña* de tu cuenta *{service}*', { service: servicio }),
          `✉️: ${correo}`,
          `🔐: *${clave}*`,
          ...(perfil ? [`👤: ${perfil}`] : []),
          ...(pin    ? [`🔑: ${pin}`]    : []),
          '',
          t('📢: _la cuenta es la misma, solo es cambio de clave._'),
          '',
          t('_Disculpa los inconvenientes, gracias_'),
        ].join('\n')

      case 'vence_manana':
        return [
          t('*¡Hola{name}!* 👋🏼 Tu suscripción:', { name: nombre ? ` ${nombre}` : '' }),
          `📺: ${servicio}`,
          `✉: ${correo}`,
          t('📆: *Finaliza* en *MAÑANA*'),
          '',
          t('_Si deseas renovar solo debes realizar el pago correspondiente *antes o el día de vencimiento*_'),
        ].join('\n')

      case 'por_vencer':
        return [
          t('*¡Hola{name}!* 🙋🏽‍♂️', { name: nombre ? ` ${nombre}` : '' }),
          t('🚀 Tu suscripción *{service}*', { service: servicio }),
          `📧: ${correo}`,
          '',
          t('🕒 *ESTÁ A PUNTO DE FINALIZAR*'),
          '',
          t('_¡AVISANOS SI DESEAS RENOVAR!_'),
        ].join('\n')
    }
  }

  const VENCIMIENTO_TYPES = new Set<WhatsAppType>(['vence_manana', 'por_vencer'])

  const handleSendWhatsApp = useCallback((row: SubscriptionRow, type: WhatsAppType) => {
    setContextMenu(null)
    setWhatsAppSubmenuOpen(false)
    const phone = row.phone!.replace(/\D/g, '')
    const text  = buildWhatsAppMessage(type, row)
    if (VENCIMIENTO_TYPES.has(type)) {
      window.open(`https://api.whatsapp.com/send?phone=${phone}&text=${encodeURIComponent(text)}`, '_blank')
    } else {
      const label = WHATSAPP_OPTIONS.find(o => o.type === type)?.label ?? type
      setCopyTextModal({ text, phone, label })
      setCopied(false)
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (!notification) return
    const t = setTimeout(() => setNotification(null), 3000)
    return () => clearTimeout(t)
  }, [notification])

  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; row: SubscriptionRow } | null>(null)

  // Cierra el menú al hacer mousedown fuera — dispara antes que contextmenu,
  // así un click derecho en otra celda cierra este y abre el nuevo
  useEffect(() => {
    if (!contextMenu) return
    const handler = () => { setContextMenu(null); setWhatsAppSubmenuOpen(false) }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [contextMenu])

  const getRowClass = useCallback((params: RowClassParams<SubscriptionRow>) =>
    params.node.id === focusedRowIdRef.current ? 'row-focused' : undefined
  , [])

  const onCellFocused = useCallback((e: CellFocusedEvent) => {
    const api = gridRef.current?.api
    if (!api) return
    const newId = e.rowIndex !== null ? (api.getDisplayedRowAtIndex(e.rowIndex)?.id ?? null) : null

    // Resaltado local
    if (newId !== focusedRowIdRef.current) {
      const prevNode = focusedRowIdRef.current ? api.getRowNode(focusedRowIdRef.current) : null
      focusedRowIdRef.current = newId
      const newNode  = newId ? api.getRowNode(newId) : null
      const toRedraw = [prevNode, newNode].filter(Boolean) as NonNullable<typeof prevNode>[]
      if (toRedraw.length) api.redrawRows({ rowNodes: toRedraw })
    }

    // Presence — debounced 300ms para no saturar el canal
    if (presenceDebounceRef.current) clearTimeout(presenceDebounceRef.current)
    presenceDebounceRef.current = setTimeout(() => {
      gridPresenceRef.current?.track({
        userId:   myUserIdRef.current,
        name:     myNameRef.current,
        rowId:    newId,
        colField: typeof e.column === 'string' ? e.column : (e.column?.getColId() ?? null),
      })
    }, 300)
  }, [])

  const onCellContextMenu = useCallback((e: CellContextMenuEvent<SubscriptionRow>) => {
    e.event?.preventDefault()
    if (!e.data) return
    const mouse = e.event as MouseEvent
    setContextMenu({ x: mouse.clientX, y: mouse.clientY, row: e.data })
  }, [])

  // Presence: sincroniza selección de celda con otros usuarios en la misma vista
  useEffect(() => {
    // Guard: si ya hay un canal activo no re-ejecutar (ej. StrictMode second-mount)
    if (gridPresenceRef.current) return

    const supabase = createClient()
    let channel: ReturnType<typeof supabase.channel> | undefined
    let cancelled = false

    async function setup() {
      const { data: { user } } = await supabase.auth.getUser()
      if (cancelled || !user) return

      const { data: profile } = await supabase
        .from('user_profiles').select('full_name').eq('id', user.id).single()

      myUserIdRef.current = user.id
      myNameRef.current   = profile?.full_name ?? user.email ?? user.id

      if (cancelled) return
      channel = supabase.channel(`presence:grid-${serviceName}`)
      gridPresenceRef.current = {
        track: (s: PresencePayload) => { channel?.track(s) },
      }

      // Ultima posicion conocida por usuario para el scroll del avatar
      const lastKnownPos = new Map<string, { rowId: string; colField: string | null }>()

      function sync() {
        if (!channel) return
        const state = channel.presenceState<PresencePayload>()
        const newMap = new Map<string, RemoteUser>()
        const allRemote: { userId: string; name: string; color: string; rowId: string | null; colField: string | null }[] = []

        Object.values(state).flat().forEach(entry => {
          if (entry.userId === myUserIdRef.current) return
          const color = hashUserId(entry.userId)
          // Actualizar ultima posicion conocida si viene con rowId
          if (entry.rowId) lastKnownPos.set(entry.userId, { rowId: entry.rowId, colField: entry.colField ?? null })
          const known = lastKnownPos.get(entry.userId) ?? null
          // Para avatares: todos los remotos, con ultima posicion conocida como fallback
          allRemote.push({ userId: entry.userId, name: entry.name, color, rowId: known?.rowId ?? null, colField: known?.colField ?? null })
          // Para grid: solo los que tienen fila seleccionada actualmente
          if (!entry.rowId) return
          newMap.set(entry.userId, {
            userId:   entry.userId,
            name:     entry.name,
            rowId:    entry.rowId,
            colField: entry.colField ?? '',
            color,
          })
        })

        // Notifica a ServicePresenceAvatars sin crear otro canal
        window.dispatchEvent(new CustomEvent('grid-presence-update', {
          detail: { serviceName, users: allRemote },
        }))

        // Redibuja solo las filas afectadas
        const changedIds = new Set<string>()
        remoteSelectionsRef.current.forEach(u => changedIds.add(u.rowId))
        newMap.forEach(u => changedIds.add(u.rowId))

        remoteSelectionsRef.current = newMap
        setRemoteSelectionsState(new Map(newMap))

        const api = gridRef.current?.api
        if (api && changedIds.size > 0) {
          const nodes: IRowNode[] = []
          api.forEachNode(n => { if (n.id && changedIds.has(n.id)) nodes.push(n) })
          if (nodes.length) api.redrawRows({ rowNodes: nodes })
        }
      }

      channel
        .on('presence', { event: 'sync'  }, sync)
        .on('presence', { event: 'join'  }, sync)
        .on('presence', { event: 'leave' }, sync)
        .subscribe(async (status) => {
          if (status === 'SUBSCRIBED') {
            await channel!.track({
              userId: myUserIdRef.current,
              name:   myNameRef.current,
              rowId:  null,
              colField: null,
            })
          }
        })
    }

    setup()
    return () => {
      cancelled = true
      gridPresenceRef.current = null
      if (channel) supabase.removeChannel(channel)
    }
  }, [serviceName])

  // Scroll al usuario remoto al hacer click en su avatar
  useEffect(() => {
    function handler(e: Event) {
      const { serviceName: sn, rowId, colField } = (e as CustomEvent<{ serviceName: string; userId: string; rowId: string; colField: string | null }>).detail
      if (sn !== serviceName) return
      const api = gridRef.current?.api
      if (!api) return
      let target: IRowNode | null = null
      api.forEachNode(n => { if (n.id === rowId) target = n })
      if (!target) return
      api.ensureNodeVisible(target, 'middle')
      if (colField) api.ensureColumnVisible(colField)
    }
    window.addEventListener('grid-presence-focus', handler)
    return () => window.removeEventListener('grid-presence-focus', handler)
  }, [serviceName])

  // Realtime: re-fetch completo al detectar cualquier cambio en subscriptions o accounts
  useEffect(() => {
    const supabase = createClient()
    let channel: ReturnType<typeof supabase.channel> | null = null

    async function refetch() {
      const { data } = await supabase
        .from('subscriptions_view')
        .select('*')
        .ilike('service_name', serviceName)
        .order('creation_date',  { ascending: true })
        .order('email',          { ascending: true })
        .order('profile_number', { ascending: true })
      if (data) setRowData(data as SubscriptionRow[])
    }

    async function setup() {
      // Esperar sesión activa antes de subscribir — necesario para que RLS
      // use el JWT del usuario y no el rol anon
      const { data: { session } } = await supabase.auth.getSession()
      if (!session) { console.warn('[Realtime] sin sesión, no se subscribe'); return }

      channel = supabase
        .channel(`grid-realtime-${serviceName}`)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'subscriptions' }, refetch)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'accounts'      }, refetch)
        .subscribe((status, err) => {
          if (err) console.error('[Realtime] error:', status, err)
          else     console.log('[Realtime] status:', status)
        })
    }

    setup()
    return () => { if (channel) supabase.removeChannel(channel) }
  }, [serviceName])

  const saveMetadata = useCallback(async (key: string, newValue: unknown, oldValue: unknown, row: SubscriptionRow) => {
    const supabase = createClient()
    await supabase
      .from('subscriptions')
      .update({ metadata: { ...(row.metadata ?? {}), [key]: newValue } })
      .eq('id', row.id)
    const col = serviceColumns.find(c => c.key === key)
    logChange(col?.label ?? key, oldValue, newValue, row)
  }, [logChange, serviceColumns])

  const saveEdit = useCallback(async (field: string, newValue: unknown, oldValue: unknown, row: SubscriptionRow) => {
    const supabase = createClient()
    if (SUBSCRIPTION_FIELDS.has(field)) {
      await supabase.from('subscriptions').update({ [field]: newValue }).eq('id', row.id)
    } else {
      await supabase.from('accounts').update({ [field]: newValue }).eq('id', row.account_id)
    }
    logChange(FIELD_LABELS[field] ?? field, oldValue, newValue, row)
  }, [logChange])

  const onCellValueChanged = useCallback((e: CellValueChangedEvent<SubscriptionRow>) => {
    const colId = e.colDef.colId ?? e.colDef.field ?? ''

    // Columna dinámica (metadata)
    if (colId.startsWith('meta__')) {
      const key = colId.slice(6)
      saveMetadata(key, e.newValue, e.oldValue, e.data)
      return
    }

    const field = e.colDef.field!
    const isEmpty = e.newValue === null || e.newValue === undefined || String(e.newValue).trim() === ''

    if (REQUIRED_FIELDS.has(field) && isEmpty) {
      gridRef.current?.api.applyTransaction({
        update: [{ ...e.data, [field]: e.oldValue }],
      })
      return
    }

    if (field in CONFIRM_FIELDS) {
      if (field === 'password') {
        saveEdit(field, e.newValue, e.oldValue, e.data)
        return
      }
      setPendingEdit({ field, newValue: e.newValue, oldValue: e.oldValue, row: e.data })
      return
    }

    saveEdit(field, e.newValue, e.oldValue, e.data)
  }, [saveEdit, saveMetadata])

  const handleConfirmEdit = useCallback(async () => {
    if (!pendingEdit) return
    await saveEdit(pendingEdit.field, pendingEdit.newValue, pendingEdit.oldValue, pendingEdit.row)
    setPendingEdit(null)
  }, [pendingEdit, saveEdit])

  const handleCancelEdit = useCallback(() => {
    if (!pendingEdit) return
    // Revertir el valor en la grilla
    gridRef.current?.api.applyTransaction({
      update: [{ ...pendingEdit.row, [pendingEdit.field]: pendingEdit.oldValue }],
    })
    setPendingEdit(null)
  }, [pendingEdit])


  const getRowStyleWithPresence = useCallback((params: RowClassParams<SubscriptionRow>) => {
    const base   = rowColorStyle(params)
    const remote = [...remoteSelectionsRef.current.values()].find(u => u.rowId === params.node.id)
    if (!remote) return base
    return { ...base, backgroundColor: remote.color + '44', boxShadow: `inset 0 0 0 2px ${remote.color}` }
  }, [])

  const getRowId = useCallback(
    (params: GetRowIdParams<SubscriptionRow>) => params.data.id,
    []
  )

  const providerOptions = useMemo(() => {
    const names = new Set<string>()
    for (const r of rowData) { if (r.provider_name) names.add(r.provider_name) }
    return [...names].sort()
  }, [rowData])

  const isExternalFilterPresent = useCallback(() => filterProvider !== '', [filterProvider])
  const doesExternalFilterPass  = useCallback(
    (node: IRowNode<SubscriptionRow>) => node.data?.provider_name === filterProvider,
    [filterProvider],
  )

  useEffect(() => {
    gridRef.current?.api?.onFilterChanged()
  }, [filterProvider])

  const columnDefs = useMemo<ColDef<SubscriptionRow>[]>(() => {
    const text   = { filter: TextFilter }
    const num    = { filter: NumberDateFilter, filterParams: { type: 'number' } }
    const date   = { filter: NumberDateFilter, filterParams: { type: 'date'   }, valueFormatter: formatDate, cellDataType: 'dateString' as const }

    const staticCols: ColDef<SubscriptionRow>[] = [
      { field: 'creation_date',  headerName: t('F. Creación'),  editable: isAdmin, width: 120, ...date },
      { field: 'cut_date',       headerName: t('F. Corte'),     editable: isAdmin, width: 110, cellStyle: cutDateStyle,     ...date },
      { field: 'days_until_cut', valueGetter: p => daysFrom(p.data?.cut_date), headerName: t('D. Falta'),     editable: false,   width: 90,  cellStyle: cutDateStyle,     ...num  },
      { field: 'provider_name',  headerName: t('Proveedor'),    editable: false,   width: 130, sort: 'asc', sortIndex: 0, ...text },
      { field: 'email_key',      headerName: t('Clave Correo'), editable: true,    width: 130, ...text },
      { field: 'email',          headerName: t('Correo'),       editable: true,    width: 200, sort: 'asc', sortIndex: 1, ...text },
      { field: 'password',       headerName: t('Contraseña'),   editable: true,    width: 130, ...text },
      { field: 'client_name',    headerName: t('Cliente'),      editable: true,    width: 160, ...text },
      { field: 'phone',          headerName: t('Teléfono'),     editable: true,    width: 140, ...text },
      { field: 'profile_number', headerName: t('Perfil'),       editable: true,    width: 80,  ...num  },
      { field: 'pin',            headerName: t('PIN'),          editable: true,    width: 90,  ...text },
      { field: 'start_date',     headerName: t('F. Inicio'),    editable: true,    width: 110, ...date },
      { field: 'renewal_date',   headerName: t('F. Renov.'),    editable: true,    width: 110, cellStyle: renewalDateStyle, ...date },
      { field: 'days_remaining', valueGetter: p => daysFrom(p.data?.renewal_date), headerName: t('D. Restantes'), editable: false,   width: 110, cellStyle: renewalDateStyle, ...num  },
    ]

    const dynamicCols: ColDef<SubscriptionRow>[] = serviceColumns.map(col => ({
      colId:      `meta__${col.key}`,
      headerName: col.label,
      editable:   true,
      width:      130,
      ...(col.type === 'number' ? { ...num } : col.type === 'date' ? { ...date } : { ...text }),
      valueGetter: (p: ValueGetterParams<SubscriptionRow>) => p.data?.metadata?.[col.key],
      valueSetter: (p: ValueSetterParams<SubscriptionRow>) => {
        if (!p.data.metadata) p.data.metadata = {}
        p.data.metadata[col.key] = p.newValue
        return true
      },
    }))

    return [...staticCols, ...dynamicCols]
  }, [isAdmin, serviceColumns, t])

  const defaultColDef = useMemo<ColDef>(() => ({
    sortable: true,
    resizable: true,
    suppressMovable: false,
    tooltipComponent: RemoteUserTooltip,
    tooltipValueGetter: (p): TooltipValue | undefined => {
      // Prioridad 1: usuario remoto viendo la misma fila
      const remote = [...remoteSelectionsRef.current.values()].find(u => u.rowId === p.node?.id)
      if (remote) {
        const name = remote.name.includes('@') ? remote.name.split('@')[0] : remote.name
        return { name, color: remote.color }
      }
      // Prioridad 2: cuenta marcada como mala
      if (p.data?.is_bad) return { name: t('Cuenta mala'), color: '#7f1d1d' }
      return undefined
    },
  }), [t])

  return (
    <div className="flex flex-col flex-1 min-h-0 w-full overflow-hidden">
      {notification && (
        <div className={`fixed bottom-6 right-6 z-50 px-4 py-3 rounded-lg text-sm font-medium shadow-lg transition-all ${
          notification.type === 'success' ? 'bg-green-800 text-green-100' : 'bg-red-800 text-red-100'
        }`}>
          {notification.message}
        </div>
      )}
      <div className="flex items-center justify-between gap-2 px-6">
        <div className="flex items-center gap-2">
          {providerOptions.length > 0 && (
            <select
              value={filterProvider}
              onChange={e => setFilterProvider(e.target.value)}
              className="bg-gray-800 text-gray-300 text-sm rounded-lg px-3 py-1.5 border border-gray-700 outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="">{t('Todos los proveedores')}</option>
              {providerOptions.map(p => <option key={p} value={p}>{p}</option>)}
            </select>
          )}
          {filterProvider && (
            <button
              onClick={() => setFilterProvider('')}
              className="text-sm text-gray-500 hover:text-gray-300 transition-colors"
            >
              {t('Limpiar')}
            </button>
          )}
        </div>
        {isAdmin && (
          <div className="flex gap-2">
            <button
              onClick={() => setShowBulkModal(true)}
              className="bg-gray-700 hover:bg-gray-600 text-white text-sm font-medium rounded-lg px-4 py-2 transition-colors"
            >
              {t('+ Carga masiva')}
            </button>
            <button
              onClick={() => setShowModal(true)}
              className="bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium rounded-lg px-4 py-2 transition-colors"
            >
              {t('+ Nueva cuenta')}
            </button>
          </div>
        )}
      </div>

      <div ref={gridWrapperRef} className="ag-theme-alpine-dark flex-1 min-h-0 py-6">
        <AgGridReact<SubscriptionRow>
          ref={gridRef}
          rowData={rowData}
          columnDefs={columnDefs}
          defaultColDef={defaultColDef}
          tooltipShowDelay={0}
          tooltipHideDelay={3000}
          getRowId={getRowId}
          onCellValueChanged={onCellValueChanged}
          onCellContextMenu={onCellContextMenu}
          getRowStyle={getRowStyleWithPresence}
          getRowClass={getRowClass}
          onCellFocused={onCellFocused}
          isExternalFilterPresent={isExternalFilterPresent}
          doesExternalFilterPass={doesExternalFilterPass}
          preventDefaultOnContextMenu
          localeText={locale === 'es' ? localeText : undefined}
          stopEditingWhenCellsLoseFocus
          animateRows
          domLayout="normal"
        />
      </div>

      {contextMenu && (
        <>
          <div
            className="fixed z-50 bg-gray-900 border border-gray-700 rounded-lg shadow-2xl py-1 min-w-44"
            style={{ top: contextMenu.y, left: contextMenu.x }}
            onMouseDown={e => e.nativeEvent.stopImmediatePropagation()}
          >
            {contextMenu.row.phone && (
              <>
                <button
                  className="w-full text-left px-4 py-2 text-sm text-green-400 hover:bg-gray-700 transition-colors flex items-center justify-between"
                  onClick={() => setWhatsAppSubmenuOpen(o => !o)}
                >
                  <span>{t('Enviar WhatsApp')}</span>
                  <span className="ml-2 text-xs opacity-60">{whatsAppSubmenuOpen ? '▲' : '▼'}</span>
                </button>
                {whatsAppSubmenuOpen && WHATSAPP_OPTIONS.map(opt => (
                  <button
                    key={opt.type}
                    className="w-full text-left pl-7 pr-4 py-1.5 text-sm text-green-300 hover:bg-gray-700 transition-colors"
                    onClick={() => handleSendWhatsApp(contextMenu.row, opt.type)}
                  >
                    {opt.icon} {opt.label}
                  </button>
                ))}
              </>
            )}

            <button
              className="w-full text-left px-4 py-2 text-sm text-gray-200 hover:bg-gray-700 transition-colors"
              onClick={() => { handleAddRow(contextMenu.row); setContextMenu(null) }}
            >
              {t('Nuevo perfil')}
            </button>

            {isAdmin && (
              <button
                className="w-full text-left px-4 py-2 text-sm text-gray-200 hover:bg-gray-700 transition-colors"
                onClick={() => { setShowAddColumn(true); setContextMenu(null) }}
              >
                {t('Nueva columna')}
              </button>
            )}

            <button
              className={`w-full text-left px-4 py-2 text-sm transition-colors ${contextMenu.row.is_bad ? 'text-gray-400 hover:bg-gray-700' : 'text-red-400 hover:bg-gray-700'}`}
              onClick={() => handleToggleBad(contextMenu.row)}
            >
              {contextMenu.row.is_bad ? t('✓ Desmarcar cuenta mala') : t('✕ Marcar cuenta como mala')}
            </button>

            <div className="border-t border-gray-700 my-1" />

            <button
              className="w-full text-left px-4 py-2 text-sm text-red-400 hover:bg-gray-700 transition-colors"
              onClick={() => { setConfirmState({ type: 'delete-row', row: contextMenu.row }); setContextMenu(null) }}
            >
              {t('Eliminar perfil')}
            </button>

            {isAdmin && (
              <button
                className="w-full text-left px-4 py-2 text-sm text-red-400 hover:bg-gray-700 transition-colors"
                onClick={() => { setConfirmState({ type: 'delete-account', row: contextMenu.row }); setContextMenu(null) }}
              >
                {t('Eliminar cuenta')}
              </button>
            )}
          </div>
        </>
      )}

      {pendingEdit && (
        <ConfirmDialog
          title={t('Modificar {field}', { field: t(CONFIRM_FIELDS[pendingEdit.field] as MessageKey) })}
          description={t('¿Cambiar de "{from}" a "{to}"?', { from: String(pendingEdit.oldValue ?? ''), to: String(pendingEdit.newValue ?? '') })}
          confirmLabel={t('Guardar')}
          onConfirm={handleConfirmEdit}
          onClose={handleCancelEdit}
        />
      )}

      {confirmState?.type === 'delete-row' && (
        <ConfirmDialog
          title={t('Eliminar perfil')}
          description={t('¿Eliminar el perfil {profile} de {email}?', { profile: confirmState.row.profile_number ?? '', email: confirmState.row.email })}
          confirmLabel={t('Eliminar')}
          danger
          onConfirm={handleDeleteRow}
          onClose={() => setConfirmState(null)}
        />
      )}

      {confirmState?.type === 'delete-account' && (
        <ConfirmDialog
          title={t('Eliminar cuenta')}
          description={t('¿Eliminar la cuenta {email} y todos sus perfiles? Esta acción no se puede deshacer.', { email: confirmState.row.email })}
          confirmLabel={t('Eliminar cuenta')}
          danger
          onConfirm={handleDeleteAccount}
          onClose={() => setConfirmState(null)}
        />
      )}

      {showModal && (
        <CreateAccountModal
          serviceId={serviceId}
          serviceName={serviceName}
          onSuccess={handleNewRows}
          onClose={() => setShowModal(false)}
        />
      )}

      {showBulkModal && (
        <BulkCreateModal
          serviceId={serviceId}
          serviceName={serviceName}
          onSuccess={handleBulkSuccess}
          onClose={() => setShowBulkModal(false)}
        />
      )}

      {showAddColumn && (
        <AddColumnModal
          serviceId={serviceId}
          existingKeys={serviceColumns.map(c => c.key)}
          nextPosition={serviceColumns.length}
          onSuccess={col => setServiceColumns(prev => [...prev, col])}
          onClose={() => setShowAddColumn(false)}
        />
      )}

      {copyTextModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60">
          <div className="bg-gray-900 border border-gray-700 rounded-2xl p-6 w-130 flex flex-col gap-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="text-white font-semibold text-lg">{copyTextModal.label}</h2>
              <button
                onClick={() => setCopyTextModal(null)}
                className="text-gray-500 hover:text-white text-2xl leading-none transition-colors"
              >
                ×
              </button>
            </div>

            <pre className="bg-gray-800 border border-gray-700 rounded-xl p-4 text-sm text-gray-200 whitespace-pre-wrap font-sans overflow-auto max-h-[60vh]">
              {copyTextModal.text}
            </pre>

            <div className="flex gap-3 justify-end">
              <button
                onClick={() => setCopyTextModal(null)}
                className="text-gray-400 hover:text-white text-sm px-4 py-2 rounded-lg transition-colors"
              >
                {t('Cerrar')}
              </button>
              <button
                onClick={() => {
                  navigator.clipboard.writeText(copyTextModal.text)
                  setCopied(true)
                  setTimeout(() => setCopied(false), 2000)
                }}
                className={`text-sm font-medium px-5 py-2 rounded-lg transition-colors ${
                  copied
                    ? 'bg-green-700 text-green-100'
                    : 'bg-blue-600 hover:bg-blue-500 text-white'
                }`}
              >
                {copied ? t('✓ Copiado') : t('Copiar texto')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
