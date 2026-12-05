import { fileURLToPath } from 'node:url';
import { configDefaults, defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    // Même alias que tsconfig.json (« @/lib/… »)
    alias: { '@': fileURLToPath(new URL('./', import.meta.url)) },
  },
  test: {
    // supabase/tests est un script Node lancé par « npm run test:sql », pas une suite Vitest
    exclude: [...configDefaults.exclude, 'supabase/tests/**', '.next/**'],
  },
});
