import { ReactNode } from 'react'

interface Props {
  children: ReactNode
  className?: string
}

export default function ModalBackdrop({ children, className }: Props) {
  return (
    <div className={`fixed inset-0 z-50 flex items-center justify-center bg-black/60${className ? ` ${className}` : ''}`}>
      {children}
    </div>
  )
}
