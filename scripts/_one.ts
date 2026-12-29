import { readFileSync } from 'node:fs'
import { gameStats } from '../src/lib/parser'
import { guessArchetype } from '../src/lib/parser/archetype'
const s = gameStats(readFileSync(process.argv[2], 'utf8'))
console.log(s.opp_archetype, s.confidence.opp_archetype, s.opp_pokemon, s.warnings)
