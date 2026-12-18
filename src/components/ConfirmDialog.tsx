'use client'

import { useEffect, useState } from 'react'
import ModalBackdrop from '@/components/ModalBackdrop'
import { useT } from '@/i18n/client'

interface Props {
  title: string
  description: string
  confirmLabel?: string
  danger?: boolean
  onConfirm: () => void
  onClose: () => void
}

const COUNTDOWN = 2

export default function ConfirmDialog({
  title,
  description,
  confirmLabel,
  danger = false,
  onConfirm,
  onClose,
}: Props) {
  const t = useT()
  const [seconds, setSeconds] = useState(COUNTDOWN)

  useEffect(() => {
    if (seconds <= 0) return
    const id = setTimeout(() => setSeconds(s => s - 1), 1000)
    return () => clearTimeout(id)
  }, [seconds])

  return (
    <ModalBackdrop>
      <div className="bg-gray-900 rounded-xl border border-gray-700 w-full max-w-sm mx-4 p-6 flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <h2 className="text-white font-semibold">{title}</h2>
          <p className="text-gray-400 text-sm">{description}</p>
        </div>

        <div className="flex gap-3 pt-1">
          <button
            onClick={onClose}
            className="flex-1 bg-gray-800 hover:bg-gray-700 text-white rounded-lg py-2.5 text-sm transition-colors"
          >
            {t('Cancelar')}
          </button>
          <button
            onClick={onConfirm}
            disabled={seconds > 0}
            className={`flex-1 rounded-lg py-2.5 text-sm font-medium transition-colors disabled:opacity-50
              ${danger
                ? 'bg-red-700 hover:bg-red-600 text-white'
                : 'bg-blue-600 hover:bg-blue-500 text-white'
              }`}
          >
            {confirmLabel ?? t('Confirmar')}{seconds > 0 ? ` (${seconds})` : ''}
          </button>
        </div>
      </div>
    </ModalBackdrop>
  )
}
