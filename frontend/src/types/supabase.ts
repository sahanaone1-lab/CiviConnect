export type UserRole = 'citizen' | 'authority' | 'admin'

export type DbComplaintCategory =
  | 'Road pothole'
  | 'Drainage overflow'
  | 'Water leakage'
  | 'Garbage overflow'
  | 'Streetlight failure'
  | 'Road damage'
  | 'Footpath damage'
  | 'Other civic issues'

export type DbComplaintPriority = 'critical' | 'high' | 'low'

export type DbComplaintStatus =
  | 'Submitted'
  | 'Viewed'
  | 'In Progress'
  | 'Awaiting Citizen Confirmation'
  | 'Confirmed Resolved'
  | 'Reopened'

export type DepartmentRow = {
  id: string
  department_name: string
  department_code: string
  description: string
  contact_email: string | null
  contact_phone: string | null
  is_active: boolean
  created_at: string
}

export type WardRow = {
  id: string
  ward_number: string
  ward_name: string
  city: string
  district: string
  state: string
  pincode: string
  is_demo: boolean
  created_at: string
}

export type UserRow = {
  id: string
  full_name: string
  username: string
  email: string | null
  phone: string | null
  role: UserRole
  department_id: string | null
  ward_id: string | null
  profile_image: string | null
  bio: string
  locality: string
  identity_ref_hash: string | null
  is_supervisor: boolean
  is_active: boolean
  is_demo: boolean
  deleted_at: string | null
  created_at: string
  updated_at: string
}

export type PublicProfileRow = {
  id: string
  full_name: string
  username: string
  role: UserRole
  department_id: string | null
  ward_id: string | null
  profile_image: string | null
  bio: string
  locality: string
  is_demo: boolean
  created_at: string
}

export type ComplaintRow = {
  id: string
  complaint_number: string
  user_id: string
  department_id: string | null
  ward_id: string | null
  assigned_officer_id: string | null
  title: string
  description: string
  category: DbComplaintCategory
  image_url: string | null
  latitude: number | null
  longitude: number | null
  priority: DbComplaintPriority
  status: DbComplaintStatus
  affected_count: number
  ai_classification: string | null
  ai_confidence: number | null
  locality_text: string
  resolution_notes: string | null
  resolution_image_url: string | null
  share_count: number
  is_public: boolean
  is_demo: boolean
  deleted_at: string | null
  submitted_at: string
  updated_at: string
}

export type ComplaintImageRow = {
  id: string
  complaint_id: string
  storage_path: string
  alt_text: string
  image_kind: 'evidence' | 'resolution'
  uploaded_by: string
  created_at: string
}

export type ComplaintUpdateRow = {
  id: string
  complaint_id: string
  actor_id: string
  event_type: string
  detail: string
  image_path: string | null
  created_at: string
}

export type ComplaintCommentRow = {
  id: string
  complaint_id: string
  user_id: string
  body: string
  deleted_at: string | null
  created_at: string
}

export type ComplaintReactionRow = {
  user_id: string
  complaint_id: string
  kind: 'affected' | 'bookmark' | 'follow'
  created_at: string
}

export type NotificationRow = {
  id: string
  user_id: string
  complaint_id: string | null
  event_id: string | null
  type: 'affected' | 'comment' | 'status' | 'announcement'
  title: string
  description: string
  is_read: boolean
  created_at: string
}

export type Database = {
  public: {
    Tables: {
      departments: {
        Row: DepartmentRow
        Insert: Partial<DepartmentRow> &
          Pick<DepartmentRow, 'department_name' | 'department_code'>
        Update: Partial<DepartmentRow>
        Relationships: []
      }
      wards: {
        Row: WardRow
        Insert: Partial<WardRow> &
          Pick<
            WardRow,
            'ward_number' | 'ward_name' | 'city' | 'district' | 'state' | 'pincode'
          >
        Update: Partial<WardRow>
        Relationships: []
      }
      users: {
        Row: UserRow
        Insert: Partial<UserRow> & Pick<UserRow, 'id' | 'full_name' | 'username'>
        Update: Partial<UserRow>
        Relationships: []
      }
      complaints: {
        Row: ComplaintRow
        Insert: Partial<ComplaintRow> &
          Pick<ComplaintRow, 'user_id' | 'title' | 'description' | 'category'>
        Update: Partial<ComplaintRow>
        Relationships: []
      }
      complaint_images: {
        Row: ComplaintImageRow
        Insert: Partial<ComplaintImageRow> &
          Pick<ComplaintImageRow, 'complaint_id' | 'storage_path' | 'uploaded_by'>
        Update: Partial<ComplaintImageRow>
        Relationships: []
      }
      complaint_updates: {
        Row: ComplaintUpdateRow
        Insert: Partial<ComplaintUpdateRow> &
          Pick<ComplaintUpdateRow, 'complaint_id' | 'actor_id' | 'event_type'>
        Update: Partial<ComplaintUpdateRow>
        Relationships: []
      }
      complaint_comments: {
        Row: ComplaintCommentRow
        Insert: Partial<ComplaintCommentRow> &
          Pick<ComplaintCommentRow, 'complaint_id' | 'user_id' | 'body'>
        Update: Partial<ComplaintCommentRow>
        Relationships: []
      }
      complaint_reactions: {
        Row: ComplaintReactionRow
        Insert: Partial<ComplaintReactionRow> &
          Pick<ComplaintReactionRow, 'user_id' | 'complaint_id' | 'kind'>
        Update: Partial<ComplaintReactionRow>
        Relationships: []
      }
      notifications: {
        Row: NotificationRow
        Insert: Partial<NotificationRow> &
          Pick<NotificationRow, 'user_id' | 'type' | 'title' | 'description'>
        Update: Partial<NotificationRow>
        Relationships: []
      }
    }
    Views: {
      public_profiles: {
        Row: PublicProfileRow
        Relationships: []
      }
    }
    Functions: Record<string, never>
    Enums: Record<string, never>
    CompositeTypes: Record<string, never>
  }
}
