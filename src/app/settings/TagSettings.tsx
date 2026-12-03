'use client'
import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import Icon from '@/components/Icon'
import TagPill from '@/components/TagPill'
import { ConfirmDialog } from '@/components/GameDialog'
import { autoTags, type CustomTag, type TagKind } from '@/lib/tags'
import { createTag, deleteTag, mergeTag, renameTag } from './tag-actions'

const games = (n: number) => `${n} ${n === 1 ? 'game' : 'games'}`

/** One of your tags: rename it, merge it into another, or delete it. */
function TagRow({ tag, uses, others }: { tag: CustomTag; uses: number; others: { ref: string; name: string; auto: boolean }[] }) {
  const router = useRouter()
  const [mode, setMode] = useState<'view' | 'rename' | 'merge' | 'delete'>('view')
  const [name, setName] = useState(tag.name)
  const [into, setInto] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, start] = useTransition()

  const run = (act: () => Promise<{ error?: string }>) => start(async () => {
    const r = await act()
    if (r.error) { setError(r.error); return }
    setError(null)
    setMode('view')
    router.refresh()
  })
  const cancel = () => { setMode('view'); setName(tag.name); setInto(''); setError(null) }
  const target = others.find((o) => o.ref === into)

  return (
    <li className="tag-row">
      {mode === 'rename' ? (
        <form className="tag-row-edit" onSubmit={(e) => { e.preventDefault(); if (name.trim() === tag.name) cancel(); else run(() => renameTag(tag.id, name)) }}>
          <input aria-label={`New name for ${tag.name}`} value={name} maxLength={40} autoFocus
            onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Escape' && cancel()} />
          <button disabled={busy || !name.trim()}><Icon name="check" /> Save</button>
          <button type="button" className="secondary" onClick={cancel}>Cancel</button>
        </form>
      ) : (
        <div className="tag-row-main">
          <TagPill tag={{ ref: tag.id, name: tag.name, auto: false }} kind={tag.kind} />
          <span className="muted small">{games(uses)}</span>
          <span className="tag-row-tools">
            <button type="button" className="icon-btn" title="Rename" aria-label={`Rename ${tag.name}`} onClick={() => { setMode('rename'); setError(null) }}><Icon name="edit" size={17} /></button>
            <button type="button" className="icon-btn" title="Merge into another tag" aria-label={`Merge ${tag.name} into another tag`} disabled={!others.length}
              onClick={() => { setMode(mode === 'merge' ? 'view' : 'merge'); setError(null) }}><Icon name="merge" size={17} /></button>
            <button type="button" className="icon-btn danger-hover" title="Delete" aria-label={`Delete ${tag.name}`} onClick={() => setMode('delete')}><Icon name="trash" size={17} /></button>
          </span>
        </div>
      )}
      {mode === 'merge' && (
        <form className="tag-row-merge" onSubmit={(e) => { e.preventDefault(); if (into) run(() => mergeTag(tag.id, into)) }}>
          <label>Merge into
            <select value={into} onChange={(e) => setInto(e.target.value)} autoFocus>
              <option value="">Pick a tag…</option>
              {others.map((o) => <option key={o.ref} value={o.ref}>{o.auto ? `${o.name} (auto)` : o.name}</option>)}
            </select>
          </label>
          <button disabled={busy || !into}><Icon name="merge" /> Merge</button>
          <button type="button" className="secondary" onClick={cancel}>Cancel</button>
          {target && <p className="muted small tag-row-note">{uses ? `${games(uses)} move to “${target.name}”` : `Nothing is tagged “${tag.name}” yet`}, and “{tag.name}” goes.</p>}
        </form>
      )}
      {error && <p className="error small">{error}</p>}
      {mode === 'delete' && (
        <ConfirmDialog title={`Delete “${tag.name}”?`} confirm="Delete tag" onClose={cancel}
          body={<p>{uses ? <>It comes off the <strong>{games(uses)}</strong> it&apos;s on. </> : null}This can&apos;t be undone. To keep those games tagged, merge it into another tag instead.</p>}
          onConfirm={async () => {
            const r = await deleteTag(tag.id)
            if (r.error) return r.error
            setMode('view')
            router.refresh()
          }} />
      )}
    </li>
  )
}

