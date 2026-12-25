import Link from "next/link";
import { notFound } from "next/navigation";
import CaseForm from "@/components/CaseForm";
import { getSessionUser } from "@/lib/auth";
import { canManageCase } from "@/lib/permissions";
import { getCaseById } from "@/lib/repo";

export const dynamic = "force-dynamic";
export const metadata = { title: "编辑项目" };

type PageProps = { params: Promise<{ id: string }> };

export default async function EditCasePage(props: PageProps) {
  const { id } = await props.params;
  const caseId = Number(id);
  if (!Number.isInteger(caseId)) notFound();
  const item = getCaseById(caseId);
  if (!item) notFound();
  const user = await getSessionUser();

  if (!user) {
    return (
      <div className="container page-body">
        <div className="notice">
          <p>
            <Link href={`/login?next=${encodeURIComponent(`/cases/${caseId}/edit`)}`}>登录</Link> 后可以编辑项目。
          </p>
        </div>
      </div>
    );
  }

  if (!canManageCase(user, caseId)) {
    return (
      <div className="container page-body">
        <div className="notice">
          <p>只有项目负责人或平台管理员可以编辑该项目。</p>
          <p>
            <Link href={`/cases/${caseId}`}>← 返回项目</Link>
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="container page-body">
      <Link href={`/cases/${caseId}`} className="back-link">
        ← 返回项目
      </Link>
      <h1>编辑调查项目</h1>
      <p className="field-hint">修改项目信息会记录在调查时间线中，并通知项目订阅者。</p>
      <CaseForm
        mode="edit"
        caseId={item.id}
        initial={{
          title: item.title,
          original_title: item.original_title,
          media_type: item.media_type,
          release_info: item.release_info,
          origin_region: item.origin_region,
          description: item.description,
          loss_status: item.loss_status,
          existence_status: item.existence_status,
          investigation_status: item.investigation_status,
        }}
      />
    </div>
  );
}
