'use client'

import { useEffect } from 'react'
import { useRouter, usePathname } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'

const INACTIVITY_LIMIT = 2 * 60 * 60 * 1000 // 2 horas en ms
const LAST_ACTIVITY_KEY = 'last_activity_at'
const CHECK_INTERVAL    = 60_000              // revisar cada minuto

export default function SessionGuard() {
  const router   = useRouter()
  const pathname = usePathname()

  useEffect(() => {
    if (pathname === '/login') return

    const supabase = createClient()

    // Marcar actividad (throttled: escribe como máximo una vez por minuto)
    let throttleTimer: ReturnType<typeof setTimeout> | null = null
    function handleActivity() {
      if (throttleTimer) return
      localStorage.setItem(LAST_ACTIVITY_KEY, Date.now().toString())
      throttleTimer = setTimeout(() => { throttleTimer = null }, 60_000)
    }

    const events = ['mousemove', 'keydown', 'click', 'scroll', 'touchstart'] as const
    events.forEach(ev => window.addEventListener(ev, handleActivity, { passive: true }))

    // Comprobar inactividad — cierra sesión si superó el límite
    async function checkInactivity() {
      const raw = localStorage.getItem(LAST_ACTIVITY_KEY)
      if (!raw) return // sin registro → sesión recién iniciada, no actuar aún
      if (Date.now() - parseInt(raw, 10) > INACTIVITY_LIMIT) {
        localStorage.removeItem(LAST_ACTIVITY_KEY)
        await supabase.auth.signOut()
        router.replace('/login')
      }
    }

    // Revisar inmediatamente al montar (cubre el caso de volver tras horas inactivo)
    checkInactivity()
    const interval = setInterval(checkInactivity, CHECK_INTERVAL)

    return () => {
      events.forEach(ev => window.removeEventListener(ev, handleActivity))
      if (throttleTimer) clearTimeout(throttleTimer)
      clearInterval(interval)
    }
  }, [pathname, router])

  return null
}
