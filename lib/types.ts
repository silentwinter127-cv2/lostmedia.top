export type User = {
  id: number;
  username: string;
  display_name: string;
  role: string;
  created_at: string;
  banned_until?: string;
  banned_reason?: string;
  email?: string;
  email_verified?: number;
};

export type MediaCase = {
  id: number;
  title: string;
  original_title: string;
  media_type: string;
  release_info: string;
  origin_region: string;
  description: string;
  loss_status: string;
  existence_status: string;
  investigation_status: string;
  owner_id: number;
  owner_name: string;
  created_at: string;
  updated_at: string;
  branch_count: number;
  report_count: number;
  evidence_count: number;
};

export type Branch = {
  id: number;
  case_id: number;
  name: string;
  goal: string;
  scope: string;
  method: string;
  expected_result: string;
  lead_id: number;
  lead_name: string;
  status: string;
  merged_into?: number | null;
  created_at: string;
  updated_at: string;
};

export type Report = {
  id: number;
  case_id: number;
  branch_id: number | null;
  branch_name: string | null;
  author_id: number;
  author_name: string;
  title: string;
  body: string;
  conclusion: string;
  status: string;
  version_no: number;
  created_at: string;
  updated_at: string;
  evidence_count: number;
  evidence_names: string;
};

export type Evidence = {
  id: number;
  case_id: number;
  branch_id: number | null;
  branch_name: string | null;
  uploader_id: number;
  uploader_name: string;
  name: string;
  evidence_type: string;
  source_url: string;
  archive_url: string;
  attachment_url: string;
  captured_at: string;
  description: string;
  evidence_status: string;
  visibility: string;
  created_at: string;
};

export type TimelineEvent = {
  id: number;
  case_id: number | null;
  branch_id: number | null;
  branch_name: string | null;
  actor_id: number | null;
  actor_name: string | null;
  action: string;
  summary: string;
  target_type: string;
  target_id: number | null;
  created_at: string;
};

export type Resolution = {
  id: number;
  case_id: number;
  found_at: string;
  finder: string;
  channel: string;
  completeness: string;
  format_info: string;
  versions_note: string;
  digitized: number;
  public_access: string;
  notes: string;
  created_at: string;
};

export type CaseRelation = {
  id: number;
  from_case_id: number;
  to_case_id: number;
  relation_type: string;
  note: string;
  created_at: string;
  from_title?: string;
  to_title?: string;
};

export type RecentReport = Report & { case_title: string };

export type ActivityItem = TimelineEvent & { case_title: string | null };

export type SimilarCase = {
  item: MediaCase;
  score: number;
  reason: string;
};

export type ReportRevision = {
  id: number;
  report_id: number;
  version_no: number;
  title: string;
  body: string;
  conclusion: string;
  editor_id: number | null;
  editor_name: string | null;
  created_at: string;
  reason: string;
};

export type NotificationItem = {
  id: number;
  user_id: number;
  type: string;
  payload: string;
  read_at: string | null;
  created_at: string;
};

export type AdminReportRow = {
  id: number;
  case_id: number;
  case_title: string;
  title: string;
  status: string;
  conclusion: string;
  author_id: number;
  author_name: string;
  created_at: string;
};

export type AdminUserRow = {
  id: number;
  username: string;
  display_name: string;
  role: string;
  created_at: string;
  case_count: number;
  banned_until: string;
  banned_reason: string;
};

export type AppealItem = {
  id: number;
  user_id: number;
  username: string;
  display_name: string;
  content: string;
  status: string;
  resolution_note: string;
  created_at: string;
  resolved_at: string;
};

export type Paged<T> = {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
};

export type FileRecord = {
  id: number;
  owner_id: number;
  original_name: string;
  stored_name: string;
  mime: string;
  size: number;
  created_at: string;
};

export type ModerationItem = {
  id: number;
  target_type: string;
  target_id: number;
  reporter_id: number;
  reporter_name: string;
  reason: string;
  detail: string;
  status: string;
  resolution_note: string;
  created_at: string;
  resolved_at: string;
  target_title: string | null;
};

export type CaseGroup = {
  id: number;
  case_id: number;
  platform: string;
  name: string;
  identifier: string;
  link: string;
  description: string;
  creator_id: number;
  creator_name: string;
  created_at: string;
};

export type OnlineMember = {
  user_id: number;
  display_name: string;
  role: string;
};

export type OnlineSummary = {
  total: number;
  members: OnlineMember[];
  guests: number;
  updated_at: string;
};
