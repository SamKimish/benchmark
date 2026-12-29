import { knownTags, tagBook } from '@/lib/tags'
import { sampleGame } from '@/lib/sample-game'
import GameView from '../games/[id]/GameView'

export const metadata = { title: 'Sample game · Benchmark' }

/** A finished game to look at before pasting one: the same page every saved game gets, read-only. */
export default function SamplePage() {
  return <GameView game={sampleGame()} decks={[]} knownTags={knownTags([], [])} book={tagBook([])} sample />
}
