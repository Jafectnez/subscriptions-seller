import type { NextConfig } from "next";

const securityHeaders = [
  // Previene que la app sea embebida en iframes (clickjacking)
  { key: 'X-Frame-Options', value: 'DENY' },
  // Previene MIME sniffing
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  // No enviar Referer a dominios externos
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  // CSP: restringe orígenes de scripts, estilos y conexiones
  {
    key: 'Content-Security-Policy',
    value: [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline' 'unsafe-eval'",  // unsafe-* requerido por Next.js
      "style-src 'self' 'unsafe-inline'",                 // unsafe-inline requerido por AG Grid
      "connect-src 'self' https://*.supabase.co wss://*.supabase.co",
      "font-src 'self'",
      "img-src 'self' data:",
      "frame-ancestors 'none'",
      "form-action 'self'",
    ].join('; '),
  },
]

const nextConfig: NextConfig = {
  async headers() {
    return [{ source: '/(.*)', headers: securityHeaders }]
  },
  async redirects() {
    return [
      {
        source: '/dashboard/suscripciones-por-vencer',
        destination: '/dashboard/suscripciones',
        permanent: true,
      },
      {
        source: '/dashboard/cuentas-por-vencer',
        destination: '/dashboard/cuentas',
        permanent: true,
      },
      {
        source: '/dashboard/:service/cuentas-vencidas',
        destination: '/dashboard/:service/cuentas',
        permanent: true,
      },
      {
        source: '/dashboard/:service/suscripciones-vencidas',
        destination: '/dashboard/:service/suscripciones',
        permanent: true,
      },
    ]
  },
};

export default nextConfig;
