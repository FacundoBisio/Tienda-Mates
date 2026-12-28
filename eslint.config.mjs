import next from 'eslint-config-next/core-web-vitals';

const config = [
  { ignores: ['.next/**', 'next-env.d.ts'] },
  ...next,
  // Reglas nuevas de React Compiler: avisan sobre código que ya existía; bajar a 0 de a poco.
  { rules: { 'react-hooks/set-state-in-effect': 'warn', 'react-hooks/refs': 'warn', '@next/next/no-html-link-for-pages': 'warn' } },
];

export default config;
