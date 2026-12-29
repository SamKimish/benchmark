/**
 * Writes the parser's current output for every log in tests/fixtures/bank to expected.json.
 * Run it (`npm run bank:update`) after changing the parser on purpose, then read the diff of
 * expected.json: every changed line is a game whose stats or tags the change moved.
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { gameStats } from '../src/lib/parser'

const DIR = new URL('../tests/fixtures/bank/', import.meta.url)
const out: Record<string, unknown> = {}
for (const f of readdirSync(DIR).filter((f) => f.endsWith('.txt')).sort())
  out[f] = gameStats(readFileSync(new URL(f, DIR), 'utf8'))
// one game per line block, keys in a fixed order, so a diff shows exactly what moved
writeFileSync(new URL('expected.json', DIR), JSON.stringify(out, null, 1) + '\n')
console.log(`Wrote expected output for ${Object.keys(out).length} logs`)
