#!/usr/bin/env node
import { readFileSync } from 'node:fs'

if (['--version', '-v'].includes(process.argv[2])) {
  console.log(JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')).version)
} else {
  // Keep the caller's working directory for Board's project and team resolution.
  if (process.argv[2] !== 'inspect') process.argv.splice(2, 0, 'inspect')
  await import('./dist/cli.mjs')
}
