import { redirect } from 'next/navigation'

/** The page's old address, from when it only showed a week. */
export default async function Week({ searchParams }: { searchParams: Promise<{ w?: string }> }) {
  const { w } = await searchParams
  redirect(w ? `/review?p=week&at=${encodeURIComponent(w)}` : '/review')
}
