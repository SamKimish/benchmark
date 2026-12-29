import Link from 'next/link'
import type { Metadata } from 'next'

export const metadata: Metadata = { title: 'Privacy · BenchMark' }

/** The privacy policy: short and plain, for a free fan tool run by one person in the UK. */
export default function Privacy() {
  return (
    <article className="panel prose" style={{ maxWidth: 720, margin: '24px auto' }}>
      <h1>Privacy</h1>
      <p className="muted small">Last updated 29 December 2026</p>

      <p>
        BenchMark is a free, unofficial fan tool for looking back at your Pokémon TCG Live games. It&apos;s run by one
        person in the UK, who is the data controller for what&apos;s described here. Questions or requests:
        email <a href="mailto:privacy@kimish.co.uk">privacy@kimish.co.uk</a>.
      </p>

      <h2>What&apos;s stored</h2>
      <ul>
        <li><strong>Your account:</strong> your email address, and a password if you set one.</li>
        <li><strong>What you add:</strong> the game logs you paste or upload, your decks, tournaments, notes and tags.</li>
        <li>
          <strong>Your opponents&apos; usernames.</strong> A TCG Live log names both players, so every saved log holds
          your opponent&apos;s in-game username. BenchMark doesn&apos;t look them up or link them to anything else.
          They&apos;re only shown to you (unless you choose to show them on a share link, below), and you can hide them
          everywhere in <Link href="/settings">Settings</Link>.
        </li>
        <li><strong>Invites:</strong> which invite code your account was made with, and who made that code.</li>
        <li><strong>Security records:</strong> short-lived counts of sign-in tries per IP address and per (hashed) email, to stop abuse. These are deleted after a day.</li>
      </ul>

      <h2>Why</h2>
      <p>
        To run the service you signed up for: showing you your games and where they were won and lost (the lawful basis
        is our agreement with you). Opponents&apos; usernames are kept because they&apos;re part of the log you chose to save, and
        removing them would break reading the log; the basis is legitimate interests, and they&apos;re never shown to anyone but you.
      </p>

      <h2>Share links</h2>
      <p>
        Nothing is public unless you press <strong>Share</strong> on a game. That makes a link with a random, unguessable
        address that anyone who has it can open without signing in. It shows a copy of that one game: the log and its
        stats, the result, both decks, your deck&apos;s name and list, and its win and loss reasons. Your opponent&apos;s
        username is replaced with &ldquo;Opponent&rdquo; unless you tick &ldquo;Show my opponent&apos;s name&rdquo;. Your own
        TCG Live name stays in the log. Your notes, your other games and your email are never included. Shared pages
        aren&apos;t listed anywhere or shown to search engines, and BenchMark counts how many times each is opened.
        Stop sharing, or delete the game or your account, and the link stops working and its copy is deleted.
      </p>

      <h2>Who else sees it</h2>
      <p>
        The site&apos;s owner can see how many games each account pastes per week (counts only, with no emails or names),
        to see whether BenchMark is useful. Otherwise nobody, except the services BenchMark runs on: <strong>Supabase</strong> (database and sign-in, hosted in London),
        <strong> Vercel</strong> (the website) and <strong>Resend</strong> (sign-in emails). Card images and Pokémon sprites
        load from Limitless&apos;s servers, which see your IP address like any website you load images from. There are no
        adverts, no tracking and no data sold or shared.
      </p>

      <h2>How long</h2>
      <p>Until you delete it. Deleting a game removes it straight away; deleting your account removes everything.</p>

      <h2>Your rights</h2>
      <p>
        In <Link href="/settings">Settings</Link> you can download everything BenchMark holds about you, and delete your
        account with all of its games. You can also ask for a copy, a correction or deletion by email. If someone you
        played wants their username removed from BenchMark, they can email the address above. If you&apos;re unhappy with
        how your data is handled, you can complain to the UK Information Commissioner&apos;s Office (ico.org.uk).
      </p>

      <h2>Not official</h2>
      <p>
        BenchMark is an unofficial fan project. It isn&apos;t affiliated with, endorsed or sponsored by Nintendo, Creatures,
        GAME FREAK, The Pokémon Company or Limitless. Pokémon and its card names and images are trademarks and
        copyright of their respective owners.
      </p>
    </article>
  )
}
