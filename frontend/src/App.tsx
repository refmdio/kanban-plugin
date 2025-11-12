import React, { useEffect, useMemo, useState } from 'react'
import type { Host, ExecResult, HostMode } from '@refmdio/plugin-sdk'
import { createRecordStore, resolveDocId, createMarkdownRenderer, createMarkdownEditor } from '@refmdio/plugin-sdk'

import { exec } from './host'
import type { CardData, Column, KanbanConfig, RecordItem, ActivityData, CommentData } from './types'
import { resolveIdentity, initial } from './services/identity'

type Props = { host: Host }

const STYLE = `
/* Density tokens */
.kanban{ --lane-w: 360px; --gap: .75rem; --pad: .6rem; --radius: .75rem; }
.kanban[data-density="compact"]{ --lane-w: 320px; --gap: .5rem; --pad: .5rem; --radius: .5rem; }

/* Container */
.kanban{ position:relative; height:100%; display:flex; flex-direction:column; }
.kanban .toolbar{ display:flex; align-items:center; justify-content:space-between; gap:.75rem; padding:.25rem 0 .5rem; }
.kanban .muted{ color: var(--muted-foreground,#6b7280); font-size:.8rem }

/* Board lanes (Jira/GH Projects風) */
.kanban .board{ position:relative; display:flex; height:100%; gap:var(--gap); overflow-x:auto; overflow-y:hidden; padding-bottom:.5rem; scroll-snap-type:x mandatory; }
.kanban .column{ flex:0 0 var(--lane-w); max-width:calc(var(--lane-w) + 20px); display:flex; flex-direction:column; height:100%; min-height:0; background: transparent; border: none; border-radius: 0; box-shadow: none; scroll-snap-align:start; }
.kanban .column.drop-over{ background: transparent; }
.kanban .column-header{ position:sticky; top:0; z-index:1; display:flex; align-items:center; justify-content:space-between; gap:.5rem; padding:.5rem var(--pad); border-bottom:1px solid var(--border,rgba(120,120,120,.12)); background: transparent; backdrop-filter: none; border-top-left-radius:0; border-top-right-radius:0; }
.kanban .column-title{ display:flex; align-items:center; gap:.5rem; font-weight:600; color: var(--foreground,#111827); }
.kanban .color{ width:.6rem; height:.6rem; border-radius:9999px; box-shadow: 0 0 0 1px rgba(0,0,0,.06) inset; }
.kanban .column-body{ display:flex; flex-direction:column; gap:var(--gap); padding:var(--pad); flex:1 1 auto; overflow-y:auto; min-height:0; -webkit-overflow-scrolling: touch; }

/* Inputs & buttons */
.kanban .input, .kanban .textarea, .kanban select{ width:100%; padding:.5rem .6rem; border-radius:.5rem; border:1px solid var(--border,rgba(120,120,120,.18)); background: var(--background,#fff); color: var(--foreground,#111); }
.kanban .textarea{ min-height:4.5rem; resize:vertical; }
.kanban .row{ display:flex; align-items:center; gap:.5rem; }
.kanban .stack{ display:flex; flex-direction:column; gap:.5rem; }
.kanban .btn{ height:2rem; padding:0 .7rem; border-radius:.5rem; border:1px solid var(--border,rgba(120,120,120,.18)); background: var(--muted,#f6f7f9); color: var(--foreground,#111); font-size:.85rem; display:inline-flex; align-items:center; gap:.4rem; transition: background-color .15s ease, border-color .15s ease, color .15s ease; }
.kanban .btn:hover{ background: color-mix(in srgb, var(--accent, #e5e7eb) 50%, transparent) }
.kanban .btn.primary{ background: color-mix(in srgb, var(--primary,#3b82f6) 16%, transparent); border-color: color-mix(in srgb, var(--primary,#3b82f6) 45%, transparent); color: var(--primary,#3b82f6); }
.kanban .btn.ghost{ background: transparent; }
.kanban .btn.destructive{ background: color-mix(in srgb, var(--destructive, #ef4444) 16%, transparent); border-color: color-mix(in srgb, var(--destructive, #ef4444) 45%, transparent); color: color-mix(in srgb, var(--destructive, #ef4444) 80%, black); }
.kanban .btn.destructive:hover{ background: color-mix(in srgb, var(--destructive, #ef4444) 26%, transparent); }
.kanban .btn.icon{ width:1.9rem; padding:0; justify-content:center; }
.kanban .btn.sm{ height:1.6rem; font-size:.78rem; }
.kanban .kanban-card{ cursor: grab; }
.kanban .kanban-card:active{ cursor: grabbing; }
/* small icon buttons for actions */
.kanban .iconbtn{ height:1.8rem; width:1.8rem; border-radius:.375rem; display:inline-flex; align-items:center; justify-content:center; border:1px solid var(--border,rgba(120,120,120,.18)); background: var(--muted,#f6f7f9); color: var(--foreground,#111); }
.kanban .iconbtn:hover{ background: color-mix(in srgb, var(--accent,#e5e7eb) 40%, transparent) }
/* spacing for comment markdown */
.kanban .comment-md{ margin-left:.5rem; margin-bottom:.5rem; }
/* DnD visual hints */
.kanban .column-body.drop-over{ background: color-mix(in srgb, var(--accent,#e5e7eb) 18%, transparent); border-radius: .5rem; transition: background-color .12s ease; }
.kanban .drop-hint{ height: 10px; border-radius: 4px; background: color-mix(in srgb, var(--primary,#3b82f6) 40%, transparent); margin: .25rem 0; box-shadow: 0 0 0 2px color-mix(in srgb, var(--primary,#3b82f6) 20%, transparent); }
/* Scrap-like comment styling */

/* Cards */
.kanban .card{ position:relative; background: var(--card,#fff); border:1px solid var(--border,rgba(120,120,120,.14)); border-radius:var(--radius); padding:calc(var(--pad) - .05rem); box-shadow: 0 1px 1px rgba(0,0,0,.03); transition: background-color .15s ease, border-color .15s ease, box-shadow .15s ease; overflow:hidden; }
.kanban .card::before{ content:""; position:absolute; left:0; top:0; bottom:0; width:3px; background: var(--col, transparent); border-top-left-radius:var(--radius); border-bottom-left-radius:var(--radius); }
.kanban .card:hover{ border-color: color-mix(in srgb, var(--primary,#3b82f6) 40%, transparent); box-shadow: 0 2px 6px rgba(0,0,0,.06); }
.kanban .card h4{ margin:0 0 .25rem 0; font-size:.95rem; line-height:1.3; }
.kanban .card .desc{ margin:0; font-size:.85rem; color: var(--muted-foreground,#6b7280); white-space:pre-wrap; }
.kanban .card .desc.clamp{ display:-webkit-box; -webkit-line-clamp:3; -webkit-box-orient:vertical; overflow:hidden; }
.kanban .chip{ display:inline-flex; align-items:center; gap:.35rem; padding:.15rem .45rem; border:1px solid var(--border,rgba(120,120,120,.18)); border-radius:999px; font-size:.72rem; color:var(--muted-foreground,#6b7280); }
.kanban .meta{ display:flex; align-items:center; gap:.35rem; color: var(--muted-foreground,#6b7280); font-size:.72rem; }
/* Card grid layout */
.kanban .card-grid{ display:grid; grid-template-columns: 1fr auto; grid-template-rows: auto auto; column-gap:.5rem; row-gap:.35rem; align-items:start; min-height: 78px; }
.kanban .title-btn{ all: unset; cursor: pointer; color: inherit; font-weight:600; padding-left:.5rem; display:inline-block; }
.kanban .title-btn:hover{ text-decoration: underline; }
/* Dialog */
.kanban .dialog-backdrop{ position:absolute; inset:0; background: color-mix(in srgb, black 30%, transparent); backdrop-filter: blur(2px); display:flex; align-items:center; justify-content:center; padding: 1rem; z-index: 50; }
.kanban .dialog{ width: 520px; max-width: 100%; background: var(--card,#fff); border:1px solid var(--border,rgba(120,120,120,.18)); border-radius: .75rem; box-shadow: 0 10px 30px rgba(0,0,0,.12); }
.kanban .dialog-header{ padding:.8rem .9rem; border-bottom:1px solid var(--border,rgba(120,120,120,.14)); font-weight:600; }
.kanban .dialog-body{ padding:.9rem; display:flex; flex-direction:column; gap:.6rem; }
.kanban .dialog-footer{ padding:.8rem .9rem; border-top:1px solid var(--border,rgba(120,120,120,.14)); display:flex; justify-content:flex-end; gap:.5rem; }
.kanban .pri-low{ background: color-mix(in srgb, #22c55e 12%, transparent); border-color: color-mix(in srgb, #22c55e 40%, transparent); color:#15803d; }
.kanban .pri-medium{ background: color-mix(in srgb, #f59e0b 12%, transparent); border-color: color-mix(in srgb, #f59e0b 40%, transparent); color:#b45309; }
.kanban .pri-high{ background: color-mix(in srgb, #ef4444 12%, transparent); border-color: color-mix(in srgb, #ef4444 40%, transparent); color:#b91c1c; }
/* Sheet (right-side overlay) */
.kanban .sheet-backdrop{ position:absolute; inset:0; background: color-mix(in srgb, black 30%, transparent); backdrop-filter: blur(2px); display:flex; align-items:stretch; justify-content:flex-end; z-index: 50; }
.kanban .sheet{ width: min(70%, 1200px); max-width: 100%; background: var(--card,#fff); border-left:1px solid var(--border,rgba(120,120,120,.18)); box-shadow: -8px 0 24px rgba(0,0,0,.12); display:flex; flex-direction:column; }
.kanban .sheet-header{ padding:.9rem; border-bottom:1px solid var(--border,rgba(120,120,120,.14)); display:flex; align-items:center; justify-content:space-between; gap:.5rem; position:sticky; top:0; background:var(--card,#fff); z-index:1 }
.kanban .sheet-body{ padding:.9rem; overflow:auto; display:flex; flex-direction:column; gap:.75rem; }
.kanban .sheet-footer{ padding:.9rem; border-top:1px solid var(--border,rgba(120,120,120,.14)); display:flex; justify-content:flex-end; gap:.5rem; }
/* Timeline visuals */
.kanban .timeline{ position:relative; --axis: 12px; --gutter: 16px; --dot: 10px; padding-left: calc(var(--axis) + var(--gutter)); }
.kanban .timeline::before{ content:""; position:absolute; left: var(--axis); top:.4rem; bottom:.4rem; width:2px; background: var(--border, rgba(120,120,120,.18)); }
.kanban .tl-date{ color: var(--muted-foreground,#6b7280); font-size:.75rem; margin:.25rem 0; }
.kanban .tl-item{ position:relative; display:flex; gap:.5rem; margin:1rem 0; }
.kanban .tl-dot{ position:absolute; left: calc(-1 * var(--gutter) - var(--dot)/2); top:.6rem; width: var(--dot); height: var(--dot); border-radius:999px; background: var(--primary,#3b82f6); border: 2px solid var(--card,#fff); }
.kanban .tl-card{ flex:1 1 auto; }
.kanban .activity-text{ font-size:.95rem; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
.kanban .avatar{ height:1.5rem; width:1.5rem; border-radius:999px; background: var(--muted,#e5e7eb); display:flex; align-items:center; justify-content:center; font-size:.8rem; font-weight:600; }
/* Add column (+) button */
.kanban .add-col{ align-self:flex-start; position:sticky; top:0; margin-top:.25rem; margin-right:.25rem; width:2rem; height:2rem; display:flex; align-items:center; justify-content:center; border-radius:9999px; border:1px dashed var(--border,rgba(120,120,120,.28)); color: var(--muted-foreground,#6b7280); background: transparent; flex:0 0 auto; cursor: pointer; transition: background-color .15s ease, border-color .15s ease, color .15s ease; }
.kanban .add-col:hover{ background: color-mix(in srgb, var(--accent,#e5e7eb) 35%, transparent); border-color: color-mix(in srgb, var(--accent,#e5e7eb) 60%, transparent); }
.kanban .add-col:active{ transform: translateY(1px); }
.kanban .add-col{ flex:0 0 var(--lane-w); max-width:calc(var(--lane-w) + 20px); display:flex; align-items:center; justify-content:center; border:1px dashed var(--border,rgba(120,120,120,.28)); border-radius:var(--radius); color: var(--muted-foreground,#6b7280); cursor:pointer; user-select:none; }
.kanban .add-col:hover{ background: color-mix(in srgb, var(--accent,#e5e7eb) 28%, transparent); }
`

