import { resolve } from 'node:path'
import { build } from 'esbuild'
import { cp, mkdir, readFile, readdir, writeFile } from 'node:fs/promises'

const dist = 'node_modules/@vercel/board/dist'

if (import.meta.main) await buildInspector('.build/dist')

// Board 0.77 doesn't expose a local route hook. Extend only the staged CLI.
// Keep the native host, token and write-origin checks in front of this route.
async function installPreferences(out) {
  const replace = (source, marker, replacement) => {
    if (source.split(marker).length !== 2) throw Error('Board inspector changed. Review the local preferences route.')
    return source.replace(marker, replacement)
  }
  const cli = out + '/cli.mjs'
  await writeFile(cli, replace(await readFile(cli, 'utf8'), 'visitor: local.visitor',
    'preferencesDir: local.dir, visitor: local.visitor'))
  await cp('preferences.mjs', out + '/preferences.mjs')
  for (const name of await readdir(out)) {
    if (!/^inspect-.*\.mjs$/.test(name)) continue
    const path = out + '/' + name
    let source = await readFile(path, 'utf8')
    if (!source.includes('async function createInspector(options)')) continue
    source = replace(source, 'const app = options.page', `const settings = preferences(options.preferencesDir ?? board, me.principal);
    const app = options.page`)
    source = replace(source, 'if (url.pathname === "/board" ||', 'if (url.pathname === "/_preferences" || url.pathname === "/board" ||')
    const route = 'const path = url.pathname.slice(6) || "/";'
    if (!source.includes('!sameSecret(') || source.indexOf('!sameSecret(') > source.indexOf(route)) {
      throw Error('Review the Board inspector authentication boundary.')
    }
    source = replace(source, route, `if (url.pathname === "/_preferences") {
      if (allowed.size || FORWARDED.some(key => request.headers[key] !== undefined)) return json(response, 403, {});
      return servePreferences(settings, request, response, read, json);
    }
    ${route}`)
    await writeFile(path, '// Modified by Better Board UI for local preferences.\nimport { preferences, servePreferences } from "./preferences.mjs";\n' + source)
    return
  }
  throw Error('Board inspector module not found.')
}

export async function buildInspector(out) {
  await mkdir(out, { recursive: true })
  await cp(dist, out, { recursive: true, filter: path => !path.endsWith('/inspect/app.js') })
  await installPreferences(out)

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
