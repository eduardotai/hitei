import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'
import type { Plugin } from 'vite'

// The promise "your post never leaves the browser" is enforced by the browser
// itself: with connect-src 'none' any network call from this page is refused.
// Build only, because the dev server needs a websocket for hot reload.
const CSP = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "font-src 'self' data:",
  "img-src 'self' blob: data:",
  "media-src blob:",
  "connect-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ')

const csp = (): Plugin => ({
  name: 'csp',
  apply: 'build',
  transformIndexHtml: () => [
    { tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP }, injectTo: 'head-prepend' },
  ],
})

// Social cards need an absolute image address, so deployments set this.
process.env.VITE_SITE_URL ??= './'

export default defineConfig({
  base: './',
  plugins: [react(), csp()],
  test: { include: ['src/**/*.test.ts'] },
})
