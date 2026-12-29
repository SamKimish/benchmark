/**
 * Builds the log bank in tests/fixtures/bank from a Training Court JSON export: a few dozen real games picked
 * so that every deck the export has 20+ games of, the most common opponent decks, and every auto tag are
 * covered, with both player names replaced.
 *
 *   npx tsx scripts/build-log-bank.ts path/to/training-court-games.json
 *
 * Training Court's own result and deck labels are kept next to each log as an outside check on the parser.
 * Then `npm run bank:update` writes the parser's current output as the expected output.
 */
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { gameStats } from '../src/lib/parser'
import { esc, normalize } from '../src/lib/parser/text'

interface TcGame { id: string; archetype: string | null; opp_archetype: string | null; result: 'W' | 'L'; log: string }

const ME = 'BenchHero', OPP = 'BenchRival'
const DIR = new URL('../tests/fixtures/bank/', import.meta.url)
const MAX = 40

const src = process.argv[2]
if (!src) throw new Error('Usage: npx tsx scripts/build-log-bank.ts <training-court-export.json>')
const games: TcGame[] = JSON.parse(readFileSync(src, 'utf8'))

/** Both player names swapped for stand-ins; null when that changes what the parser reads (a name clash). */
function anonymise(log: string): string | null {
  const s = gameStats(log)
  if (!s.opponent) return null
  const swap = (text: string, from: string, to: string) => text.replace(new RegExp(`(?<![\\w-])${esc(from)}(?![\\w-])`, 'g'), to)
  const out = swap(swap(log, s.me, ME), s.opponent, OPP)
  const lower = out.toLowerCase()
  if (lower.includes(s.me.toLowerCase()) || lower.includes(s.opponent.toLowerCase())) return null
  const a = gameStats(out)
  const same = (x: object) => JSON.stringify({ ...x, me: 0, opponent: 0, warnings: 0 })
  return same(a) === same(s) ? out : null
}

const count = (key: (g: TcGame) => string | null) => {
  const c = new Map<string, number>()
  for (const g of games) { const k = key(g); if (k) c.set(k, (c.get(k) ?? 0) + 1) }
  return c
}
const myDecks = [...count((g) => g.archetype)].filter(([, n]) => n >= 20).map(([k]) => k)
const oppDecks = [...count((g) => g.opp_archetype)].sort((a, b) => b[1] - a[1]).slice(0, 15).map(([k]) => k)

/** What a game would add to the bank. */
function features(g: TcGame): Set<string> {
  const s = gameStats(g.log)
  const f = new Set<string>()
  if (g.archetype && myDecks.includes(g.archetype)) f.add(`me:${g.archetype}:${g.result}`)
  if (g.opp_archetype && oppDecks.includes(g.opp_archetype)) f.add(`opp:${g.opp_archetype}`)
  for (const t of s.tags) f.add(`tag:${t}`)
  for (const t of s.win_tags) f.add(`win:${t}`)
  f.add(`end:${s.end_reason}`)
  f.add(`first:${s.went_first}`)
  f.add(`oppsure:${s.confidence.opp_archetype}`)
  f.add(/^Turn # \d+/m.test(g.log) ? 'headers:numbered' : 'headers:plain')
  if (g.log.includes('\r\n')) f.add('crlf')
  for (const w of s.warnings) f.add(`warn:${w.code}`)
  return f
}

const pool = games
  .filter((g) => g.log && normalize(g.log).length < 40_000)
  .map((g) => ({ g, f: features(g) }))
const picked: typeof pool = []
const covered = new Set<string>()
while (picked.length < MAX) {
  let best: (typeof pool)[number] | null = null, bestGain = 0
  for (const c of pool) {
    if (picked.includes(c)) continue
    const gain = [...c.f].filter((x) => !covered.has(x)).length
    // more new ground first, then the shorter log
    if (gain > bestGain || (gain === bestGain && gain > 0 && best && c.g.log.length < best.g.log.length)) { best = c; bestGain = gain }
  }
  if (!best) break
  if (!anonymise(best.g.log)) { pool.splice(pool.indexOf(best), 1); continue }
  picked.push(best)
  for (const x of best.f) covered.add(x)
}

rmSync(DIR, { recursive: true, force: true })
mkdirSync(DIR, { recursive: true })
const manifest: Record<string, { tc: { result: string; my_deck: string | null; opp_deck: string | null } }> = {}
picked.forEach(({ g }, i) => {
  const s = gameStats(g.log)
  const name = `${String(i + 1).padStart(2, '0')}-${(g.archetype ?? 'unknown').replace(/,/g, '+')}-vs-${(g.opp_archetype ?? 'unknown').replace(/,/g, '+')}-${s.result ?? 'X'}.txt`
  writeFileSync(new URL(name, DIR), anonymise(g.log)!)
  manifest[name] = { tc: { result: g.result, my_deck: g.archetype, opp_deck: g.opp_archetype } }
})
writeFileSync(new URL('training-court.json', DIR), JSON.stringify(manifest, null, 1) + '\n')
const missed = [...new Set(pool.flatMap((c) => [...c.f]))].filter((x) => !covered.has(x))
console.log(`${picked.length} logs; not covered: ${missed.join(', ') || 'nothing'}`)
