import type { DatabaseSync } from "node:sqlite";

/**
 * 仅在数据库为空时写入唯一的一个教学案例。
 * 该案例用于演示项目、分支、报告、证据与时间线的组织方式，不代表真实调查结论。
 */
export function seedIfEmpty(db: DatabaseSync): void {
  const row = db.prepare("SELECT COUNT(*) AS c FROM users").get() as { c: number } | undefined;
  if (row && Number(row.c) > 0) return;

  const insertUser = db.prepare(
    "INSERT INTO users (id, username, display_name, role, created_at) VALUES (?, ?, ?, ?, ?)"
  );
  const users: Array<[number, string, string, string, string]> = [
    [1, "CVelocity2", "CVelocity2", "case_lead", "2026-11-01T09:00:00"],
    [2, "林间观测", "林间观测", "registered", "2026-11-02T10:00:00"],
    [3, "旧带收藏者", "旧带收藏者", "registered", "2026-11-03T11:00:00"],
    [4, "档案管理员", "档案管理员", "admin", "2026-11-04T12:00:00"],
  ];
  for (const u of users) insertUser.run(...u);

  const insertCase = db.prepare(
    `INSERT INTO cases (id, title, original_title, media_type, release_info, origin_region, description,
      loss_status, existence_status, investigation_status, owner_id, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  insertCase.run(
    1,
    "《夜之图书馆》1998 年电视动画片头（教学案例）",
    "夜の図書館 OP（1998）",
    "animation",
    "1998 年前后",
    "日本",
    "本条目是平台附带的教学案例，用于演示 Lost Media 调查中项目、分支、报告、证据与时间线的协作方式，内容为虚构示例，不代表真实作品。\n\n一部仅被观众记住片头画面的 1998 年电视动画。据多个动画论坛的回忆，该片头在深夜时段播出，主角是一名在图书馆值夜班的少女，画面中有钟楼与发光的书本。原始录像带目前尚未找到，仅存两张模糊的电视翻拍照片和几段文字描述。调查重点是确认播出电视台、制作公司与片名。",
    "lost",
    "confirmed",
    "investigating",
    1,
    "2026-12-10T09:30:00",
    "2026-12-24T21:10:00"
  );

  const insertBranch = db.prepare(
    `INSERT INTO branches (id, case_id, name, goal, scope, method, expected_result, lead_id, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  const branches: Array<[number, number, string, string, string, string, string, number, string, string, string]> = [
    [1, 1, "播出记录调查", "查证 1998 年前后各地电视台的深夜动画档期表", "地方台节目表、报纸电视版、爱好者论坛存档", "报刊数据库检索、论坛旧帖归档、节目表比对", "确认首播电视台与播出时段", 2, "active", "2026-12-11T10:00:00", "2026-12-22T09:00:00"],
    [2, 1, "制作公司与制作人员调查", "确认片头制作公司及相关动画师", "动画制作公司作品年表、行业杂志、片头字幕截图", "年表比对、美术风格比对、联系从业人员", "找到制作公司名称或片头职员表", 1, "planned", "2026-12-12T11:00:00", "2026-12-12T11:00:00"],
    [3, 1, "民间录像带收集者", "寻找当年录下该片头或整集的 VHS 收藏者", "录像带论坛、二手交易平台、收藏者社群", "发帖征集、记录线索、核验带内内容", "找到至少一段可核验的录像带记录", 3, "awaiting", "2026-12-15T09:30:00", "2026-12-22T20:00:00"],
  ];
  for (const b of branches) insertBranch.run(...b);

  const insertEvidence = db.prepare(
    `INSERT INTO evidence (id, case_id, branch_id, uploader_id, name, evidence_type, source_url, archive_url,
      attachment_url, captured_at, description, evidence_status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  const evidence: Array<[number, number, number, number, string, string, string, string, string, string, string, string, string]> = [
    [1, 1, 1, 2, "1998-07-18 地方报纸电视版扫描件", "contemporary", "https://archive.org/example/tv-guide-1998-07-18", "https://web.archive.org/example/tv-guide-1998-07-18", "", "2026-12-18", "第 12 版电视节目表，凌晨 1:40 有『深夜动画剧场』条目，但未列出具体片名。来源为用户上传的个人扫描件。", "verified", "2026-12-18T15:30:00"],
    [2, 1, 2, 1, "片头标题字体比对截图", "inference", "", "", "", "2026-12-20", "对比 1990–1999 年动画片头标题字体，与 3 部作品风格接近，但不足以确认制作公司。属于推断材料，不作为已证实证据。", "unverified", "2026-12-20T12:00:00"],
    [3, 1, 1, 3, "论坛用户“夜班员”的目击回忆", "eyewitness", "https://example.com/forum/thread/12345", "", "", "2026-12-22", "回忆片头有钟楼与发光的书本，播出时间约为凌晨两点；发帖时间为 2005 年。该回忆与节目表时间存在矛盾，已标记为有争议。", "disputed", "2026-12-22T21:00:00"],
    [4, 1, 2, 2, "1998 年动画杂志新番表（待补来源）", "secondary", "", "", "", "2026-12-23", "制片厂名单中列有三家候选公司，原刊尚未补全。", "unverified", "2026-12-23T10:30:00"],
  ];
  for (const e of evidence) insertEvidence.run(...e);

  const insertReport = db.prepare(
    `INSERT INTO reports (id, case_id, branch_id, author_id, title, body, conclusion, status, version_no, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'published', 1, ?, ?)`
  );
  const reports: Array<[number, number, number, number, string, string, string, string]> = [
    [
      1, 1, 1, 2,
      "找到 1998 年 7 月一份报纸电视版疑似条目",
      "在旧报纸数据库里检索到 1998 年 7 月 18 日的电视节目表，凌晨 1:40 一栏标注为『深夜动画剧场』，节目名被排版截断。结合同月另一份节目预告，只能确认该时段存在动画节目，尚未直接指向《夜之图书馆》。\n\n下一步需要查同一时期其他地区的节目表，并尝试找当周的地方广播电视报补齐节目名。",
      "lead",
      "2026-12-18T15:40:00",
    ],
    [
      2, 1, 2, 1,
      "片头标题字体与 1990 年代某制作公司作品风格接近",
      "把两张翻拍照片里的标题字体与 1990 年代动画片头逐一比对，发现与三家制作公司作品的标题设计风格相近。由于照片分辨率很低，标题中的假名无法辨认，这一发现只能作为调查方向，不能作为已证实结论。\n\n已请两位制作人员调查分支的协作者补充公司年表与该时期片头截图。",
      "lead",
      "2026-12-20T12:10:00",
    ],
    [
      3, 1, 1, 4,
      "论坛回忆帖的时间线存在矛盾，已排除两个版本",
      "重新核对 2005 年的论坛回忆帖，发现发帖人对播出时间的描述与 1998 年 7 月节目表矛盾，且同一帖中提到的电视台在当年尚未开播该档节目。两位协作者独立复核后，决定排除『1999 年地方台重播版』与『1997 年试播版』两个流传版本。\n\n该结论不代表回忆完全不实，只是目前无法与可核验的节目表对应，等待更多同期记录。",
      "overturned",
      "2026-12-22T21:10:00",
    ],
  ];
  for (const r of reports) insertReport.run(...r, r[7]);

  const insertReportEvidence = db.prepare(
    "INSERT INTO report_evidence (report_id, evidence_id) VALUES (?, ?)"
  );
  const reportEvidence: Array<[number, number]> = [
    [1, 1],
    [2, 2],
    [3, 3],
  ];
  for (const re of reportEvidence) insertReportEvidence.run(...re);

  const insertRevision = db.prepare(
    "INSERT INTO report_revisions (report_id, version_no, title, body, conclusion, editor_id, created_at, reason) VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
  );
  for (const r of reports) {
    const [id, , , authorId, title, body, conclusion, createdAt] = r;
    insertRevision.run(id, 1, title, body, conclusion, authorId, createdAt, "初次发布");
  }

  const insertActivity = db.prepare(
    "INSERT INTO activity_logs (case_id, branch_id, actor_id, action, summary, target_type, target_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
  );
  const activities: Array<[number | null, number | null, number | null, string, string, string, number | null, string]> = [
    [1, null, 1, "创建调查项目", "创建《夜之图书馆》教学案例，整理现有已知资料", "case", 1, "2026-12-10T09:30:00"],
    [1, 1, 2, "创建调查分支", "开始查找 1998 年前后各地电视台的深夜动画档期表", "branch", 1, "2026-12-11T10:00:00"],
    [1, 2, 1, "创建调查分支", "开始查找片头制作公司、片头制作人员", "branch", 2, "2026-12-12T11:00:00"],
    [1, 3, 3, "创建调查分支", "开始寻找保留 VHS 录像带的收藏者", "branch", 3, "2026-12-15T09:30:00"],
    [1, 1, 2, "上传证据", "上传「1998-07-18 地方报纸电视版扫描件」", "evidence", 1, "2026-12-18T15:30:00"],
    [1, 1, 2, "发布调查报告", "发布报告「找到 1998 年 7 月一份报纸电视版疑似条目」· 结论：新线索", "report", 1, "2026-12-18T15:40:00"],
    [1, 2, 1, "上传证据", "上传「片头标题字体比对截图」", "evidence", 2, "2026-12-20T12:00:00"],
    [1, 2, 1, "发布调查报告", "发布报告「片头标题字体与 1990 年代某制作公司作品风格接近」· 结论：新线索", "report", 2, "2026-12-20T12:10:00"],
    [1, 1, 3, "上传证据", "上传「论坛用户“夜班员”的目击回忆」", "evidence", 3, "2026-12-22T21:00:00"],
    [1, 1, 4, "发布调查报告", "发布报告「论坛回忆帖的时间线存在矛盾，已排除两个版本」· 结论：推翻原假设", "report", 3, "2026-12-22T21:10:00"],
    [1, 2, 2, "上传证据", "上传「1998 年动画杂志新番表（待补来源）」", "evidence", 4, "2026-12-23T10:30:00"],
  ];
  for (const a of activities) insertActivity.run(...a);

  const insertMember = db.prepare(
    "INSERT INTO case_members (case_id, user_id, role, joined_at) VALUES (?, ?, ?, ?)"
  );
  insertMember.run(1, 1, "lead", "2026-12-10T09:30:00");
  insertMember.run(1, 2, "participant", "2026-12-11T10:00:00");
  insertMember.run(1, 3, "participant", "2026-12-15T09:30:00");
  insertMember.run(1, 4, "participant", "2026-12-22T21:00:00");

  const insertBranchMember = db.prepare(
    "INSERT INTO branch_members (branch_id, user_id, role, joined_at) VALUES (?, ?, ?, ?)"
  );
  insertBranchMember.run(1, 2, "lead", "2026-12-11T10:00:00");
  insertBranchMember.run(2, 1, "lead", "2026-12-12T11:00:00");
  insertBranchMember.run(3, 3, "lead", "2026-12-15T09:30:00");
}
