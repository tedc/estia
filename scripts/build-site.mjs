import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const SITE = fileURLToPath(new URL('../site/', import.meta.url));

/** Builds Jekyll synchronously and returns the absolute generated site directory. */
export function buildSite() {
  // biome-ignore lint/suspicious/noUndeclaredEnvVars: Local build runner selection, not a site content input.
  const docker = process.env.SITE_BUILD_DOCKER === '1';
  const buildArgs = ['exec', 'jekyll', 'build', '--source', '.', '--destination', '_site'];
  const args = docker
    ? ['run', '--rm', '--mount', `type=bind,source=${SITE},target=/site`, '--workdir', '/site']
    : buildArgs;
  if (docker) {
    if (typeof process.getuid === 'function' && typeof process.getgid === 'function') {
      args.push('--user', `${process.getuid()}:${process.getgid()}`);
    }
    args.push(
      '--env',
      'BUNDLE_PATH=/site/vendor/bundle',
      'ruby:3.3',
      'sh',
      '-c',
      'bundle install && bundle exec jekyll build --source . --destination _site',
    );
  }
  const result = spawnSync(docker ? 'docker' : 'bundle', args, {
    cwd: SITE,
    encoding: 'utf8',
    stdio: 'pipe',
    maxBuffer: 10 * 1024 * 1024,
  });
  if (result.error || result.status !== 0) {
    // Do not forward subprocess output: it can contain local configuration or credentials.
    const reason =
      result.error?.code ??
      (result.signal ? `segnale ${result.signal}` : `uscita ${result.status}`);
    const help = docker
      ? 'Verifica che Docker sia installato e avviato, che ruby:3.3 e RubyGems siano raggiungibili e che site/ sia scrivibile dal tuo UID/GID.'
      : 'Servono Ruby >= 3 e Bundler: esegui bundle install in site/ e riprova. In alternativa locale usa SITE_BUILD_DOCKER=1.';
    throw new Error(`Build Jekyll fallita (${reason}). ${help}`);
  }
  return fileURLToPath(new URL('../site/_site/', import.meta.url));
}

if (resolve(process.argv[1] ?? '') === fileURLToPath(import.meta.url)) {
  buildSite();
  console.log('site: build Jekyll completata in site/_site/');
}
