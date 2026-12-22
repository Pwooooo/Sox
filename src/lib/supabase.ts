import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const supabaseUrl =
  (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() ||
  'https://kdutmoquoqiaquywgxrt.supabase.co'
const supabaseAnonKey =
  (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() ||
  'sb_publishable_ydJl4jfoNonD3geQgXISLg_GokL7V84'

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey)

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null

export interface UserProfile {
  id: number
  auth_uid: string
  username: string
  display_name: string | null
  created_at: string
}

export interface RemoteExperience {
  id: string
  owner_id: number | null
  owner_uid: string
  owner_username: string
  name: string
  promo: string
  description: string
  genre: string
  subgenre: string
  privacy: 'Public' | 'Private' | 'Playtesters'
  thumbnail: string
  icon?: string
  doc: unknown
  archived: boolean
  updated_at: number
}

export async function fetchProfileByAuthUid(authUid: string): Promise<UserProfile | null> {
  if (!supabase) return null
  const { data, error } = await supabase
    .from('profiles')
    .select('id, auth_uid, username, display_name, created_at')
    .eq('auth_uid', authUid)
    .maybeSingle()
  if (error || !data) return null
  return data as UserProfile
}

export async function fetchProfileById(id: number): Promise<UserProfile | null> {
  if (!supabase) return null
  const { data, error } = await supabase
    .from('profiles')
    .select('id, auth_uid, username, display_name, created_at')
    .eq('id', id)
    .maybeSingle()
  if (error || !data) return null
  return data as UserProfile
}

export async function searchProfilesByUsername(query: string): Promise<UserProfile[]> {
  const clean = query.trim().replace(/^@/, '').replace(/[,%()]/g, '')
  if (!supabase || !clean) return []
  const { data, error } = await supabase
    .from('profiles')
    .select('id, auth_uid, username, display_name, created_at')
    .ilike('username', `%${clean}%`)
    .order('username', { ascending: true })
    .limit(6)
  if (error || !data) return []
  return data as UserProfile[]
}

function hydrateRemoteExperience(row: any): RemoteExperience {
  const docObj = row?.doc && typeof row.doc === 'object' ? row.doc : null
  const iconFromDoc = typeof docObj?.__icon === 'string' ? docObj.__icon : ''
  return {
    ...(row as RemoteExperience),
    icon: row?.icon || iconFromDoc || '',
  }
}

export async function fetchPublicExperiences(): Promise<RemoteExperience[]> {
  if (!supabase) return []
  const { data, error } = await supabase
    .from('experiences')
    .select('*')
    .eq('privacy', 'Public')
    .eq('archived', false)
    .order('updated_at', { ascending: false })
  if (!error && data) return data.map(hydrateRemoteExperience)

  // Fallback to anonymous REST fetch in case the user session token is invalid/oversized
  try {
    const res = await fetch(
      `${supabaseUrl}/rest/v1/experiences?select=*&privacy=eq.Public&archived=eq.false&order=updated_at.desc`,
      {
        headers: {
          apikey: supabaseAnonKey,
          Authorization: `Bearer ${supabaseAnonKey}`,
        },
      }
    )
    if (res.ok) {
      const rows = await res.json()
      return Array.isArray(rows) ? rows.map(hydrateRemoteExperience) : []
    }
  } catch {
    // ignore fallback error
  }
  return []
}

export async function fetchExperienceById(id: string): Promise<RemoteExperience | null> {
  if (!supabase || !id) return null
  const { data, error } = await supabase
    .from('experiences')
    .select('*')
    .eq('id', id)
    .maybeSingle()
  if (error || !data) return null
  return data as RemoteExperience
}

export async function fetchExperiencesByOwnerId(ownerId: number): Promise<RemoteExperience[]> {
  if (!supabase) return []
  const { data, error } = await supabase
    .from('experiences')
    .select('*')
    .eq('owner_id', ownerId)
    .eq('archived', false)
    .order('updated_at', { ascending: false })
  if (error || !data) return []
  return data as RemoteExperience[]
}

export async function fetchMyExperiences(ownerUid: string): Promise<RemoteExperience[]> {
  if (!supabase) return []
  const { data, error } = await supabase
    .from('experiences')
    .select('*')
    .eq('owner_uid', ownerUid)
    .order('updated_at', { ascending: false })
  if (error || !data) return []
  return data.map(hydrateRemoteExperience)
}

export async function upsertRemoteExperience(
  exp: {
    id: string
    name: string
    promo?: string
    description?: string
    genre?: string
    subgenre?: string
    privacy?: 'Public' | 'Private' | 'Playtesters'
    thumbnail?: string
    icon?: string
    doc?: unknown
    archived?: boolean
    updatedAt?: number
  },
  profile: UserProfile,
): Promise<boolean> {
  if (!supabase) return false
  let existing: Partial<RemoteExperience> | null = null
  if (
    exp.privacy === undefined ||
    exp.doc === undefined ||
    exp.icon !== undefined ||
    exp.promo === undefined ||
    exp.description === undefined ||
    exp.genre === undefined ||
    exp.subgenre === undefined ||
    exp.archived === undefined
  ) {
    const { data } = await supabase
      .from('experiences')
      .select('promo, description, genre, subgenre, privacy, thumbnail, doc, archived')
      .eq('id', exp.id)
      .maybeSingle()
    if (data) existing = data as Partial<RemoteExperience>
  }

  // Persist custom icon inside doc.__icon so it syncs across devices without requiring a schema migration
  const baseDoc = exp.doc !== undefined ? exp.doc : (existing?.doc ?? null)
  const mergedDoc =
    exp.icon !== undefined
      ? {
          ...(baseDoc && typeof baseDoc === 'object' ? (baseDoc as Record<string, unknown>) : {}),
          __icon: exp.icon,
        }
      : baseDoc

  const { error } = await supabase.from('experiences').upsert(
    {
      id: exp.id,
      owner_id: profile.id > 0 ? profile.id : null,
      owner_uid: profile.auth_uid,
      owner_username: profile.username,
      name: exp.name || 'Untitled Experience',
      promo: exp.promo !== undefined ? exp.promo : (existing?.promo ?? ''),
      description: exp.description !== undefined ? exp.description : (existing?.description ?? ''),
      genre: exp.genre !== undefined ? exp.genre : (existing?.genre ?? 'Genre'),
      subgenre: exp.subgenre !== undefined ? exp.subgenre : (existing?.subgenre ?? 'None'),
      privacy: exp.privacy !== undefined ? exp.privacy : (existing?.privacy ?? 'Playtesters'),
      thumbnail: exp.thumbnail !== undefined ? exp.thumbnail : (existing?.thumbnail ?? ''),
      doc: mergedDoc,
      archived: exp.archived !== undefined ? Boolean(exp.archived) : Boolean(existing?.archived),
      updated_at: exp.updatedAt || Date.now(),
    },
    { onConflict: 'id' },
  )
  if (error) {
    console.error('[Novelo] upsertRemoteExperience failed:', error.message)
  }
  return !error
}
