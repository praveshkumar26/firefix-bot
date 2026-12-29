import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';

await mkdir('.build/tests', { recursive: true });
for (const name of ['roaming', 'flame-and-obstacles']) {
  const outfile = resolve('.build/tests', `${name}.mjs`);
  await build({
    entryPoints: [`tests/${name}.mjs`], outfile, bundle: true,
    platform: 'node', format: 'esm', loader: { '.hex': 'text' },
  });
  await import(pathToFileURL(outfile).href);
}
