import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { gameStats } from '@/lib/parser'
import { baseArchetype } from '@/lib/parser/archetype'
import { limitlessArchetype } from '@/lib/archetypes'

/**
 * Real games from several decks (names replaced), built by scripts/build-log-bank.ts. expected.json is the
 * parser's output for each one. If a change to the parser moves it on purpose, run `npm run bank:update`
 * and check the expected.json diff in the pull request: each changed block is a game whose stats moved.
 */
const DIR = new URL('./fixtures/bank/', import.meta.url)
const read = (f: string) => readFileSync(new URL(f, DIR), 'utf8')
const files = readdirSync(DIR).filter((f) => f.endsWith('.txt')).sort()
const expected: Record<string, unknown> = JSON.parse(read('expected.json'))
const tc: Record<string, { tc: { result: string; my_deck: string | null; opp_deck: string | null } }> = JSON.parse(read('training-court.json'))
const stats = Object.fromEntries(files.map((f) => [f, gameStats(read(f))]))

describe('log bank', () => {
  it('has logs from many decks, every one with expected output', () => {
    expect(files.length).toBeGreaterThanOrEqual(20)
    expect(new Set(files.map((f) => tc[f]?.tc.my_deck)).size).toBeGreaterThanOrEqual(8)
    expect(Object.keys(expected).sort()).toEqual(files)
  })

  it.each(files)('%s matches its expected output (npm run bank:update after a deliberate change)', (f) => {
    expect(stats[f]).toEqual(expected[f])
  })

  it.each(files)('%s has the result Training Court recorded', (f) => {
    expect(stats[f].result).toBe(tc[f].tc.result)
  })

  it('reads every line in the bank', () => {
    const unknown = files.flatMap((f) => stats[f].warnings.filter((w) => w.code === 'unknown_lines').map((w) => `${f}: ${w.lines}`))
    expect(unknown).toEqual([])
  })

  it("agrees with Training Court's opponent deck when it says it is sure", () => {
    const same = (a: string | null, b: string | null) =>
      a === b || (!!a && !!b && !!limitlessArchetype(a) && limitlessArchetype(a)?.key === limitlessArchetype(b)?.key)
    const sure = files.filter((f) => stats[f].confidence.opp_archetype === 'high')
    const right = sure.filter((f) => same(baseArchetype(stats[f].opp_archetype), tc[f].tc.opp_deck))
    expect(sure.length).toBeGreaterThanOrEqual(4)
    expect(right.length / sure.length).toBeGreaterThanOrEqual(0.75)
  })
})
