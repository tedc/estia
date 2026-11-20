/** The least configuration the API starts with, in development. */
export const MINIMAL_ENV = {
  DATABASE_URL: 'postgres://u:p@localhost:5432/registro',
  AUTH_DATABASE_URL: 'postgres://a:p@localhost:5432/registro',
  AUTH_SECRET: 'x'.repeat(32),
};

/** The least configuration the API starts with in production (src/config.ts › productionChecks). */
export const PRODUCTION_ENV = {
  ...MINIMAL_ENV,
  NODE_ENV: 'production',
  AUTH_SECRET: 'un-segreto-di-produzione-inventato-per-le-prove',
  PUBLIC_API_URL: 'https://api.scuola.example.test',
  WEB_ORIGIN: 'https://registro.scuola.example.test',
  VIRUS_SCANNER: 'clamd',
  CLAMD_HOST: 'clamav',
};