/** Loss or win reasons: yours, editable, and the auto ones for reference. */
function TagColumn({ kind, custom, uses }: { kind: TagKind; custom: CustomTag[]; uses: Record<string, number> }) {
  const router = useRouter()
  const [name, setName] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, start] = useTransition()
  const mine = custom.filter((t) => t.kind === kind)
  const auto = autoTags(kind)
  const add = () => start(async () => {
    const r = await createTag(kind, name)
    if (r.error) { setError(r.error); return }
    setError(null)
    setName('')
    router.refresh()
  })

  return (
    <section className="tag-col">
      <h3 className={`reason-label${kind === 'win' ? ' good' : ''}`}>{kind === 'win' ? 'What went right' : 'What went wrong'}</h3>
      <h4 className="tag-sub">Your tags</h4>
      {mine.length ? (
        <ul className="tag-list">
          {mine.map((t) => (
            <TagRow key={t.id} tag={t} uses={uses[t.id] ?? 0}
              others={[...mine.filter((o) => o.id !== t.id).map((o) => ({ ref: o.id, name: o.name, auto: false })), ...auto.map((a) => ({ ref: a, name: a, auto: true }))]} />
          ))}
        </ul>
      ) : <p className="muted small">None yet. Add one here, or with + New when you tag a game.</p>}
      <form className="tag-add-row" onSubmit={(e) => { e.preventDefault(); if (name.trim()) add() }}>
        <input aria-label={`New ${kind} reason`} placeholder={kind === 'win' ? 'e.g. Good prizing' : 'e.g. Bad prizing'} value={name} maxLength={40}
          onChange={(e) => { setName(e.target.value); setError(null) }} />
        <button className="secondary" disabled={busy || !name.trim()}><Icon name="plus" /> Add</button>
      </form>
      {error && <p className="error small">{error}</p>}
      <h4 className="tag-sub">Auto tags <span className="muted small">set from the game log, so they can&apos;t be renamed</span></h4>
      <ul className="auto-list">
        {[...auto].sort((a, b) => (uses[b] ?? 0) - (uses[a] ?? 0)).map((a) => (
          <li key={a}><TagPill tag={{ ref: a, name: a, auto: true }} kind={kind} /><span className="muted small">{uses[a] ?? 0}</span></li>
        ))}
      </ul>
    </section>
  )
}

/** The Tags section of Settings. `uses` counts games per tag, by kind. */
export default function TagSettings({ custom, uses }: { custom: CustomTag[]; uses: Record<TagKind, Record<string, number>> }) {
  return (
    <div className="panel tag-settings">
      <h2 style={{ marginTop: 0 }}>Tags</h2>
      <p className="small">The reasons you tag games with. Renaming one of your tags changes it on every game it&apos;s on.</p>
      <div className="tag-legend" aria-label="How tags look">
        <span className="tag-legend-item"><TagPill tag={{ ref: 'a', name: 'Auto', auto: true }} kind="loss" /><TagPill tag={{ ref: 'b', name: 'Auto', auto: true }} kind="win" /><span className="muted small">found in the log</span></span>
        <span className="tag-legend-item"><TagPill tag={{ ref: 'c', name: 'Yours', auto: false }} kind="loss" /><TagPill tag={{ ref: 'd', name: 'Yours', auto: false }} kind="win" /><span className="muted small">added by you</span></span>
        <span className="tag-legend-item muted small">Red went wrong, green went right.</span>
      </div>
      <div className="tag-cols">
        <TagColumn kind="loss" custom={custom} uses={uses.loss} />
        <TagColumn kind="win" custom={custom} uses={uses.win} />
      </div>
    </div>
  )
}