function makeContext(host: Host) {
  const exec = async (action: string, payload?: any): Promise<ExecResult> => {
    const call = host.exec ?? host.api?.exec
    if (typeof call !== 'function') throw new Error('host.exec not available')
    return await call(action, payload ?? {})
  }
  const mode: HostMode = (host as any)?.context?.mode ?? 'primary'
  const docId = (host as any)?.context?.docId ?? resolveDocId((host as any)?.context?.route)
  const token = (host as any)?.context?.token ?? null
  return { pluginId: 'kanban', host, docId, token, mode, exec, execAction: exec }
}

export function App({ host }: Props) {
  const context = useMemo(() => makeContext(host), [host])
  const docId = context.docId ?? undefined
  const renderer = useMemo(() => createMarkdownRenderer(host), [host])
  const [config, setConfig] = useState<KanbanConfig>({ columns: [] })
  // compact mode removed per request
  const [addColOpen, setAddColOpen] = useState(false)
  const [newColName, setNewColName] = useState('')
  const [newColColor, setNewColColor] = useState('')
  const [sheet, setSheet] = useState<{ open: boolean, card: RecordItem<CardData> | null }>({ open: false, card: null })

  // Records store for cards
  const cardsStore = useMemo(() => createRecordStore<CardData>({
    context,
    kind: 'card',
    actionNames: {
      create: 'kanban.create_card',
      update: 'kanban.update_card',
      delete: 'kanban.delete_card',
    },
    actionPayloads: {
      create: ({ docId, data }) => ({ docId, data }),
      update: ({ recordId, patch }) => ({ id: recordId, patch }),
      delete: ({ recordId }) => ({ id: recordId }),
    },
  }), [context])

  // Comments store (doc-scoped, kind: comment)
  const commentsStore = useMemo(() => createRecordStore<CommentData>({
    context,
    kind: 'comment',
    actionNames: {
      create: 'kanban.create_comment',
      update: 'kanban.update_comment',
      delete: 'kanban.delete_comment',
    },
    actionPayloads: {
      create: ({ docId, data }) => ({ docId, data }),
      update: ({ recordId, patch }) => ({ id: recordId, patch }),
      delete: ({ recordId }) => ({ id: recordId }),
    },
  }), [context])

  // Activities store (doc-scoped, kind: activity)
  const activitiesStore = useMemo(() => createRecordStore<ActivityData>({
    context,
    kind: 'activity',
    actionNames: {
      create: 'kanban.create_activity',
      update: 'kanban.update_activity',
      delete: 'kanban.delete_activity',
    },
    actionPayloads: {
      create: ({ docId, data }) => ({ docId, data }),
      update: ({ recordId, patch }) => ({ id: recordId, patch }),
      delete: ({ recordId }) => ({ id: recordId }),
    },
  }), [context])

  const [cards, setCards] = useState<RecordItem<CardData>[]>([])

  // Load columns from KV
  useEffect(() => {
    let mounted = true
    ;(async () => {
      const res = await context.execAction('host.kv.get', { docId, key: 'kanban', token: context.token ?? undefined })
      const value = (res?.data?.value ?? res?.data) as KanbanConfig | undefined
      if (mounted) setConfig(value ?? { columns: [
        { id: 'todo', name: 'Todo', color: '#94a3b8' },
        { id: 'inprogress', name: 'In Progress', color: '#f59e0b' },
        { id: 'done', name: 'Done', color: '#10b981' },
      ]})
    })()
    return () => { mounted = false }
  }, [context, docId])

  // Subscribe to cards
  useEffect(() => {
    const unsub = cardsStore.subscribe(setCards)
    cardsStore.list().catch(() => {})
    return () => { try { unsub() } catch {} }
  }, [cardsStore])

  const [comments, setComments] = useState<RecordItem<{ cardId: string; content: string }>[]>([])
  const [identity, setIdentity] = useState<{ id: string; name: string } | null>(null)
  useEffect(() => {
    const unsub = commentsStore.subscribe(setComments)
    commentsStore.list().catch(() => {})
    return () => { try { unsub() } catch {} }
  }, [commentsStore])
  useEffect(() => { resolveIdentity(host).then(setIdentity).catch(() => {}) }, [host])

  const [activities, setActivities] = useState<RecordItem<ActivityData>[]>([])
  useEffect(() => {
    const unsub = activitiesStore.subscribe(setActivities)
    activitiesStore.list().catch(() => {})
    return () => { try { unsub() } catch {} }
  }, [activitiesStore])

  const byColumn = useMemo(() => {
    const map: Record<string, RecordItem<CardData>[]> = {}
    for (const c of config.columns) map[c.id] = []
    for (const r of cards) {
      const col = r.data.columnId
      if (!map[col]) map[col] = []
      map[col].push(r)
    }
    for (const id of Object.keys(map)) map[id] = map[id].sort((a,b) => (a.data.order ?? 0) - (b.data.order ?? 0))
    return map
  }, [cards, config])

  const COLOR_PRESETS = useMemo(() => [
    '#94a3b8', // slate
    '#3b82f6', // blue
    '#10b981', // green
    '#f59e0b', // amber
    '#ef4444', // red
    '#a855f7', // purple
    '#ec4899', // pink
    '#22c55e', // emerald
    '#14b8a6', // teal
  ], [])

  async function saveColumns(next: KanbanConfig) {
    setConfig(next)
    await context.execAction('host.kv.put', { docId: context.docId, key: 'kanban', value: next, token: context.token ?? undefined })
  }

  async function renameColumn(columnId: string, name: string) {
    const next = { columns: config.columns.map(c => c.id === columnId ? { ...c, name } : c) }
    await saveColumns(next)
  }

  async function recolorColumn(columnId: string, color?: string) {
    const next = { columns: config.columns.map(c => c.id === columnId ? { ...c, color } : c) }
    await saveColumns(next)
  }

  async function deleteColumn(columnId: string) {
    if (config.columns.length <= 1) return // keep at least one
    const nextCols = config.columns.filter(c => c.id !== columnId)
    const fallback = nextCols[0]?.id
    // move cards from removed column to fallback
    const affected = byColumn[columnId] ?? []
    for (let i = 0; i < affected.length; i++) {
      const r = affected[i]
      await context.execAction('kanban.move_card', { id: r.id, columnId: fallback, order: (byColumn[fallback]?.length ?? 0) + 1 + i })
    }
    await cardsStore.list().catch(() => {})
    await saveColumns({ columns: nextCols })
  }

  async function createCard(columnId: string, title: string, description?: string, due?: string, priority?: 'low'|'medium'|'high') {
    const order = (byColumn[columnId]?.length ?? 0) + 1
    await cardsStore.create({ title, description, columnId, order, due, priority })
    await activitiesStore.create({ cardId: 'latest', type: 'created', at: new Date().toISOString(), to: { columnId } })
  }

  async function moveCard(id: string, columnId: string, order?: number) {
    const prev = cards.find(c => c.id === id)
    await context.execAction('kanban.move_card', { id, columnId, order })
    await cardsStore.list().catch(() => {})
    await activitiesStore.create({ cardId: id, type: 'moved', at: new Date().toISOString(), from: { columnId: prev?.data.columnId }, to: { columnId, order } })
  }

  async function updateCard(id: string, patch: Partial<CardData>) {
    const prev = cards.find(c => c.id === id)
    await cardsStore.update(id, patch)
    const changed: string[] = []
    if (patch.title && patch.title !== prev?.data.title) changed.push('title')
    if (patch.description !== undefined && patch.description !== prev?.data.description) changed.push('description')
    if (patch.due !== undefined && patch.due !== prev?.data.due) changed.push('due')
    if (patch.priority !== undefined && patch.priority !== prev?.data.priority) changed.push('priority')
    if (changed.length) {
      await activitiesStore.create({ cardId: id, type: 'edited', at: new Date().toISOString(), fields: changed, from: prev?.data, to: patch })
    }
  }

  async function deleteCard(id: string) {
    await cardsStore.remove(id)
  }

  return (
    <div className="kanban">
      <style>{STYLE}</style>
      <div className="toolbar">
        <div className="muted">Kanban • {config.columns.length} columns • {cards.length} cards</div>
        <div className="row"></div>
      </div>

      <div className="board">
        {config.columns.map(col => (
          <ColumnView key={col.id}
            column={col}
            cards={byColumn[col.id] ?? []}
            allColumns={config.columns}
            onCreate={createCard}
            onMove={moveCard}
            onUpdate={updateCard}
            onDelete={deleteCard}
            onRename={renameColumn}
            onRecolor={recolorColumn}
            onRemove={deleteColumn}
            colorPresets={COLOR_PRESETS}
            onOpen={(card) => setSheet({ open: true, card })}
            renderer={renderer}
            context={context}
            host={host}
          />
        ))}
        <div className="add-col" role="button" title="Add column" aria-label="Add column" onClick={() => { setNewColName(''); setNewColColor(''); setAddColOpen(true) }}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M11 11V5h2v6h6v2h-6v6h-2v-6H5v-2h6z"/>
          </svg>
        </div>
      </div>
      {addColOpen && (
        <div className="dialog-backdrop" onClick={(e) => { if (e.target === e.currentTarget) setAddColOpen(false) }}>
          <div className="dialog" role="dialog" aria-modal="true">
            <div className="dialog-header">Add Column</div>
            <div className="dialog-body">
              <label className="stack">
                <span className="muted">Name</span>
                <input className="input" autoFocus placeholder="e.g. Backlog" value={newColName} onChange={(e) => setNewColName(e.target.value)} />
              </label>
              <label className="stack">
                <span className="muted">Color (optional)</span>
                <input className="input" placeholder="#3b82f6 or css color" value={newColColor} onChange={(e) => setNewColColor(e.target.value)} />
              </label>
              <div className="stack">
                <span className="muted">Presets</span>
                <div className="row" style={{ flexWrap:'wrap', gap:'.35rem' }}>
                  {COLOR_PRESETS.map((c, i) => (
                    <button key={i} className="btn icon" title={c} style={{ background:c, borderColor:'rgba(0,0,0,.08)' }} onClick={() => setNewColColor(c)} />
                  ))}
                  <button className="btn sm" onClick={() => setNewColColor('')}>Clear</button>
                </div>
              </div>
            </div>
            <div className="dialog-footer">
              <button className="btn ghost" onClick={() => setAddColOpen(false)}>Cancel</button>
              <button className="btn primary" onClick={async () => {
                const name = newColName.trim(); if (!name) return;
                const id = name.toLowerCase().replace(/\s+/g,'-')
                const color = newColColor.trim() || undefined
                await saveColumns({ columns: [...config.columns, { id, name, color }] })
                setAddColOpen(false)
              }}>Add</button>
            </div>
          </div>
        </div>
      )}
      <Sheet
        open={sheet.open}
        card={sheet.card}
        onClose={() => setSheet({ open:false, card: null })}
        onUpdate={updateCard}
        onDelete={async (id) => { await deleteCard(id); setSheet({ open:false, card: null }) }}
        comments={comments.filter(c => c.data.cardId === sheet.card?.id)}
        activities={activities.filter(a => a.data.cardId === sheet.card?.id)}
        onAddComment={async (content) => {
          if (!sheet.card) return; await commentsStore.create({ cardId: sheet.card.id, content, authorId: identity?.id, authorName: identity?.name });
        }}
        onDeleteComment={async (id) => { await commentsStore.remove(id) }}
        onUpdateComment={async (id, patch) => { await commentsStore.update(id, patch) }}
        identity={identity}
        renderer={renderer}
        context={context}
        host={host}
      />
    </div>
  )
}

