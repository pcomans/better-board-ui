import { resolve } from 'node:path'
import { build } from 'esbuild'
import { cp, mkdir, readFile, readdir } from 'node:fs/promises'

const dist = 'node_modules/@vercel/board/dist'

if (import.meta.main) await buildInspector('.build/dist')

export async function buildInspector(out) {
  await mkdir(out, { recursive: true })
  await cp(dist, out, { recursive: true, filter: path => !path.endsWith('/inspect/app.js') })

  // Board 0.77 ships its inspector's HTTP transport as a source region, without
  // a public browser export. Use that region with only its browser-safe imports.
  const region = '//#region src/server/backend-http.ts'
  let transport
  for (const file of await readdir(out)) {
    if (!/^server-.*\.mjs$/.test(file)) continue
    const source = await readFile(out + '/' + file, 'utf8')
    if (!source.includes(region)) continue
    const imports = source.split('\n').filter(line => /^import .*"\.\//.test(line))
    transport = [...imports, source.split(region)[1].split('//#endregion')[0], 'export { createHttp }'].join('\n')
  }
  if (!transport?.includes('function createHttp(')) throw Error('Board HTTP transport changed. Check the pinned version.')

  return build({
    metafile: true,
    // Resolve all SDK imports from one copy, including BoardError and its subclasses.
    plugins: [{
      name: 'board-inspector-transport',
      setup(builder) {
        builder.onResolve({filter: /^inspector-transport$/}, () => ({path:'http', namespace:'board'}))
        builder.onLoad({filter: /.*/, namespace:'board'}, () => ({contents: transport, resolveDir: resolve(dist)}))
      }
    }],
    entryPoints: ['main.tsx'], outfile: out + '/inspect/app.js',
    bundle: true, platform: 'browser', format: 'esm', jsx: 'automatic',
    minify: true, loader: { '.css': 'text', '.woff2': 'binary' },
    banner: { js: '/*!\n' + await readFile('node_modules/geist/LICENSE.txt', 'utf8') + '\n*/' },
    define: { 'process.env.NODE_ENV': '"production"' }, logLevel: 'info',
  })
}
