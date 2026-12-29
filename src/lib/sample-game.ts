import { gameRow } from './games'
import { SAMPLE_LOG } from './sample-log'
import type { Game } from './types'

/** The sample game as if it were saved: parsed the same way, with no deck and no notes. */
export function sampleGame(): Game {
  const r = gameRow(SAMPLE_LOG)
  return {
    ...r, id: 'sample', deck_id: null, played_at: '2026-12-01T19:30:00Z', my_sprites: [], source: 'sample', notes: '',
  }
}
