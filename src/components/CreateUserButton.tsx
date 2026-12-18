'use client'

import { useState } from 'react'
import CreateUserModal from '@/components/CreateUserModal'
import { useT } from '@/i18n/client'

export default function CreateUserButton() {
  const t = useT()
  const [open, setOpen] = useState(false)

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium rounded-lg px-4 py-2 transition-colors"
      >
        {t('+ Nuevo usuario')}
      </button>

      {open && <CreateUserModal onClose={() => setOpen(false)} />}
    </>
  )
}
