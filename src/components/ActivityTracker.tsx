'use client'

import { useEffect, useRef } from 'react'
import { createClient } from '@/lib/supabase/client'

export default function ActivityTracker() {
  const logIdRef = useRef<string | null>(null)

  useEffect(() => {
    const supabase = createClient()
    let channel: ReturnType<typeof supabase.channel> | undefined
    let cancelled = false

    async function connect() {
      const { data: { user } } = await supabase.auth.getUser()
      if (cancelled || !user) return

      const { data: profile } = await supabase
        .from('user_profiles')
        .select('full_name')
        .eq('id', user.id)
        .single()

      if (cancelled) return

      const name = profile?.full_name ?? user.email ?? user.id

      // Registro histórico en activity_log
      const stored = sessionStorage.getItem('activity_log_id')
      if (stored) {
        logIdRef.current = stored
      } else {
        const { error: insertError } = await supabase
          .from('activity_log')
          .insert({ user_id: user.id })
        if (cancelled) return
        if (insertError) { console.error('[ActivityTracker] insert:', insertError.message); return }

        const { data, error: selectError } = await supabase
          .from('activity_log')
          .select('id')
          .eq('user_id', user.id)
          .is('disconnected_at', null)
          .order('connected_at', { ascending: false })
          .limit(1)
          .single()
        if (cancelled) return
        if (selectError) { console.error('[ActivityTracker] select:', selectError.message); return }
        if (!data) return
        logIdRef.current = data.id
        sessionStorage.setItem('activity_log_id', data.id)
      }

      // Presence global — nombre único por mount para evitar colisión en StrictMode
      channel = supabase.channel('presence:activity')
      channel
        .on('presence', { event: 'sync' }, () => {})
        .subscribe(async (status) => {
          if (status === 'SUBSCRIBED') {
            await channel!.track({ userId: user.id, name })
          }
        })

      // Heartbeat: actualiza last_seen cada 60s para detectar cierres abruptos
      async function heartbeat() {
        if (cancelled || !logIdRef.current) return
        await supabase
          .from('activity_log')
          .update({ last_seen: new Date().toISOString() })
          .eq('id', logIdRef.current)
      }
      heartbeat()
      const heartbeatInterval = setInterval(heartbeat, 60_000)
      return () => clearInterval(heartbeatInterval)
    }

    connect()

    function handleUnload() {
      if (!logIdRef.current) return
      sessionStorage.removeItem('activity_log_id')
      fetch('/api/activity/disconnect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: logIdRef.current }),
        keepalive: true,
      })
    }

    window.addEventListener('beforeunload', handleUnload)
    return () => {
      cancelled = true
      window.removeEventListener('beforeunload', handleUnload)
      handleUnload()
      if (channel) supabase.removeChannel(channel)
    }
  }, [])

  return null
}
