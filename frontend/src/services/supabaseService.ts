import {
  COMPLAINT_IMAGES_BUCKET,
  RESOLUTION_IMAGES_BUCKET,
  isSupabaseConfigured,
  requireSupabase,
} from '@/lib/supabase'
import type {
  CivicIssue,
  IssueCategory,
  IssuePriority,
  IssueStatus,
  NewIssueDraft,
} from '@/types/issue'
import type {
  ComplaintRow,
  DbComplaintCategory,
  DbComplaintPriority,
  DbComplaintStatus,
  DepartmentRow,
  PublicProfileRow,
  UserRow,
  WardRow,
} from '@/types/supabase'

const ALLOWED_IMAGE_TYPES: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
}
const MAX_IMAGE_BYTES = 5 * 1024 * 1024 // 5 MB

export const UI_TO_DB_CATEGORY: Record<IssueCategory, DbComplaintCategory> = {
  'Roads & Potholes': 'Road pothole',
  'Drainage & Waterlogging': 'Drainage overflow',
  'Water Leakage': 'Water leakage',
  'Garbage & Sanitation': 'Garbage overflow',
  Streetlights: 'Streetlight failure',
  'Footpaths & Parks': 'Footpath damage',
  Other: 'Other civic issues',
}

export const DB_TO_UI_CATEGORY: Record<DbComplaintCategory, IssueCategory> = {
  'Road pothole': 'Roads & Potholes',
  'Road damage': 'Roads & Potholes',
  'Drainage overflow': 'Drainage & Waterlogging',
  'Water leakage': 'Water Leakage',
  'Garbage overflow': 'Garbage & Sanitation',
  'Streetlight failure': 'Streetlights',
  'Footpath damage': 'Footpaths & Parks',
  'Other civic issues': 'Other',
}

export const UI_TO_DB_STATUS: Partial<Record<IssueStatus, DbComplaintStatus>> = {
  reported: 'Submitted',
  classified: 'Submitted',
  forwarded: 'Submitted',
  verified: 'Viewed',
  in_progress: 'In Progress',
  awaiting: 'Awaiting Citizen Confirmation',
  resolved: 'Confirmed Resolved',
  reopened: 'Reopened',
}

export const DB_TO_UI_STATUS: Record<DbComplaintStatus, IssueStatus> = {
  Submitted: 'reported',
  Viewed: 'verified',
  'In Progress': 'in_progress',
  'Awaiting Citizen Confirmation': 'awaiting',
  'Confirmed Resolved': 'resolved',
  Reopened: 'reopened',
}

export function normalizePriority(priority: IssuePriority): DbComplaintPriority {
  if (priority === 'critical' || priority === 'low') return priority
  return 'high'
}

export interface SupabaseComplaintInsertInput {
  draft: NewIssueDraft
  wardId?: string | null
  latitude?: number | null
  longitude?: number | null
  files?: Blob[]
}

export async function getDepartments(): Promise<DepartmentRow[]> {
  const client = requireSupabase()
  const { data, error } = await client
    .from('departments')
    .select('*')
    .eq('is_active', true)
    .order('department_name', { ascending: true })
  if (error) throw new Error(`Failed to load departments: ${error.message}`)
  return data ?? []
}

export async function getWards(city?: string): Promise<WardRow[]> {
  const client = requireSupabase()
  let query = client.from('wards').select('*')
  if (city?.trim()) {
    query = query.ilike('city', city.trim())
  }
  const { data, error } = await query
    .order('city', { ascending: true })
    .order('ward_number', { ascending: true })
  if (error) throw new Error(`Failed to load wards: ${error.message}`)
  return data ?? []
}

