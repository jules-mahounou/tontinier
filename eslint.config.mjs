import nextVitals from 'eslint-config-next/core-web-vitals';

const config = [
  ...nextVitals,
  {
    rules: {
      // Textes en français : les apostrophes dans le JSX sont normales.
      'react/no-unescaped-entities': 'off',
      // Sécurité : pas d'exécution de code dynamique
      'no-eval': 'error',
      'no-implied-eval': 'error',
      'no-new-func': 'error',
      'react/no-danger': 'error',
    },
  },
  { ignores: ['.next/**', 'node_modules/**', 'public/sw.js'] },
];

export default config;