// (Removed) legacy AddColumn input

function ColumnView({ column, cards, allColumns, onCreate, onMove, onUpdate, onDelete, onRename, onRecolor, onRemove, colorPresets, onOpen, renderer, context, host }:{
  column: Column
  cards: RecordItem<CardData>[]
  allColumns: Column[]
  onCreate: (columnId: string, title: string, description?: string, due?: string, priority?: 'low'|'medium'|'high') => void
  onMove: (id: string, columnId: string, order?: number) => void
  onUpdate: (id: string, patch: Partial<CardData>) => void
  onDelete: (id: string) => void
  onRename: (columnId: string, name: string) => void | Promise<void>
  onRecolor: (columnId: string, color?: string) => void | Promise<void>
  onRemove: (columnId: string) => void | Promise<void>
  colorPresets: string[]
  onOpen: (card: RecordItem<CardData>) => void
  renderer: ReturnType<typeof createMarkdownRenderer>
  context: ReturnType<typeof makeContext>
  host: Host
}) {
  const bodyRef = React.useRef<HTMLDivElement|null>(null)
  const colRef = React.useRef<HTMLDivElement|null>(null)
  const menuRef = React.useRef<HTMLDivElement|null>(null)
  const renameInputRef = React.useRef<HTMLInputElement|null>(null)
  const [dropIndex, setDropIndex] = useState<number | null>(null)
  const [isOver, setIsOver] = useState(false)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [title, setTitle] = useState('')
  const [desc, setDesc] = useState('')
  const [due, setDue] = useState('')
  const [priority, setPriority] = useState<CardData['priority']|''>('')
  const [menuOpen, setMenuOpen] = useState(false)
  const [renaming, setRenaming] = useState(false)
  const [name, setName] = useState(column.name)

  // Focus the rename input when toggled on
  useEffect(() => {
    if (renaming) renameInputRef.current?.focus()
  }, [renaming])

  // Close menu on outside click or Escape
  useEffect(() => {
    if (!menuOpen) return
    const onDocClick = (e: MouseEvent) => {
      const el = menuRef.current
      if (el && !el.contains(e.target as Node)) setMenuOpen(false)
    }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setMenuOpen(false) }
    document.addEventListener('mousedown', onDocClick)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDocClick)
      document.removeEventListener('keydown', onKey)
    }
  }, [menuOpen])
  return (
    <div className={`column ${isOver ? 'drop-over' : ''}`} ref={colRef}
      onDragEnter={(e) => { e.preventDefault(); setIsOver(true) }}
      onDragOver={(e) => {
        e.preventDefault()
        const container = bodyRef.current
        if (!container) return
        const items = Array.from(container.querySelectorAll('.kanban-card')) as HTMLElement[]
        if (items.length === 0) { setDropIndex(0); return }
        const y = e.clientY
        const tolerance = 10
        let idx = items.length
        for (let i = 0; i < items.length; i++) {
          const rect = items[i].getBoundingClientRect()
          const center = rect.top + rect.height / 2
          if (y < center + tolerance) { idx = i; break }
        }
        setDropIndex(idx)
      }}
      onDragLeave={(e) => { if (e.currentTarget.contains(e.relatedTarget as Node)) return; setIsOver(false); setDropIndex(null) }}
      onDrop={(e) => {
        e.preventDefault()
        const drag = ((): string => { try { return JSON.parse(e.dataTransfer.getData('application/json'))?.id } catch { return '' } })()
        if (!drag) { setIsOver(false); setDropIndex(null); return }
        const order = (dropIndex ?? cards.length) + 1
        onMove(drag, column.id, order)
        setIsOver(false); setDropIndex(null)
      }}>
      <div className="column-header">
        <div className="column-title">
          <span className="color" style={{ background: column.color || 'var(--accent,#e5e7eb)' }} />
          {!renaming ? (
            <span>{column.name}</span>
          ) : (
            <input ref={renameInputRef} className="input" style={{ width: '10rem' }} value={name} onChange={e => setName(e.target.value)} onKeyDown={async (e) => {
              if (e.key === 'Enter') { await onRename(column.id, name.trim() || column.name); setRenaming(false) }
              if (e.key === 'Escape') { setRenaming(false); setName(column.name) }
            }} />
          )}
        </div>
        <div className="row">
          <span className="muted">{cards.length}</span>
          <button className="btn icon sm" title="Add card" onClick={() => { setDialogOpen(true); setTitle(''); setDesc(''); setDue(''); setPriority('') }}>＋</button>
          <button className="btn icon sm" title="Column menu" onClick={() => setMenuOpen(v => !v)}>⋯</button>
        </div>
      </div>
      {menuOpen && (
        <div ref={menuRef} style={{ position:'absolute', right: '.5rem', marginTop: '.25rem', zIndex: 10 }}>
          <div className="card" style={{ padding: '.4rem' }}>
            <div className="stack">
              {!renaming ? (
                <button className="btn sm" onClick={() => { setRenaming(true); setMenuOpen(false) }}>Rename</button>
              ) : null}
              <div className="stack">
                <div className="muted">Color</div>
                <div className="row" style={{ flexWrap:'wrap', gap:'.35rem' }}>
                  {colorPresets.map((c, i) => (
                    <button key={i} className="btn icon" title={c} style={{ background:c, borderColor:'rgba(0,0,0,.08)' }} onClick={() => { onRecolor(column.id, c); setMenuOpen(false) }} />
                  ))}
                  <button className="btn sm" onClick={() => { onRecolor(column.id, undefined); setMenuOpen(false) }}>Clear</button>
                </div>
              </div>
              <button className="btn destructive sm" onClick={() => { onRemove(column.id); setMenuOpen(false) }}>Delete column</button>
            </div>
          </div>
        </div>
      )}
      <div className={`column-body ${isOver ? 'drop-over' : ''}`} ref={bodyRef}>
        <div className="stack">
          {cards.length === 0 ? (
            <div className="muted" style={{ padding: '.25rem 0' }}>No cards</div>
          ) : null}
          {cards.map((card, i) => (
            <React.Fragment key={card.id}>
              {isOver && dropIndex === i ? <div className="drop-hint" /> : null}
              <CardView item={card} columnColor={column.color} columns={allColumns} onMove={onMove} onUpdate={onUpdate} onDelete={onDelete} onOpen={onOpen} />
            </React.Fragment>
          ))}
          {isOver && dropIndex !== null && dropIndex >= cards.length ? <div className="drop-hint" /> : null}
        </div>
        {dialogOpen && (
          <div className="dialog-backdrop" onClick={(e) => { if (e.target === e.currentTarget) setDialogOpen(false) }}>
            <div className="dialog" role="dialog" aria-modal="true">
              <div className="dialog-header">Add Card to {column.name}</div>
              <div className="dialog-body">
                <label className="stack">
                  <span className="muted">Title</span>
                  <input className="input" autoFocus placeholder="e.g. Prepare release notes" value={title} onChange={e => setTitle(e.target.value)} />
                </label>
                <div className="stack">
                  <span className="muted">Details</span>
                  <DescriptionEditor value={desc} onChange={setDesc} renderer={renderer} context={context} host={host} />
                </div>
                <div className="row" style={{ gap: '.75rem' }}>
                  <label className="stack" style={{ flex: 1 }}>
                    <span className="muted">Due Date</span>
                    <input className="input" type="date" value={due} onChange={e => setDue(e.target.value)} />
                  </label>
                  <label className="stack" style={{ width: '12rem' }}>
                    <span className="muted">Priority</span>
                    <select className="input" value={priority} onChange={e => setPriority(e.target.value as CardData['priority'] | '')}>
                      <option value="">None</option>
                      <option value="low">Low</option>
                      <option value="medium">Medium</option>
                      <option value="high">High</option>
                    </select>
                  </label>
                </div>
              </div>
              <div className="dialog-footer">
                <button className="btn ghost" onClick={() => setDialogOpen(false)}>Cancel</button>
                <button className="btn primary" onClick={async () => {
                  const t = title.trim(); if (!t) return;
                  await onCreate(column.id, t, desc || undefined, due || undefined, (priority || undefined) as CardData['priority'] | undefined)
                  setDialogOpen(false)
                }}>Add</button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

function CardView({ item, columnColor, columns, onMove, onUpdate, onDelete, onOpen }:{
  item: RecordItem<CardData>
  columnColor?: string
  columns: Column[]
  onMove: (id: string, columnId: string, order?: number) => void
  onUpdate: (id: string, patch: Partial<CardData>) => void
  onDelete: (id: string) => void
  onOpen: (card: RecordItem<CardData>) => void
}) {
  const [clamp, setClamp] = useState(true)
  return (
    <div className="card kanban-card" draggable
      onDragStart={(e) => {
        try { e.dataTransfer.setData('application/json', JSON.stringify({ id: item.id, from: item.data.columnId })) } catch {}
        e.dataTransfer.setData('text/plain', item.id)
        e.dataTransfer.effectAllowed = 'move'
      }}
      onDragEnd={() => { /* no-op */ }}
      style={{ ['--col' as any]: columnColor || 'transparent' }}>
      <div className="card-grid">
        {/* Top-left: Title (plain text, clickable) */}
        <div>
          <button className="title-btn" onClick={() => onOpen(item)}>
            {item.data.title}
          </button>
        </div>
        {/* Top-right: Priority (pill) */}
        <div style={{ justifySelf: 'end' }}>
          {item.data.priority ? (
            <span className={"chip " + (item.data.priority === 'high' ? 'pri-high' : item.data.priority === 'medium' ? 'pri-medium' : 'pri-low')}>{item.data.priority}</span>
          ) : null}
        </div>
        {/* Bottom-left: Tags */}
        <div style={{ alignSelf: 'end' }}>
          {Array.isArray(item.data.tags) && item.data.tags.length > 0 ? (
            <div className="row" style={{ flexWrap:'wrap' }}>
              {item.data.tags.map((t, i) => <span className="chip" key={i}>#{t}</span>)}
            </div>
          ) : null}
        </div>
        {/* Bottom-right: Due (plain text) */}
        <div style={{ justifySelf: 'end', alignSelf: 'end' }} className="muted">
          {item.data.due ? (<>Due: {item.data.due}</>) : null}
        </div>
      </div>
    </div>
  )
}

function Sheet({ open, card, onClose, onUpdate, onDelete, comments, activities, onAddComment, onDeleteComment, onUpdateComment, identity, renderer, context, host }:{
  open: boolean
  card: RecordItem<CardData> | null
  onClose: () => void
  onUpdate: (id: string, patch: Partial<CardData>) => void | Promise<void>
  onDelete: (id: string) => void | Promise<void>
  comments: RecordItem<{ cardId: string; content: string }>[]
  activities: RecordItem<ActivityData>[]
  onAddComment: (content: string) => void | Promise<void>
  onDeleteComment: (id: string) => void | Promise<void>
  onUpdateComment: (id: string, patch: { content?: string }) => void | Promise<void>
  identity: { id: string; name: string } | null
  renderer: ReturnType<typeof createMarkdownRenderer>
  context: ReturnType<typeof makeContext>
  host: Host
}) {
  const [title, setTitle] = useState(card?.data.title || '')
  const [desc, setDesc] = useState(card?.data.description || '')
  const [due, setDue] = useState(card?.data.due || '')
  const [priority, setPriority] = useState<CardData['priority'] | ''>(card?.data.priority || '')
  const [comment, setComment] = useState('')
  const [editing, setEditing] = useState(false)
  const [editingCommentId, setEditingCommentId] = useState<string | null>(null)
  const [commentDraft, setCommentDraft] = useState('')
  useEffect(() => {
    setTitle(card?.data.title || '')
    setDesc(card?.data.description || '')
    setDue(card?.data.due || '')
    setPriority(card?.data.priority || '')
    setComment('')
    setEditing(false)
  }, [card?.id])
  if (!open || !card) return null
  return (
    <div className="sheet-backdrop" onClick={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div className="sheet" role="dialog" aria-modal="true">
        <div className="sheet-header">
          <strong style={{ overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{card.data.title}</strong>
          <div className="row" style={{ gap: '.5rem' }}>
            {!editing ? (
              <>
                <button className="btn" onClick={() => setEditing(true)}>Edit</button>
                <button className="btn destructive" onClick={() => onDelete(card.id)}>Delete</button>
              </>
            ) : (
              <>
                <button className="btn" onClick={async () => { await onUpdate(card.id, { title, description: desc, due: due || undefined, priority: (priority || undefined) as CardData['priority'] | undefined }); setEditing(false) }}>Save</button>
                <button className="btn ghost" onClick={() => { setTitle(card.data.title); setDesc(card.data.description || ''); setDue(card.data.due || ''); setPriority(card.data.priority || ''); setEditing(false) }}>Cancel</button>
                <button className="btn destructive" onClick={() => onDelete(card.id)}>Delete</button>
              </>
            )}
          </div>
        </div>
        <div className="sheet-body">
          {/* Details */}
          {!editing ? (
            <div className="stack">
              {card.data.description ? (
                <div className="stack">
                  <div className="muted">Details</div>
                  <Markdown text={card.data.description || ''} renderer={renderer} context={context} host={host} />
                </div>
              ) : null}
              <div className="row" style={{ flexWrap:'wrap' }}>
                {card.data.priority ? (
                  <span className={"chip " + (card.data.priority === 'high' ? 'pri-high' : card.data.priority === 'medium' ? 'pri-medium' : 'pri-low')}>{card.data.priority}</span>
                ) : null}
                {card.data.due ? (
                  <span className="chip">Due: {card.data.due}</span>
                ) : null}
              </div>
            </div>
          ) : (
            <>
              <label className="stack">
                <span className="muted">Title</span>
                <input className="input" value={title} onChange={e => setTitle(e.target.value)} />
              </label>
              <label className="stack">
                <span className="muted">Details</span>
                <textarea className="textarea" value={desc} onChange={e => setDesc(e.target.value)} />
              </label>
              <div className="row" style={{ gap: '.75rem' }}>
                <label className="stack" style={{ flex: 1 }}>
                  <span className="muted">Due Date</span>
                  <input className="input" type="date" value={due} onChange={e => setDue(e.target.value)} />
                </label>
                <label className="stack" style={{ width: '12rem' }}>
                  <span className="muted">Priority</span>
                  <select className="input" value={priority} onChange={e => setPriority((e.target.value as CardData['priority']) || '')}>
                    <option value="">None</option>
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                  </select>
                </label>
              </div>
            </>
          )}

          {/* Timeline (comments + activities) */}
          <div className="stack">
            <strong>Timeline</strong>
            <div className="timeline">
              {(() => {
                const items = ([...comments, ...activities] as Array<RecordItem<any>>)
                  .map((it) => {
                    const tsRaw: any = (it as any).updatedAt ?? (it as any).createdAt ?? (it as any).created_at ?? it.data?.at ?? null
                    const ts = tsRaw ? new Date(tsRaw).getTime() : Date.now()
                    return { ...it, _ts: ts, _key: (it as any).id as string }
                  })
                  // Ascending by time; tie-break by id to keep stable
                  .sort((a,b) => (a._ts === b._ts ? (a._key > b._key ? 1 : -1) : a._ts - b._ts))
                const out: JSX.Element[] = []
                let lastDate = ''
                for (const it of items) {
                  const date = new Date(it._ts).toDateString()
                  if (date !== lastDate) {
                    out.push(<div key={`d-${it._ts}`} className="tl-date">{new Date(it._ts).toLocaleDateString()}</div>)
                    lastDate = date
                  }
                  if (it.kind === 'comment') {
                    const createdAt = new Date(it._ts).toLocaleString()
                    const isEditing = editingCommentId === it.id
                    out.push(
                      <div key={it.id} className="tl-item">
                        <div className="tl-dot" />
                        <div className="tl-card card" style={{ padding: '.5rem', width: '100%' }}>
                          <div className="row" style={{ justifyContent:'space-between', alignItems:'center' }}>
                            <div className="row" style={{ gap: '.5rem', alignItems:'center' }}>
                              <div className="avatar" title={it.data.authorName}>{initial(it.data.authorName)}</div>
                              <div className="muted">{createdAt}</div>
                            </div>
                            <div className="row" style={{ gap: '.25rem' }}>
                              <IconBtn title="Edit" onClick={() => { setEditingCommentId(isEditing ? null : it.id); setCommentDraft(it.data.content || '') }} type="edit" />
                              <IconBtn title="Delete" onClick={() => onDeleteComment(it.id)} type="delete" />
                            </div>
                          </div>
                          <div style={{ marginTop: '.5rem' }}>
                            {!isEditing ? (
                              <Markdown text={it.data.content || ''} renderer={renderer} context={context} host={host} className="comment-md" />
                            ) : (
                              <div className="stack">
                                <textarea className="textarea" value={commentDraft} onChange={e => setCommentDraft(e.target.value)} />
                                <div className="row" style={{ justifyContent:'flex-end', gap: '.5rem' }}>
                                  <button className="btn" onClick={async () => { await onUpdateComment(it.id, { content: commentDraft }); setEditingCommentId(null) }}>Save</button>
                                  <button className="btn ghost" onClick={() => { setEditingCommentId(null); setCommentDraft('') }}>Cancel</button>
                                </div>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    )
                  } else {
                    const msg = it.data.type === 'created'
                      ? 'Card created'
                      : it.data.type === 'moved'
                        ? `Moved to ${it.data.to?.columnId || ''}`
                        : `Edited: ${(it.data.fields || []).join(', ')}`
                    const when = new Date(it._ts).toLocaleString()
                    out.push(
                      <div key={it.id} className="tl-item">
                        <div className="tl-dot" />
                        <div className="avatar" title={identity?.name}>{initial(identity?.name)}</div>
                        <div className="tl-card">
                          <div className="activity-text">{msg} • <span className="muted">{when}</span></div>
                        </div>
                      </div>
                    )
                  }
                }
                return out
              })()}
              {/* composer moved below the timeline line */}
            </div>
            <CommentComposer identity={identity} value={comment} onChange={setComment} onSubmit={async () => { const t = comment.trim(); if (!t) return; await onAddComment(t); setComment('') }} renderer={renderer} context={context} host={host} />
          </div>
        </div>
        <div className="sheet-footer">
          <button className="btn" onClick={() => onClose()}>Close</button>
        </div>
      </div>
    </div>
  )
}

function Markdown({ text, renderer, context, host, className }: { text: string; renderer: ReturnType<typeof createMarkdownRenderer>; context: ReturnType<typeof makeContext>; host: Host; className?: string }) {
  const ref = React.useRef<HTMLDivElement | null>(null)
  useEffect(() => {
    if (!ref.current) return
    const baseOrigin = (host as any)?.origin || (typeof window !== 'undefined' ? window.location.origin : undefined)
    renderer.render(text ?? '', ref.current, {
      flavor: 'scrap',
      features: ['gfm', 'highlight'],
      sanitize: true,
      absolute_attachments: true,
      doc_id: context.docId ?? undefined,
      token: context.token ?? undefined,
      base_origin: baseOrigin,
    })
  }, [text, renderer, context.docId, context.token])
  return <div ref={ref} data-view="content" className={`prose prose-sm prose-neutral dark:prose-invert max-w-none ${className ?? ''}`.trim()} />
}

function timeAgo(date: Date | null): string {
  if (!date) return ''
  const now = Date.now()
  const diff = Math.max(0, now - date.getTime())
  const s = Math.floor(diff / 1000)
  if (s < 60) return `${s}s ago`
  const m = Math.floor(s / 60)
  if (m < 60) return `${m}m ago`
  const h = Math.floor(m / 60)
  if (h < 24) return `${h}h ago`
  const d = Math.floor(h / 24)
  return `${d}d ago`
}

function CommentComposer({ identity, value, onChange, onSubmit, renderer, context, host }:{
  identity: { id: string; name: string } | null
  value: string
  onChange: (v: string) => void
  onSubmit: () => void | Promise<void>
  renderer: ReturnType<typeof createMarkdownRenderer>
  context: ReturnType<typeof makeContext>
  host: Host
}){
  const [tab, setTab] = useState<'write'|'preview'>('write')
  const textareaRef = React.useRef<HTMLTextAreaElement|null>(null)
  const editorRef = React.useRef<ReturnType<typeof createMarkdownEditor> | null>(null)
  useEffect(() => {
    if (textareaRef.current) editorRef.current = createMarkdownEditor(textareaRef.current)
  }, [])
  const toolbarBtn = (label: string, onClick: () => void) => (
    <button className="btn sm" onClick={onClick}>{label}</button>
  )
  const wrap = (before: string, after = '') => editorRef.current?.wrapSelection(before, after)
  const prefix = (p: string) => editorRef.current?.insertPrefix(p)
  const insertLink = () => {
    const url = prompt('Link URL') || ''
    if (!url) return
    wrap('[', `](${url})`)
  }
  return (
    <div className="card" style={{ padding: '.5rem', marginTop: '1rem' }}>
      <div className="row" style={{ justifyContent:'space-between', marginBottom: '.25rem' }}>
        <div className="row">
          <button className={`btn sm ${tab==='write'?'primary':''}`} onClick={() => setTab('write')}>Write</button>
          <button className={`btn sm ${tab==='preview'?'primary':''}`} onClick={() => setTab('preview')} disabled={!value.trim()}>Preview</button>
        </div>
        {tab==='write' ? (
          <div className="row" style={{ gap: '.25rem' }}>
            {toolbarBtn('B', () => wrap('**','**'))}
            {toolbarBtn('I', () => wrap('*','*'))}
            {toolbarBtn('H', () => prefix('# '))}
            {toolbarBtn('List', () => prefix('- '))}
            {toolbarBtn('Quote', () => prefix('> '))}
            {toolbarBtn('Code', () => wrap('`','`'))}
            {toolbarBtn('Link', insertLink)}
          </div>
        ) : <span />}
      </div>
      {tab==='write' ? (
        <div className="stack">
          <textarea ref={textareaRef} className="textarea" placeholder="Write a comment" value={value} onChange={e => onChange(e.target.value)} />
          <div className="row" style={{ justifyContent:'flex-end' }}>
            <button className="btn primary" onClick={() => onSubmit()}>Comment</button>
          </div>
        </div>
      ) : (
        <Markdown text={value} renderer={renderer} context={context} host={host} />
      )}
    </div>
  )
}

function IconBtn({ title, onClick, type }:{ title: string; onClick: () => void; type: 'edit' | 'delete' }){
  return (
    <button className={`iconbtn ${type==='delete' ? 'destructive' : ''}`} title={title} onClick={onClick} aria-label={title}>
      {type==='edit' ? (
        <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zm2.92 2.33H5v-.92l8.06-8.06.92.92L5.92 19.58zM20.71 7.04a1.003 1.003 0 0 0 0-1.42l-2.34-2.34a1.003 1.003 0 0 0-1.42 0l-1.83 1.83 3.75 3.75 1.84-1.82z"/></svg>
      ) : (
        <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6 19c0 1.1.9 2 2 2h8a2 2 0 0 0 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z"/></svg>
      )}
    </button>
  )
}

function DescriptionEditor({ value, onChange, renderer, context, host }:{
  value: string
  onChange: (v: string) => void
  renderer: ReturnType<typeof createMarkdownRenderer>
  context: ReturnType<typeof makeContext>
  host: Host
}){
  const [tab, setTab] = useState<'write'|'preview'>('write')
  const textareaRef = React.useRef<HTMLTextAreaElement|null>(null)
  const editorRef = React.useRef<ReturnType<typeof createMarkdownEditor> | null>(null)
  useEffect(() => { if (textareaRef.current) editorRef.current = createMarkdownEditor(textareaRef.current) }, [])
  const btn = (label: string, onClick: () => void) => <button className="btn sm" onClick={onClick}>{label}</button>
  const wrap = (b: string, a='') => editorRef.current?.wrapSelection(b,a)
  const prefix = (p: string) => editorRef.current?.insertPrefix(p)
  const link = () => { const url = prompt('Link URL') || ''; if (!url) return; wrap('[',`](${url})`) }
  return (
    <div className="card" style={{ padding: '.5rem' }}>
      <div className="row" style={{ justifyContent:'space-between', marginBottom: '.25rem' }}>
        <div className="row">
          <button className={`btn sm ${tab==='write'?'primary':''}`} onClick={() => setTab('write')}>Write</button>
          <button className={`btn sm ${tab==='preview'?'primary':''}`} onClick={() => setTab('preview')} disabled={!value.trim()}>Preview</button>
        </div>
        {tab==='write' ? (
          <div className="row" style={{ gap: '.25rem' }}>
            {btn('B', () => wrap('**','**'))}
            {btn('I', () => wrap('*','*'))}
            {btn('H', () => prefix('# '))}
            {btn('List', () => prefix('- '))}
            {btn('Quote', () => prefix('> '))}
            {btn('Code', () => wrap('`','`'))}
            {btn('Link', link)}
          </div>
        ) : <span />}
      </div>
      {tab==='write' ? (
        <textarea ref={textareaRef} className="textarea" placeholder="Optional details" value={value} onChange={e => onChange(e.target.value)} />
      ) : (
        <Markdown text={value} renderer={renderer} context={context} host={host} />
      )}
    </div>
  )
}