export async function signUpCitizen(params: {
  fullName: string
  username: string
  email: string
  password: string
  phone?: string
  wardId?: string | null
  locality?: string
}): Promise<{ userId: string }> {
  const client = requireSupabase()
  const cleanUsername = params.username.trim().toLowerCase()
  if (!/^[a-z][a-z0-9_]{2,23}$/.test(cleanUsername)) {
    throw new Error(
      'Username must be 3–24 lowercase letters, digits, or underscores, starting with a letter.',
    )
  }
  const { data, error } = await client.auth.signUp({
    email: params.email.trim().toLowerCase(),
    password: params.password,
    options: {
      data: {
        full_name: params.fullName.trim(),
        username: cleanUsername,
      },
    },
  })
  if (error || !data.user) {
    throw new Error(error?.message || 'Citizen registration failed.')
  }
  // Upsert optional non-privileged citizen details (role enforced as 'citizen' by RLS/trigger)
  if (params.phone || params.wardId || params.locality) {
    const { error: profileError } = await client
      .from('users')
      .update({
        phone: params.phone?.trim() || null,
        ward_id: params.wardId ?? null,
        locality: params.locality?.trim() ?? '',
      })
      .eq('id', data.user.id)
    if (profileError) {
      throw new Error(`Account created, but profile update failed: ${profileError.message}`)
    }
  }
  return { userId: data.user.id }
}

export async function signInWithSupabase(email: string, password: string) {
  const client = requireSupabase()
  const { data, error } = await client.auth.signInWithPassword({
    email: email.trim().toLowerCase(),
    password,
  })
  if (error || !data.user) {
    throw new Error(error?.message || 'Invalid email or password.')
  }
  return data
}

export async function signOutSupabase(): Promise<void> {
  if (!isSupabaseConfigured) return
  const client = requireSupabase()
  const { error } = await client.auth.signOut()
  if (error) throw new Error(`Sign out failed: ${error.message}`)
}

export async function getMyProfile(): Promise<UserRow | null> {
  const client = requireSupabase()
  const { data: authData, error: authError } = await client.auth.getUser()
  if (authError || !authData.user) return null
  const { data, error } = await client
    .from('users')
    .select('*')
    .eq('id', authData.user.id)
    .maybeSingle()
  if (error) throw new Error(`Failed to load user profile: ${error.message}`)
  return data
}

export async function updateMyProfile(updates: {
  full_name?: string
  phone?: string | null
  ward_id?: string | null
  bio?: string
  locality?: string
  profile_image?: string | null
}): Promise<UserRow> {
  const client = requireSupabase()
  const { data: authData, error: authError } = await client.auth.getUser()
  if (authError || !authData.user) {
    throw new Error('Please sign in to update your profile.')
  }
  const { data, error } = await client
    .from('users')
    .update(updates)
    .eq('id', authData.user.id)
    .select('*')
    .single()
  if (error || !data) {
    throw new Error(error?.message || 'Could not update profile.')
  }
  return data
}

function validateImageFile(file: Blob): string {
  const ext = ALLOWED_IMAGE_TYPES[file.type]
  if (!ext) {
    throw new Error('Only JPEG, PNG, and WebP images are supported.')
  }
  if (file.size === 0 || file.size > MAX_IMAGE_BYTES) {
    throw new Error('Each photograph must be non-empty and at most 5 MB.')
  }
  return ext
}

function generateObjectUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`
}

/**
 * Upload a citizen complaint photograph to the private `complaint-images` bucket
 * using a non-PII random UUID path (complaints/<uuid>.<ext>).
 */
export async function uploadComplaintImage(file: Blob): Promise<string> {
  const client = requireSupabase()
  const ext = validateImageFile(file)
  const storagePath = `complaints/${generateObjectUuid()}.${ext}`
  const { error } = await client.storage
    .from(COMPLAINT_IMAGES_BUCKET)
    .upload(storagePath, file, {
      contentType: file.type,
      upsert: false,
    })
  if (error) {
    throw new Error(`Complaint photo upload failed: ${error.message}`)
  }
  return storagePath
}

/**
 * Upload an authority resolution photograph to the private `resolution-images` bucket
 * under a non-PII path (resolutions/<complaintId>/<uuid>.<ext>).
 */
export async function uploadResolutionImage(
  complaintId: string,
  file: Blob,
): Promise<string> {
  const client = requireSupabase()
  const ext = validateImageFile(file)
  const storagePath = `resolutions/${complaintId}/${generateObjectUuid()}.${ext}`
  const { error } = await client.storage
    .from(RESOLUTION_IMAGES_BUCKET)
    .upload(storagePath, file, {
      contentType: file.type,
      upsert: false,
    })
  if (error) {
    throw new Error(`Resolution photo upload failed: ${error.message}`)
  }
  return storagePath
}

export async function getSignedImageUrl(
  bucket: string,
  storagePath: string,
  expiresInSeconds = 3600,
): Promise<string | null> {
  if (!storagePath) return null
  if (/^https?:\/\//i.test(storagePath)) {
    // Refresh legacy Supabase links from the object key, ignoring their old token.
    try {
      const url = new URL(storagePath)
      const prefix = '/storage/v1/object/sign/' + bucket + '/'
      if (!url.pathname.startsWith(prefix) || url.origin !== new URL(import.meta.env.VITE_SUPABASE_URL ?? '').origin)
        return storagePath
      storagePath = decodeURIComponent(url.pathname.slice(prefix.length))
    } catch {
      return null
    }
  }
  const client = requireSupabase()
  const { data, error } = await client.storage
    .from(bucket)
    .createSignedUrl(storagePath, expiresInSeconds)
  if (error) return null
  return data?.signedUrl ?? null
}

export async function submitComplaint(
  input: SupabaseComplaintInsertInput,
): Promise<ComplaintRow> {
  const client = requireSupabase()
  const { data: authData, error: authError } = await client.auth.getUser()
  if (authError || !authData.user) {
    throw new Error('Please sign in before submitting a complaint.')
  }

  const uploadedPaths: string[] = []
  if (input.files?.length) {
    if (input.files.length > 4) {
      throw new Error('Upload between 1 and 4 photographs per complaint.')
    }
    for (const file of input.files) {
      uploadedPaths.push(await uploadComplaintImage(file))
    }
  }

  const category = UI_TO_DB_CATEGORY[input.draft.category] ?? 'Other civic issues'
  const { data: complaint, error } = await client
    .from('complaints')
    .insert({
      user_id: authData.user.id,
      ward_id: input.wardId ?? null,
      title: input.draft.title.trim(),
      description: input.draft.description.trim(),
      category,
      image_url: uploadedPaths[0] ?? null,
      latitude: input.latitude ?? null,
      longitude: input.longitude ?? null,
      locality_text: input.draft.locality.trim(),
      // priority='low' & status='Submitted' are strictly enforced by PostgreSQL RLS/trigger
      priority: 'low',
      status: 'Submitted',
    })
    .select('*')
    .single()

  if (error || !complaint) {
    throw new Error(`Complaint submission failed: ${error?.message || 'Unknown error'}`)
  }

  if (uploadedPaths.length > 0) {
    await client.from('complaint_images').insert(
      uploadedPaths.map((path, index) => ({
        complaint_id: complaint.id,
        storage_path: path,
        alt_text: input.draft.images?.[index]?.alt || complaint.title,
        image_kind: 'evidence' as const,
        uploaded_by: authData.user.id,
      })),
    )
  }

  await client.from('complaint_updates').insert({
    complaint_id: complaint.id,
    actor_id: authData.user.id,
    event_type: 'submitted',
    detail: complaint.title,
  })

  return complaint
}

export async function listComplaints(filters?: {
  departmentId?: string
  wardId?: string
  status?: DbComplaintStatus
  priority?: DbComplaintPriority
}): Promise<ComplaintRow[]> {
  const client = requireSupabase()
  let query = client.from('complaints').select('*').is('deleted_at', null)
  if (filters?.departmentId) query = query.eq('department_id', filters.departmentId)
  if (filters?.wardId) query = query.eq('ward_id', filters.wardId)
  if (filters?.status) query = query.eq('status', filters.status)
  if (filters?.priority) query = query.eq('priority', filters.priority)

  const { data, error } = await query.order('submitted_at', { ascending: false })
  if (error) throw new Error(`Failed to fetch complaints: ${error.message}`)
  return data ?? []
}

export const listComplaintsByDepartment = (departmentId: string) =>
  listComplaints({ departmentId })

export const listComplaintsByWard = (wardId: string) =>
  listComplaints({ wardId })

/**
 * Authority status transition (enforced by PostgreSQL RLS & column guard trigger).
 */
export async function updateComplaintStatus(params: {
  complaintId: string
  status: Exclude<DbComplaintStatus, 'Submitted' | 'Confirmed Resolved' | 'Reopened'>
  resolutionNotes?: string
  resolutionImagePath?: string
}): Promise<ComplaintRow> {
  const client = requireSupabase()
  const { data: authData } = await client.auth.getUser()
  if (!authData.user) throw new Error('Authentication required.')

  const patch: Partial<ComplaintRow> = { status: params.status }
  if (params.resolutionNotes !== undefined) {
    patch.resolution_notes = params.resolutionNotes.trim()
  }
  if (params.resolutionImagePath) {
    patch.resolution_image_url = params.resolutionImagePath
  }

  const { data, error } = await client
    .from('complaints')
    .update(patch)
    .eq('id', params.complaintId)
    .select('*')
    .single()

  if (error || !data) {
    throw new Error(`Status update denied or failed: ${error?.message || 'Unknown error'}`)
  }

  const eventMap: Record<typeof params.status, string> = {
    Viewed: 'viewed',
    'In Progress': 'in_progress',
    'Awaiting Citizen Confirmation': 'awaiting',
  }
  await client.from('complaint_updates').insert({
    complaint_id: params.complaintId,
    actor_id: authData.user.id,
    event_type: eventMap[params.status],
    detail: params.resolutionNotes?.trim() || `Status updated to ${params.status}`,
    image_path: params.resolutionImagePath ?? null,
  })
  return data
}

/**
 * Citizen confirmation or reopen action (enforced by PostgreSQL RLS & column guard trigger).
 */
export async function respondToComplaint(params: {
  complaintId: string
  action: 'confirm' | 'reopen'
  feedback?: string
}): Promise<ComplaintRow> {
  const client = requireSupabase()
  const { data: authData } = await client.auth.getUser()
  if (!authData.user) throw new Error('Authentication required.')

  const nextStatus: DbComplaintStatus =
    params.action === 'confirm' ? 'Confirmed Resolved' : 'Reopened'
  const { data, error } = await client
    .from('complaints')
    .update({ status: nextStatus })
    .eq('id', params.complaintId)
    .select('*')
    .single()

  if (error || !data) {
    throw new Error(`Action denied or failed: ${error?.message || 'Unknown error'}`)
  }
  await client.from('complaint_updates').insert({
    complaint_id: params.complaintId,
    actor_id: authData.user.id,
    event_type: params.action === 'confirm' ? 'resolved' : 'reopened',
    detail:
      params.feedback?.trim() ||
      (params.action === 'confirm'
        ? 'Citizen confirmed resolution.'
        : 'Citizen reopened complaint.'),
  })
  return data
}

export async function toggleComplaintReaction(
  complaintId: string,
  kind: 'affected' | 'bookmark' | 'follow',
): Promise<boolean> {
  const client = requireSupabase()
  const { data: authData } = await client.auth.getUser()
  if (!authData.user) throw new Error('Authentication required.')

  const { data: existing } = await client
    .from('complaint_reactions')
    .select('complaint_id')
    .eq('user_id', authData.user.id)
    .eq('complaint_id', complaintId)
    .eq('kind', kind)
    .maybeSingle()

  if (existing) {
    const { error } = await client
      .from('complaint_reactions')
      .delete()
      .eq('user_id', authData.user.id)
      .eq('complaint_id', complaintId)
      .eq('kind', kind)
    if (error) throw new Error(`Could not remove reaction: ${error.message}`)
    return false
  }

  const { error } = await client.from('complaint_reactions').insert({
    user_id: authData.user.id,
    complaint_id: complaintId,
    kind,
  })
  if (error) throw new Error(`Could not add reaction: ${error.message}`)
  return true
}

export async function addComplaintComment(complaintId: string, body: string) {
  const client = requireSupabase()
  const { data: authData } = await client.auth.getUser()
  if (!authData.user) throw new Error('Authentication required.')
  const trimmed = body.trim()
  if (!trimmed) throw new Error('Write a comment first.')
  const { data, error } = await client
    .from('complaint_comments')
    .insert({ complaint_id: complaintId, user_id: authData.user.id, body: trimmed })
    .select('*')
    .single()
  if (error) throw new Error(`Could not post comment: ${error.message}`)
  return data
}

function relativeTime(isoDate: string): string {
  const seconds = Math.max(0, Math.floor((Date.now() - Date.parse(isoDate)) / 1000))
  for (const [unit, label] of [
    [86400, 'd'],
    [3600, 'h'],
    [60, 'm'],
  ] as const) {
    if (seconds >= unit) return `${Math.floor(seconds / unit)}${label} ago`
  }
  return 'Just now'
}

/**
 * Maps a Supabase complaint row into the existing CivicIssue UI contract so
 * Citizen Dashboard and Authority Dashboard continue rendering identically.
 */
export function mapComplaintToIssue(params: {
  row: ComplaintRow
  currentUserId: string
  profile?: PublicProfileRow
  department?: DepartmentRow
  ward?: WardRow
  signedImageUrl?: string | null
  isAffectedByMe?: boolean
  isBookmarked?: boolean
  isFollowing?: boolean
}): CivicIssue {
  const { row, currentUserId, profile, department, ward, signedImageUrl } = params
  const createdMs = Date.parse(row.submitted_at)
  const localityParts = [
    row.locality_text,
    ward ? `${ward.ward_number} · ${ward.ward_name}` : '',
  ].filter(Boolean)

  return {
    id: row.id,
    ticketCode: row.complaint_number,
    authorName: profile?.full_name || 'CivicConnect Resident',
    authorHandle: profile?.username || 'resident',
    avatar: profile?.profile_image
      ? /^https?:\/\//i.test(profile.profile_image) && !profile.profile_image.includes('/object/sign/')
        ? profile.profile_image
        : '/api/image/avatar/' + row.user_id + '?width=128'
      : undefined,
    ward: ward ? `${ward.ward_number} · ${ward.ward_name}` : '',
    locality: localityParts.join(', ') || ward?.city || 'Demo City',
    timeAgo: relativeTime(row.submitted_at),
    createdAtMs: createdMs,
    category: DB_TO_UI_CATEGORY[row.category] ?? 'Other',
    priority: row.priority,
    status: DB_TO_UI_STATUS[row.status] ?? 'reported',
    department: department?.department_name || 'Public Infrastructure Department',
    title: row.title,
    description: row.description,
    imageUrl: signedImageUrl || undefined,
    imageAlt: row.title,
    images: signedImageUrl ? [{ url: signedImageUrl, alt: row.title }] : [],
    affectedCount: row.affected_count,
    isAffectedByMe: Boolean(params.isAffectedByMe),
    isBookmarked: Boolean(params.isBookmarked),
    isFollowing: Boolean(params.isFollowing),
    isMine: row.user_id === currentUserId,
    shareCount: row.share_count,
    feedBucket: 'for_you',
    distanceKm: 0,
    comments: [],
    updates: [
      {
        id: 'start',
        actor: profile?.full_name || 'Resident',
        actorId: row.user_id,
        at: createdMs,
        label: row.status,
        detail: row.resolution_notes || row.title,
        department: department?.department_name || 'Pending assignment',
        status: DB_TO_UI_STATUS[row.status] ?? 'reported',
        timestamp: new Date(createdMs).toLocaleString('en-IN', {
          timeZone: 'Asia/Kolkata',
        }),
      },
    ],
  }
}
