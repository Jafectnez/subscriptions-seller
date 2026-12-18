'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import CreateServiceModal from './CreateServiceModal'
import { useT } from '@/i18n/client'

export default function CreateServiceButton() {
  const t = useT()
  const [open, setOpen] = useState(false)
  const router = useRouter()

  function handleSuccess() {
    router.refresh()
  }

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium rounded-lg px-4 py-2 transition-colors"
      >
        {t('+ Nuevo servicio')}
      </button>

      {open && (
        <CreateServiceModal
          onSuccess={handleSuccess}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  )
}
