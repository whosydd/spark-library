import { defineConfig } from 'vite'
import { tanstackStart } from '@tanstack/react-start/plugin/vite'
import { cloudflare } from '@cloudflare/vite-plugin'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

const localD1StateDirectory = process.env.SPARKDOT_D1_STATE_DIR

export default defineConfig({
  plugins: [
    cloudflare({
      viteEnvironment: { name: 'ssr' },
      persistState: localD1StateDirectory ? { path: localD1StateDirectory } : true,
    }),
    tailwindcss(),
    tanstackStart(),
    react(),
  ],
})
