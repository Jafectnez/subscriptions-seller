'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { useT } from '@/i18n/client'

interface PresenceUser {
  userId: string
  name: string
}

export default function OnlineUsers() {
  const t = useT()
  const [users, setUsers] = useState<PresenceUser[]>([])

  useEffect(() => {
    const supabase = createClient()
    const channel = supabase.channel('presence:activity')

    function sync() {
      const state = channel.presenceState<PresenceUser>()
      const seen  = new Set<string>()
      const unique = Object.values(state)
        .flat()
        .filter(u => {
          if (seen.has(u.userId)) return false
          seen.add(u.userId)
          return true
        })
      setUsers(unique)
    }

    channel
      .on('presence', { event: 'sync'  }, sync)
      .on('presence', { event: 'join'  }, sync)
      .on('presence', { event: 'leave' }, sync)
      .subscribe()

    return () => { supabase.removeChannel(channel) }
  }, [])

  if (users.length === 0) {
    return <p className="text-gray-500 text-sm">{t('Ningún usuario conectado')}</p>
  }

  return (
    <div className="flex flex-wrap gap-3">
      {users.map(u => (
        <div key={u.userId} className="flex items-center gap-2 bg-gray-800 rounded-lg px-4 py-2">
          <span className="w-2 h-2 rounded-full bg-green-400 animate-pulse" />
          <span className="text-white text-sm">{u.name}</span>
        </div>
      ))}
    </div>
  )
}
