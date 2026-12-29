import { readFile, writeFile } from 'node:fs/promises';
import { build } from 'esbuild';

const result = await build({
  entryPoints: ['app.mjs'],
  bundle: true,
  format: 'iife',
  target: 'es2022',
  loader: { '.hex': 'text' },
  write: false,
});
const page = await readFile('page.html', 'utf8');
const script = result.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const licenses = await Promise.all(['three', 'avr8js'].map(
  name => readFile(`node_modules/${name}/LICENSE`, 'utf8')
));
await writeFile('Fire Robot Simulation.html', page.replace(
  '<!--SIMULATION_SCRIPT-->',
  () => `<!--\n${licenses.join('\n\n')}\n-->\n<script>\n${script}\n</script>`
));
