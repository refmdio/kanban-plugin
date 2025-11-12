import type { Host } from '@refmdio/plugin-sdk'

export type Identity = { id: string; name: string }

const STORAGE_KEY = 'refmd_anon_identity'

export async function resolveIdentity(host: Host): Promise<Identity> {
  try {
    const me: any = await (host as any)?.api?.me?.()
    if (me) {
      return {
        id: me.id ?? me.data?.id ?? 'user',
        name: me.name ?? me.data?.name ?? 'User',
      }
    }
  } catch (err) {
    console.warn('[kanban] failed to fetch identity', err)
  }

  if (typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
    try {
      const saved = localStorage.getItem(STORAGE_KEY)
      if (saved) return JSON.parse(saved)
    } catch {}
  }

  const rnd = Math.random().toString(36).slice(-4)
  const identity: Identity = { id: `guest:${rnd}`, name: `Guest-${rnd}` }
  if (typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(identity)) } catch {}
  }
  return identity
}

export function initial(name?: string): string {
  if (!name) return 'U'
  const parts = String(name).trim().split(/\s+/)
  if (parts.length === 1) return parts[0].slice(0,1).toUpperCase()
  return (parts[0].slice(0,1) + parts[1].slice(0,1)).toUpperCase()
}

