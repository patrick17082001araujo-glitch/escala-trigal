import path from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Versão de teste: troca o Firebase por uma nuvem de mentira local.
export default defineConfig({
  root: path.resolve(__dirname, '../..'),
  base: '/',
  plugins: [react()],
  resolve: {
    alias: [
      { find: 'virtual:pwa-register', replacement: path.resolve(__dirname, '../../src/pwa-stub.ts') },
      { find: /^(\.\.?\/)+lib\/cloud$|^\.\/cloud$/, replacement: path.resolve(__dirname, 'fake-cloud.ts') },
    ],
  },
  build: { outDir: '/workspace/escala-fake-build', emptyOutDir: true },
});
