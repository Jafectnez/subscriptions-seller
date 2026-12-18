import Link from 'next/link'
import { useT } from '@/i18n/client'
import LanguageSwitcher from '@/components/LanguageSwitcher'

interface Props {
  email: string
  fullName: string | null
  role: string | null
}

export default function AppHeader({ email, fullName, role }: Props) {
  const t = useT()
  return (
    <header className="flex items-center justify-between px-6 py-3 bg-gray-900 border-b border-gray-800 shrink-0">
      <div className="flex items-center gap-6">
        <Link href="/dashboard" className="text-white font-semibold text-lg hover:text-blue-400 transition-colors">
          Subscriptions Seller
        </Link>

        <nav className="flex items-center gap-1">
          <Link
            href="/dashboard/servicios"
            className="text-sm text-gray-400 hover:text-white hover:bg-gray-800 px-3 py-1.5 rounded-lg transition-colors"
          >
            {t('Servicios')}
          </Link>
          <Link
            href="/dashboard/clientes"
            className="text-sm text-gray-400 hover:text-white hover:bg-gray-800 px-3 py-1.5 rounded-lg transition-colors"
          >
            {t('Clientes')}
          </Link>
          <Link
            href="/dashboard/cuentas"
            className="text-sm text-gray-400 hover:text-white hover:bg-gray-800 px-3 py-1.5 rounded-lg transition-colors"
          >
            {t('Cuentas')}
          </Link>
          <Link
            href="/dashboard/proveedores"
            className="text-sm text-gray-400 hover:text-white hover:bg-gray-800 px-3 py-1.5 rounded-lg transition-colors"
          >
            {t('Proveedores')}
          </Link>
          <Link
            href="/dashboard/cambios"
            className="text-sm text-gray-400 hover:text-white hover:bg-gray-800 px-3 py-1.5 rounded-lg transition-colors"
          >
            {t('Cambios')}
          </Link>
          {role === 'admin' && (
            <Link
              href="/admin/usuarios"
              className="text-sm text-gray-400 hover:text-white hover:bg-gray-800 px-3 py-1.5 rounded-lg transition-colors"
            >
              {t('Usuarios')}
            </Link>
          )}
        </nav>
      </div>

      <div className="flex items-center gap-4">
        <LanguageSwitcher />
        <span className="text-sm text-gray-500">{fullName ?? email}</span>
        <form action="/api/auth/signout" method="post">
          <button className="text-sm text-gray-400 hover:text-white transition-colors">
            {t('Salir')}
          </button>
        </form>
      </div>
    </header>
  )
}
