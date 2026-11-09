// Checks the production images without Docker (docs/deploy.md): `docker build` needs a daemon and
// the network, `pnpm check` must not. What it catches is what silently breaks a release: a new
// workspace package missing from the manifests (the frozen lockfile then fails), a root final
// stage, an untagged base image, pnpm or Node out of step with package.json, a secret not ignored.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const DOCKERFILES = ['docker/api/Dockerfile', 'docker/web/Dockerfile'];
const COMPOSE = 'docker/compose.production.yml';
const problems = [];
const read = (path) => readFileSync(join(ROOT, path), 'utf8');

/** Dockerfile instructions, with `\` continuations joined and comments dropped. */
function instructions(text) {
  const out = [];
  let current = '';
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (current === '' && (line === '' || line.startsWith('#'))) continue;
    current += `${line.replace(/\\$/, '').trim()} `;
    if (!line.endsWith('\\')) {
      const text = current.trim();
      const [keyword, ...rest] = text.split(/\s+/);
      out.push({ keyword: keyword.toUpperCase(), args: rest.join(' ') });
      current = '';
    }
  }
  return out;
}

const pkg = JSON.parse(read('package.json'));
const pnpmVersion = pkg.packageManager?.replace(/^pnpm@/, '');
const nodeMin = Number(/(\d+)/.exec(pkg.engines?.node ?? '')?.[1] ?? 0);
const manifests = ['apps', 'packages'].flatMap((dir) =>
  readdirSync(join(ROOT, dir))
    .map((name) => `${dir}/${name}/package.json`)
    .filter((path) => existsSync(join(ROOT, path))),
);

for (const file of DOCKERFILES) {
  if (!existsSync(join(ROOT, file))) {
    problems.push(`${file}: missing`);
    continue;
  }
  const steps = instructions(read(file));
  const stages = new Set();
  const args = new Map();
  let final = [];
  for (const step of steps) {
    if (step.keyword === 'ARG') {
      const [name, value] = step.args.split('=');
      if (value !== undefined && !args.has(name)) args.set(name, value);
    }
    if (step.keyword === 'FROM') {
      const [image, as, alias] = step.args.replace(/--platform=\S+\s+/, '').split(/\s+/);
      const resolved = image.replace(/\$\{(\w+)\}/g, (_, name) => args.get(name) ?? '');
      if (!stages.has(image)) {
        const tag = resolved.split(':')[1];
        if (!tag || tag === 'latest' || tag.startsWith('latest-'))
          problems.push(`${file}: base image "${image}" needs a fixed tag, never latest`);
      }
      if (as?.toUpperCase() === 'AS' && alias) stages.add(alias);
      final = [];
    }
    final.push(step);
    if (step.keyword === 'ADD' && /https?:\/\//.test(step.args))
      problems.push(`${file}: ADD from a URL; download in a RUN step with a checksum`);
    if (step.keyword === 'COPY' && !step.args.includes('--from=')) {
      const parts = step.args.split(/\s+/).filter((p) => !p.startsWith('--'));
      for (const source of parts.slice(0, -1))
        if (!existsSync(join(ROOT, source)))
          problems.push(`${file}: COPY of "${source}", which is not in the repository`);
    }
  }
  if (pnpmVersion && args.get('PNPM_VERSION') !== pnpmVersion)
    problems.push(
      `${file}: PNPM_VERSION ${args.get('PNPM_VERSION')} is not package.json's pnpm@${pnpmVersion}`,
    );
  const node = Number(/^(\d+)/.exec(args.get('NODE_VERSION') ?? '')?.[1] ?? 0);
  if (node < nodeMin)
    problems.push(`${file}: NODE_VERSION ${args.get('NODE_VERSION')} is below engines ${nodeMin}`);
  const copied = steps.filter((s) => s.keyword === 'COPY').map((s) => s.args);
  for (const manifest of manifests)
    if (!copied.some((c) => c.split(/\s+/).includes(manifest)))
      problems.push(`${file}: does not copy ${manifest}, so the frozen lockfile will not match`);
  const users = final.filter((s) => s.keyword === 'USER').map((s) => s.args.split(':')[0]);
  const user = users.at(-1);
  if (!user || user === 'root' || user === '0')
    problems.push(`${file}: the final stage must end with a USER that is not root`);
  if (!final.some((s) => s.keyword === 'HEALTHCHECK'))
    problems.push(`${file}: the final stage needs a HEALTHCHECK`);
  const cmd = final.filter((s) => s.keyword === 'CMD').at(-1);
  if (!cmd?.args.startsWith('['))
    problems.push(`${file}: CMD in exec form (JSON array), so the process gets SIGTERM`);
}

const ignored = read('.dockerignore')
  .split('\n')
  .map((l) => l.trim());
for (const entry of ['**/node_modules', '.env', '.env.*', '.git', 'tools'])
  if (!ignored.includes(entry)) problems.push(`.dockerignore: must list ${entry}`);

const compose = read(COMPOSE);
for (const [, image] of compose.matchAll(/^\s*image:\s*(\S+)/gm)) {
  const tag = image.split(':').slice(1).join(':');
  if (!tag || tag === 'latest') problems.push(`${COMPOSE}: image "${image}" needs a fixed tag`);
}
for (const [, dockerfile] of compose.matchAll(/^\s*dockerfile:\s*(\S+)/gm))
  if (!DOCKERFILES.includes(dockerfile))
    problems.push(`${COMPOSE}: builds "${dockerfile}", which is not a checked Dockerfile`);
if (/^\s*privileged:\s*true/m.test(compose)) problems.push(`${COMPOSE}: no privileged containers`);

if (!/output:\s*'standalone'/.test(read('apps/web/next.config.ts')))
  problems.push("apps/web/next.config.ts: docker/web/Dockerfile needs output: 'standalone'");

if (problems.length > 0) {
  console.error(`Docker images: ${problems.length} problem(s):\n${problems.join('\n')}`);
  process.exit(1);
}
console.log(`docker: ${DOCKERFILES.length} Dockerfiles and ${COMPOSE} are consistent`);
