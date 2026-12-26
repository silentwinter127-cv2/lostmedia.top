import type { Metadata } from "next";
import Link from "next/link";
import {
  BRANCH_STATUSES,
  EVIDENCE_STATUSES,
  EVIDENCE_TYPES,
  EXISTENCE_STATUSES,
  INVESTIGATION_STATUSES,
  LOSS_STATUSES,
  MEDIA_TYPES,
  REPORT_CONCLUSIONS,
} from "@/lib/constants";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "使用指南与规范" };

export default function GuidePage() {
  return (
    <div className="container page-body">
      <div className="page-head">
        <div>
          <h1>使用指南与规范</h1>
          <p>lostmedia.top 的定位、对象模型、报告与证据标准、协作整合规则与平台治理原则。</p>
        </div>
        <div>
          <Link href="/method" className="btn btn-primary">
            调查方法指南
          </Link>{" "}
          <Link href="/cases" className="btn">
            前往项目库
          </Link>
        </div>
      </div>

      <div className="notice">
        <p>
          想了解具体怎么找、怎么验证、怎么归档？请阅读{" "}
          <Link href="/method">调查方法指南</Link>
          ：从模糊记忆出发的六步流程、按媒体类型的打法、常用检索式与工具清单、交付模板和常见陷阱。
        </p>
      </div>

      <section className="guide-section">
        <h2>1. 平台定位</h2>
        <p>
          lostmedia.top 是一个开放的 Lost Media 协作调查与资料归档平台，用于对失传、失踪、被遗忘或存在性未确认的媒体内容进行长期记录和追踪。
        </p>
        <p>
          它不是普通媒体下载站、资源聚合站点或公开盗版内容索引。平台的目标不是把一切内容都变成可下载文件，而是保存调查过程、证据来源、版本区别、协作分支与寻回记录。
        </p>
        <h3>收录范围</h3>
        <ul>
          <li>已确认存在但尚未寻回的媒体内容</li>
          <li>仅部分流传的媒体、残缺版本或单一版本</li>
          <li>存在性尚未确认的媒体线索</li>
          <li>个人网站、Flash 页面、共享软件、早期网络视频、广播录音等易消失内容</li>
          <li>电视广告、片头、节目片段、已经停播的本地节目</li>
          <li>被修改、审查、删除或替换的版本</li>
          <li>与寻回、保存、版本考证相关的档案资料</li>
        </ul>
        <h3>不收录</h3>
        <ul>
          <li>普通盗版资源索引</li>
          <li>未取得授权的完整商业作品下载</li>
          <li>纯猜测且无任何线索来源的虚构条目</li>
          <li>恶意软件、诈骗信息、侵犯隐私的内容</li>
        </ul>
      </section>

      <section className="guide-section">
        <h2>2. 五条核心原则</h2>
        <ol>
          <li>分离状态：是否寻回、是否真实存在、是否仍在调查，是三个不同的问题。</li>
          <li>允许不确定：未知也是结论的一种，不应为了填充页面而编造内容。</li>
          <li>区分证据与推测：正式报告必须区分已核实内容、推断与未找到的部分。</li>
          <li>保留版本差异：不同版本、删改内容、播放渠道与修复过程应分别记录。</li>
          <li>协作优于强行统一：同一媒体物品可以有多个分支，不同分支共享证据，但不做无依据的强行合并。</li>
        </ol>
      </section>

      <section className="guide-section">
        <h2>3. 核心对象</h2>
        <table className="data-table">
          <thead>
            <tr>
              <th>对象</th>
              <th>说明</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Media Case（调查项目）</td>
              <td>一个具体的 Lost Media 条目，承载全部讨论、分支、证据与寻回结果。</td>
            </tr>
            <tr>
              <td>Branch（调查分支）</td>
              <td>围绕某个问题方向的独立调查：名称、目标、范围、方法、负责人、状态。</td>
            </tr>
            <tr>
              <td>Report（调查报告）</td>
              <td>正式记录，必须说明方法、证据、验证过程与结论，正文不少于 50 字。</td>
            </tr>
            <tr>
              <td>Evidence（证据）</td>
              <td>支持调查结论的材料，需标注类型、来源、存档方式与当前状态。</td>
            </tr>
            <tr>
              <td>Member（成员）</td>
              <td>参与项目或分支的研究者，可承担负责人或协作者角色。</td>
            </tr>
            <tr>
              <td>Resolution（寻回结果）</td>
              <td>寻回时间、发现者、渠道、完整程度、格式载体、数字化与公开访问情况。</td>
            </tr>
          </tbody>
        </table>
      </section>

      <section className="guide-section">
        <h2>4. 媒体类型与状态体系</h2>
        <h3>媒体类型</h3>
        <table className="data-table">
          <thead>
            <tr>
              <th>类型</th>
              <th>说明</th>
            </tr>
          </thead>
          <tbody>
            {MEDIA_TYPES.map((t) => (
              <tr key={t.value}>
                <td>{t.label}</td>
                <td>{t.description}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <h3>寻回状态</h3>
        <table className="data-table">
          <thead>
            <tr>
              <th>状态</th>
              <th>说明</th>
            </tr>
          </thead>
          <tbody>
            {LOSS_STATUSES.map((s) => (
              <tr key={s.value}>
                <td>{s.label}</td>
                <td>{s.description}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <h3>存在性状态与调查状态</h3>
        <table className="data-table">
          <thead>
            <tr>
              <th>类别</th>
              <th>取值</th>
              <th>说明</th>
            </tr>
          </thead>
          <tbody>
            {EXISTENCE_STATUSES.map((s) => (
              <tr key={s.value}>
                <td>存在性</td>
                <td>{s.label}</td>
                <td>{s.description}</td>
              </tr>
            ))}
            {INVESTIGATION_STATUSES.map((s) => (
              <tr key={s.value}>
                <td>调查状态</td>
                <td>{s.label}</td>
                <td>{s.description}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="guide-section">
        <h2>5. 调查报告规范</h2>
        <p>正式报告是平台最重要的知识沉淀，不是零散的评论或转发。每份报告应尽量包含：</p>
        <ul>
          <li>本次调查方法</li>
          <li>已经找到的线索</li>
          <li>使用或引用的证据</li>
          <li>验证过程</li>
          <li>当前结论</li>
          <li>尚未解决的问题</li>
        </ul>
        <p>报告必须区分「已核实内容」与「推测」。正文至少 50 字；不允许以无来源断言替代调查过程。</p>
        <table className="data-table">
          <thead>
            <tr>
              <th>调查结论</th>
              <th>说明</th>
            </tr>
          </thead>
          <tbody>
            {REPORT_CONCLUSIONS.map((c) => (
              <tr key={c.value}>
                <td>{c.label}</td>
                <td>{c.description ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="guide-section">
        <h2>6. 证据标准</h2>
        <p>证据用于支持调查判断，不直接等同于结论。每份证据应记录：</p>
        <ul>
          <li>证据名称与类型</li>
          <li>来源链接、存档链接、附件链接</li>
          <li>获取时间或证据日期</li>
          <li>缺失内容、已知问题与局限</li>
          <li>当前状态（未验证 / 已验证 / 有争议 / 已推翻）</li>
        </ul>
        <h3>证据类型</h3>
        <table className="data-table">
          <thead>
            <tr>
              <th>类型</th>
              <th>说明</th>
            </tr>
          </thead>
          <tbody>
            {EVIDENCE_TYPES.map((t) => (
              <tr key={t.value}>
                <td>{t.label}</td>
                <td>{t.description}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <h3>证据状态</h3>
        <table className="data-table">
          <thead>
            <tr>
              <th>状态</th>
              <th>说明</th>
            </tr>
          </thead>
          <tbody>
            {EVIDENCE_STATUSES.map((s) => (
              <tr key={s.value}>
                <td>{s.label}</td>
                <td>{s.description}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="guide-section">
        <h2>7. 协作与项目整合</h2>
        <p>
          当不同参与者对同一模糊记忆给出不同名称时，允许先建立多个条目并有依据地整合。调查分支围绕不同问题方向并行推进，例如电视台档案、收藏者、网页存档、节目表、版本考证。
        </p>
        <h3>分支状态</h3>
        <table className="data-table">
          <thead>
            <tr>
              <th>状态</th>
              <th>说明</th>
            </tr>
          </thead>
          <tbody>
            {BRANCH_STATUSES.map((s) => (
              <tr key={s.value}>
                <td>{s.label}</td>
                <td>{s.description ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <h3>整合步骤</h3>
        <ol>
          <li>确认指向同一媒体物品</li>
          <li>合并重复的调查报告</li>
          <li>保留不同来源与分支</li>
          <li>记录整合依据</li>
          <li>不删除有争议材料</li>
        </ol>
        <p>平台不鼓励无依据地强行统一，也不因整合而抹掉参与者与来源的贡献。</p>
      </section>

      <section className="guide-section">
        <h2>8. 平台治理与安全</h2>
        <ul>
          <li>不发布恶意软件、诈骗信息或侵犯隐私的内容</li>
          <li>不发布违法内容，不帮助绕过安全保护</li>
          <li>正式报告需提示版权与授权问题</li>
          <li>保留报告历史修改记录，已发布报告不能无痕修改</li>
          <li>删改线索、关闭分支等操作应留下明确记录</li>
        </ul>
      </section>

      <section className="guide-section">
        <h2>9. 当前版本范围</h2>
        <p>
          当前为基础结构版本：项目库、全站搜索、调查详情、多分支、正式报告、证据、寻回结果、关联项目与动态时间线已可用；站点内置 1 个教学案例，并支持相似项目检测。
        </p>
        <p>
          已接入注册、登录与会话、细粒度角色权限（项目负责人 / 分支负责人 / 管理员）、基础防滥用（请求频率限制、请求体大小限制、同源校验）。同时提供图片与 PDF 附件上传及图片预览、分支合并、报告修订与版本历史、通知中心、订阅与加入项目、寻回结果登记、举报与审核、封禁与申诉、分页与扩展搜索。
        </p>
        <p>
          近期补齐：邮箱验证与找回密码、浏览器桌面推送通知开关、对象存储（S3 兼容）与本地磁盘双写、证据可见性（公开 / 仅项目成员 / 仅上传者与管理员）、自动备份脚本。证据分为公开、受限（登录且为项目成员/负责人可看）与私密（仅上传者与管理员）三档，受限与私密证据不会出现在匿名页面、搜索结果与项目/报告计数中。
        </p>
        <p>
          公开的 Agent 提交接口已上线：用户登录后可在账号设置创建 Agent 访问令牌（lmk_ 开头、一年有效、可吊销），AI 可通过 /api/agent/v1/* 代表该用户搜索、创建项目、分支、报告、证据与寻回结果；机器可读规范见 /api/agent/v1/spec，调查方法 skill 见 /skill.md，说明见 /agent。
        </p>
        <p>
          项目详情页支持刊登调查群组（QQ 群、Discord、Telegram、贴吧等均可登记，不限于 QQ）：群号/链接、说明与登记人显示在项目页，群组信息由社区成员登记并请自行核实来源。
        </p>
        <p className="faint">
          后续阶段再接更多审核与运营工具、迁移到 PostgreSQL 与对象存储为主存储等。
        </p>
      </section>
    </div>
  );
}
