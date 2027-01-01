// Evaluated by Vercel at build time. Keep session cookies first-party.
const origin = process.env.RENDER_API_ORIGIN?.trim()
if (!origin || !/^https:\/\/[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}\/?$/i.test(origin)) {
  throw new Error('Set RENDER_API_ORIGIN to the HTTPS Render origin without /api.')
}

export const config = {
  rewrites: [
    { source: '/api/:path*', destination: new URL(origin).origin + '/api/:path*' },
    { source: '/(.*)', destination: '/index.html' },
  ],
}
