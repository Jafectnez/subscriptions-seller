'use client'

import { useEffect, useState } from 'react'

interface AvatarUser {
  userId: string
  name: string
  color: string
  rowId: string | null
  colField: string | null
}

export default function ServicePresenceAvatars({ serviceName }: { serviceName: string }) {
  const [users, setUsers] = useState<AvatarUser[]>([])

  useEffect(() => {
    function handler(e: Event) {
      const { serviceName: sn, users: incoming } = (e as CustomEvent<{ serviceName: string; users: AvatarUser[] }>).detail
      if (sn !== serviceName) return
      const seen = new Set<string>()
      setUsers(incoming.filter(u => seen.has(u.userId) ? false : (seen.add(u.userId), true)))
    }
    window.addEventListener('grid-presence-update', handler)
    return () => window.removeEventListener('grid-presence-update', handler)
  }, [serviceName])

  if (users.length === 0) return null

  return (
    <div className="flex items-center gap-1">
      {users.map(u => {
        const display = u.name.includes('@') ? u.name.split('@')[0] : u.name
        function handleClick() {
          if (!u.rowId) return
          window.dispatchEvent(new CustomEvent('grid-presence-focus', {
            detail: { serviceName, userId: u.userId, rowId: u.rowId, colField: u.colField },
          }))
        }
        return (
          <div key={u.userId} className="relative group">
            <div
              onClick={handleClick}
              style={{ borderColor: u.color }}
              className={`w-7 h-7 rounded-full border-2 bg-gray-700 flex items-center justify-center ${u.rowId ? 'cursor-pointer' : 'cursor-default'}`}
            >
              <svg className="w-4 h-4 text-gray-300" fill="currentColor" viewBox="0 0 20 20">
                <path fillRule="evenodd" d="M10 9a3 3 0 100-6 3 3 0 000 6zm-7 9a7 7 0 1114 0H3z" clipRule="evenodd" />
              </svg>
            </div>
            <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 px-2 py-1 bg-gray-900 border border-gray-700 text-white text-xs rounded whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none z-50">
              {display}
            </div>
          </div>
        )
      })}
    </div>
  )
}
