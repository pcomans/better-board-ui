import { execFileSync } from 'node:child_process'
import { chmod, copyFile, mkdir, mkdtemp, readFile, readdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { buildInspector } from './build.mjs'

const json = async path => JSON.parse(await readFile(path, 'utf8'))
const board = await json('node_modules/@vercel/board/package.json')
const { packages } = await json('package-lock.json')
const repo = 'https://github.com/pcomans/better-board-ui'
const manifest = {
  name: 'better-board-ui',
  version: '0.1.0',
  description: 'An independent three-column desktop UI for Vercel Board.',
  license: 'Apache-2.0',
  repository: { type: 'git', url: 'git+' + repo + '.git' },
  homepage: repo + '#readme',
  bugs: { url: repo + '/issues' },
  type: 'module',
  bin: { 'better-board-ui': 'bin.mjs' },
  files: ['bin.mjs', 'dist', 'THIRD-PARTY-NOTICES.txt'],
  engines: board.engines,
  dependencies: Object.fromEntries(Object.keys(board.dependencies).map(name =>
    [name, packages['node_modules/' + name].version])),
}

// Never package the working tree or reuse .build/dist. Local boards also live in .build.
await mkdir('.build', { recursive: true })
const stage = await mkdtemp('.build/release-')
const { metafile } = await buildInspector(stage + '/dist')
await writeFile(stage + '/package.json', JSON.stringify(manifest, null, 2) + '\n')
await copyFile('bin.mjs', stage + '/bin.mjs')
await chmod(stage + '/bin.mjs', 0o755)
await copyFile('LICENSE', stage + '/LICENSE')
const readme = (await readFile('README.md', 'utf8'))
  .replace('](docs/board.png)', '](https://raw.githubusercontent.com/pcomans/better-board-ui/main/docs/board.png)')
  .replaceAll('](inspector/', '](' + repo + '/blob/main/inspector/')
await writeFile(stage + '/README.md', readme)

// esbuild inlines the browser dependencies, so ship their license text with the CLI.
const bundled = new Set(['node_modules/@vercel/board'])
for (const path of Object.keys(metafile.inputs)) {
  const root = path.match(/^(.*node_modules\/(?:@[^/]+\/)?[^/]+)\//)?.[1]
  if (root) bundled.add(root)
}
const notices = ['Better Board UI replaces the inspector in @vercel/board ' + board.version + '.']
for (const root of [...bundled].sort()) {
  const { name, version } = await json(root + '/package.json')
  const files = (await readdir(root)).filter(file => /^(licen[cs]e|notice)(\.|$)/i.test(file))
  if (!files.length) throw Error('Missing license for ' + name)
  notices.push(name + '@' + version)
  for (const file of files) notices.push(await readFile(root + '/' + file, 'utf8'))
}
await writeFile(stage + '/THIRD-PARTY-NOTICES.txt', notices.join('\n\n'))
execFileSync(process.execPath, [process.env.npm_execpath, 'pack', '--pack-destination', resolve('.build')], {
  cwd: stage, stdio: 'inherit',
})
