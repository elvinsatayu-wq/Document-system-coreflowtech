import { CompanySubscriptionActions, SubscriptionBadge } from "@/components/company-subscription";
import { PageHeader } from "@/components/ui";
import { NewCompanyForm, UserAccess } from "@/components/user-access";
import { requireSuperAdmin, SUPER_ADMIN_LABEL } from "@/lib/auth";
import { listCompanies, listProfiles } from "@/lib/data";
import { formatDate } from "@/lib/format";
import { formatDateTime, subscriptionOf } from "@/lib/subscription";

export default async function UsersPage() {
  const me = await requireSuperAdmin();
  const [profiles, rows] = await Promise.all([listProfiles(), listCompanies()]);
  const companies = rows.map((c) => ({ ...c, subscription: subscriptionOf(c.subscription_status, c.trial_ends_at) }));
  const companyById = new Map(companies.map((c) => [c.id, c]));
  const waiting = profiles.filter((p) => !p.is_super_admin && (p.role === "pending" || !p.company_id)).length;
  const count = (state: string) => companies.filter((c) => c.subscription.state === state).length;

  return (
    <>
      <PageHeader
        title="ผู้ใช้งาน"
        subtitle={`ทั้งหมด ${profiles.length} บัญชี · ${companies.length} บริษัท (ทดลองใช้ ${count("trial")} · ใช้งานจริง ${count("active")} · หมดอายุ ${count("expired")})${waiting ? ` · รออนุมัติ ${waiting} บัญชี` : ""}`}
      />
      <div className="card mb-4 grid gap-1 p-4 text-sm text-muted">
        <p>
          ผู้สมัครที่กรอกชื่อบริษัทจะได้บริษัทของตัวเองและเป็นผู้ดูแลบริษัท (Admin) ทันที พร้อม
          <span className="font-medium text-ink"> ทดลองใช้ฟรี 7 วัน</span> เมื่อครบกำหนดบริษัทจะดูข้อมูลได้อย่างเดียว
          จนกว่าจะกด “เปิดใช้งาน (Active)” หรือต่ออายุให้
        </p>
        <p>
          ข้อมูลของแต่ละบริษัท (ลูกค้า สินค้า เอกสาร) แยกขาดจากกัน บัญชีผู้ดูแลระบบใช้จัดการผู้ใช้และบริษัทอย่างเดียว ไม่เห็นข้อมูลของบริษัทใด ·{" "}
          <span className="font-medium text-ink">Admin</span> ทำได้ทุกอย่างในบริษัท ·{" "}
          <span className="font-medium text-ink">User</span> สร้างและแก้ไขได้แต่ลบไม่ได้ ·{" "}
          <span className="font-medium text-ink">รออนุมัติ</span> เข้าดูข้อมูลไม่ได้
        </p>
      </div>

      <h2 className="mb-2 text-base font-semibold text-accent">บริษัทและสถานะการใช้งาน</h2>
      <div className="card mb-4 p-4">
        <NewCompanyForm />
      </div>
      {companies.length > 0 && (
        <div className="card table-scroll mb-8">
          <table className="data-table min-w-[860px]">
            <thead>
              <tr>
                <th>บริษัท</th>
                <th>ผู้ดูแลบริษัท</th>
                <th>สมัครเมื่อ</th>
                <th>สถานะ</th>
                <th>หมดอายุ</th>
                <th className="text-right">จัดการ</th>
              </tr>
            </thead>
            <tbody>
              {companies.map((c) => {
                const admins = profiles.filter((p) => p.company_id === c.id && p.role === "admin").map((p) => p.email);
                const s = c.subscription;
                return (
                  <tr key={c.id}>
                    <td>
                      <p className="font-medium">{c.name}</p>
                      <p className="text-xs text-muted">{c.member_count} บัญชี</p>
                    </td>
                    <td className="text-sm">{admins.length ? admins.join(", ") : <span className="text-muted">–</span>}</td>
                    <td className="whitespace-nowrap">{formatDate(c.created_at.slice(0, 10))}</td>
                    <td>
                      <SubscriptionBadge state={s.state} />
                    </td>
                    <td className="text-sm whitespace-nowrap">
                      {s.status === "trial" ? (
                        <>
                          {formatDateTime(s.trialEndsAt)}
                          <p className={`text-xs ${s.state === "expired" ? "text-bad" : "text-muted"}`}>
                            {s.state === "expired" ? "ครบกำหนดแล้ว" : `เหลือ ${s.daysLeft} วัน`}
                          </p>
                        </>
                      ) : (
                        <span className="text-muted">{s.status === "active" ? "ไม่มีวันหมดอายุ" : "ระงับแล้ว"}</span>
                      )}
                    </td>
                    <td className="text-right">
                      <CompanySubscriptionActions companyId={c.id} name={c.name} state={s.state} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <h2 className="mb-2 text-base font-semibold text-accent">บัญชีผู้ใช้ (ใหม่สุดก่อน)</h2>
      <div className="card table-scroll">
        <table className="data-table min-w-[860px]">
          <thead>
            <tr>
              <th>ชื่อ</th>
              <th>อีเมล</th>
              <th>สมัครเมื่อ</th>
              <th>สถานะบริษัท</th>
              <th className="text-right">บริษัท · สิทธิ์</th>
            </tr>
          </thead>
          <tbody>
            {profiles.map((profile) => {
              const company = profile.company_id ? companyById.get(profile.company_id) : undefined;
              return (
                <tr key={profile.id}>
                  <td>
                    {profile.full_name || "–"}
                    {profile.id === me.id && <span className="ml-2 text-xs text-muted">(คุณ)</span>}
                  </td>
                  <td>{profile.email}</td>
                  <td className="whitespace-nowrap">{formatDate(profile.created_at.slice(0, 10))}</td>
                  <td>{company ? <SubscriptionBadge state={company.subscription.state} /> : <span className="text-muted">–</span>}</td>
                  <td className="text-right">
                    {profile.is_super_admin ? (
                      <span className="text-sm text-muted">{SUPER_ADMIN_LABEL}</span>
                    ) : (
                      <UserAccess
                        userId={profile.id}
                        email={profile.email}
                        role={profile.role}
                        companyId={profile.company_id}
                        companies={companies}
                      />
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
