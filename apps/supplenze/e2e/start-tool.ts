// Starts «Supplenze» for the end-to-end test with the register (connected.e2e.ts): waits for the API of
// development, makes an invented school (the demo of the web app), registers the tool there as
// the presidenza does, then serves the tool with that register in its settings. Refuses any
// non-local API, like the demo script.
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { API_URL, createDemoSchool, WEB_URL } from '../../web/e2e/demo-school';

const TOOL_PORT = Number(process.env.E2E_TOOL_PORT ?? 3222);
export const TOOL_URL = `http://localhost:${TOOL_PORT}`;

async function waitForApi(): Promise<void> {
  for (let i = 0; i < 120; i++) {
    try {
      if ((await fetch(`${API_URL}/health`)).ok) return;
    } catch {
      // not yet up
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error(`No API on ${API_URL}`);
}

async function main(): Promise<void> {
  await waitForApi();
  const demo = await createDemoSchool();
  const signIn = await fetch(`${API_URL}/api/auth/sign-in/email`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: WEB_URL },
    body: JSON.stringify({ email: demo.principalEmail, password: demo.password }),
  });
  if (!signIn.ok) throw new Error(`sign-in of the principal: ${signIn.status}`);
  const cookie = signIn.headers
    .getSetCookie()
    .map((c) => c.split(';')[0])
    .join('; ');
  const registered = await fetch(`${API_URL}/api-clients`, {
    method: 'POST',
    headers: {
      cookie,
      origin: WEB_URL,
      'x-school-id': demo.schoolId,
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      name: 'Supplenze',
      redirectUris: [`${TOOL_URL}/collegato/`],
      scopes: ['substitutions.read', 'substitution_proposals.write'],
    }),
  });
  if (!registered.ok) throw new Error(`register the tool: ${await registered.text()}`);
  const { id: clientId } = (await registered.json()) as { id: string };
  writeFileSync(join(__dirname, '.demo-tool.json'), JSON.stringify({ ...demo, clientId }, null, 2));

  const child = spawn('pnpm', ['exec', 'next', 'dev', '--port', String(TOOL_PORT)], {
    cwd: join(__dirname, '..'),
    stdio: 'inherit',
    env: {
      ...process.env,
      NEXT_PUBLIC_REGISTER_API_URL: API_URL,
      NEXT_PUBLIC_REGISTER_WEB_URL: WEB_URL,
      NEXT_PUBLIC_REGISTER_CLIENT_ID: clientId,
    },
  });
  child.on('exit', (code) => process.exit(code ?? 0));
  for (const signal of ['SIGINT', 'SIGTERM'] as const) process.on(signal, () => child.kill(signal));
}

void main().catch((e) => {
  process.stderr.write(`${e instanceof Error ? e.message : String(e)}\n`);
  process.exit(1);
});
