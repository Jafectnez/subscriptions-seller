import Link from 'next/link'

interface Props {
  email: string
  fullName: string | null
  role: string | null
}

export default function AppHeader({ email, fullName, role }: Props) {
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
            Servicios
          </Link>
          <Link
            href="/dashboard/clientes"
            className="text-sm text-gray-400 hover:text-white hover:bg-gray-800 px-3 py-1.5 rounded-lg transition-colors"
          >
            Clientes
          </Link>
          <Link
            href="/dashboard/cuentas"
            className="text-sm text-gray-400 hover:text-white hover:bg-gray-800 px-3 py-1.5 rounded-lg transition-colors"
          >
            Cuentas
          </Link>
          <Link
            href="/dashboard/proveedores"
            className="text-sm text-gray-400 hover:text-white hover:bg-gray-800 px-3 py-1.5 rounded-lg transition-colors"
          >
            Proveedores
          </Link>
          <Link
            href="/dashboard/cambios"
            className="text-sm text-gray-400 hover:text-white hover:bg-gray-800 px-3 py-1.5 rounded-lg transition-colors"
          >
            Cambios
          </Link>
          {role === 'admin' && (
            <Link
              href="/admin/usuarios"
              className="text-sm text-gray-400 hover:text-white hover:bg-gray-800 px-3 py-1.5 rounded-lg transition-colors"
            >
              Usuarios
            </Link>
          )}
        </nav>
      </div>

      <div className="flex items-center gap-4">
        <span className="text-sm text-gray-500">{fullName ?? email}</span>
        <form action="/api/auth/signout" method="post">
          <button className="text-sm text-gray-400 hover:text-white transition-colors">
            Salir
          </button>
        </form>
      </div>
    </header>
  )
}
