export type Option = { value: string; label: string; description?: string };

export const MEDIA_TYPES: Option[] = [
  { value: "film", label: "Film", description: "电影、短片" },
  { value: "television", label: "Television", description: "电视节目、剧集、广告" },
  { value: "animation", label: "Animation", description: "动画" },
  { value: "music", label: "Music", description: "音乐、歌曲、录音" },
  { value: "video", label: "Video", description: "网络视频、个人影像" },
  { value: "game", label: "Game", description: "电子游戏、网络游戏" },
  { value: "software", label: "Software", description: "软件、应用程序" },
  { value: "website", label: "Website", description: "网站、网页" },
  { value: "literature", label: "Literature", description: "书籍、杂志、文章" },
  { value: "other", label: "Other", description: "其他媒体" },
];

export const LOSS_STATUSES: Option[] = [
  { value: "lost", label: "Lost", description: "已确认存在，但内容尚未寻回" },
  { value: "partially_lost", label: "Partially Lost", description: "只有部分内容失落" },
  { value: "partially_found", label: "Partially Found", description: "已找回部分内容" },
  { value: "found", label: "Found", description: "已经寻回" },
  { value: "existence_unconfirmed", label: "Existence Unconfirmed", description: "存在性尚未证实" },
  { value: "nonexistent", label: "Nonexistent", description: "已有充分证据证明其不存在" },
];

export const INVESTIGATION_STATUSES: Option[] = [
  { value: "investigating", label: "调查中" },
  { value: "paused", label: "暂停" },
  { value: "recovered", label: "已寻回" },
];

export const EXISTENCE_STATUSES: Option[] = [
  { value: "confirmed", label: "已证实" },
  { value: "unconfirmed", label: "未证实" },
];

export const BRANCH_STATUSES: Option[] = [
  { value: "planned", label: "待开始" },
  { value: "active", label: "进行中" },
  { value: "awaiting", label: "等待验证" },
  { value: "paused", label: "暂停" },
  { value: "done", label: "已完成" },
  { value: "merged", label: "已合并" },
];

export const REPORT_CONCLUSIONS: Option[] = [
  { value: "confirmed", label: "已证实" },
  { value: "lead", label: "新线索" },
  { value: "nothing", label: "未发现" },
  { value: "overturned", label: "推翻原假设" },
];

export const EVIDENCE_TYPES: Option[] = [
  { value: "primary", label: "一手材料", description: "原始录像、录音、照片、实物" },
  { value: "contemporary", label: "同期记录", description: "报刊、节目表、网页存档" },
  { value: "eyewitness", label: "目击记录", description: "当事人或观众回忆" },
  { value: "secondary", label: "二手资料", description: "新闻报道、其他研究者的调查" },
  { value: "inference", label: "推断材料", description: "根据现有证据形成的假设" },
];

export const EVIDENCE_STATUSES: Option[] = [
  { value: "unverified", label: "未验证" },
  { value: "verified", label: "已验证" },
  { value: "disputed", label: "有争议" },
  { value: "refuted", label: "已推翻" },
];

export const RELATION_TYPES: Option[] = [
  { value: "same_media", label: "同一媒体" },
  { value: "different_media", label: "不同媒体" },
  { value: "uncertain", label: "关系不确定" },
  { value: "version", label: "版本关系" },
];

export const USER_ROLES: Option[] = [
  { value: "registered", label: "注册用户", description: "可创建项目、分支、报告与证据" },
  { value: "case_lead", label: "项目负责人", description: "可管理自己负责的项目" },
  { value: "admin", label: "平台管理员", description: "可管理全站内容与用户" },
];

export const MODERATION_REASONS: Option[] = [
  { value: "spam", label: "垃圾信息或广告" },
  { value: "abuse", label: "人身攻击或骚扰" },
  { value: "privacy", label: "泄露个人隐私" },
  { value: "copyright", label: "侵犯版权或传播盗版资源" },
  { value: "off_topic", label: "与 Lost Media 调查无关" },
  { value: "other", label: "其他" },
];

export const MODERATION_STATUSES: Option[] = [
  { value: "open", label: "待处理" },
  { value: "resolved", label: "已处理" },
  { value: "dismissed", label: "已驳回" },
];

export const MODERATION_TARGET_TYPES: Option[] = [
  { value: "case", label: "调查项目" },
  { value: "report", label: "调查报告" },
  { value: "evidence", label: "证据" },
];

export const APPEAL_STATUSES: Option[] = [
  { value: "open", label: "待处理" },
  { value: "resolved", label: "已处理" },
  { value: "dismissed", label: "已驳回" },
];

export const EVIDENCE_VISIBILITIES: Option[] = [
  { value: "public", label: "公开", description: "所有访客可见" },
  { value: "restricted", label: "项目成员可见", description: "仅项目负责人、成员与管理员可见" },
  { value: "private", label: "仅上传者与管理员", description: "私密材料，不向其他参与者展示" },
];

export const GROUP_PLATFORMS: Option[] = [
  { value: "qq", label: "QQ 群", description: "QQ 群号，如 1049537884" },
  { value: "discord", label: "Discord", description: "邀请链接或服务器 ID" },
  { value: "telegram", label: "Telegram", description: "群组链接或 @用户名" },
  { value: "wechat", label: "微信", description: "微信群名或群主微信号" },
  { value: "tieba", label: "百度贴吧", description: "贴吧名称或链接" },
  { value: "reddit", label: "Reddit", description: "subreddit 或链接" },
  { value: "bilibili", label: "B 站", description: "粉丝群号、话题或链接" },
  { value: "forum", label: "论坛 / 社区", description: "论坛版块、Discord 以外的社区" },
  { value: "other", label: "其他", description: "不限平台的群组、栏目或联系方式" },
];

export const DEFAULT_PAGE_SIZE = 20;

export function labelOf(list: Option[], value: string | null | undefined): string {
  if (!value) return "—";
  return list.find((item) => item.value === value)?.label ?? value;
}

export function isValidOption(list: Option[], value: unknown): boolean {
  return typeof value === "string" && list.some((item) => item.value === value);
}

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  // ISO 字符串直接截取日期部分，避免服务端/客户端时区差异导致 hydration 不一致
  return iso.slice(0, 10);
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  return iso.slice(0, 16).replace("T", " ");
}
