import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  async headers() {
    // Los frames y fotos casi no cambian: el navegador los guarda una semana
    // para que la segunda visita no los vuelva a descargar.
    return [
      {
        source: '/frames/:path*',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=604800, stale-while-revalidate=86400' }],
      },
      {
        source: '/images/:path*',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=604800, stale-while-revalidate=86400' }],
      },
    ];
  },
};

export default nextConfig;
