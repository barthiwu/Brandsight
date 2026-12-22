import { createAdminClient } from "@/lib/supabase/admin";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/Alert";
import { GrantUsageForm } from "@/components/admin/GrantUsageForm";
import { isAdminEmail } from "@/lib/security/adminAuth";
import { effectiveAuditCap, parseGrants, remainingAudits } from "@/lib/usage/grants";

export const metadata = { title: "Admin — Users" };
export const dynamic = "force-dynamic";

const FREE_CAPS = {
  quick: Number(process.env.MAX_FREE_QUICK_AUDITS_PER_ACCOUNT ?? 5),
  deep: Number(process.env.MAX_FREE_DEEP_AUDITS_PER_ACCOUNT ?? 2),
};

function usageLabel(used: number, cap: number | null): string {
  const remaining = remainingAudits(cap, used);
  return cap === null ? `${used} used · unlimited` : `${used} used · ${remaining} left of ${cap}`;
}

export default async function AdminUsersPage() {
  const supabase = createAdminClient();
  const { data: profiles } = await supabase.from("profiles").select("*").order("created_at", { ascending: false }).limit(200);

  const brandCounts = new Map<string, number>();
  const submitted = new Map<string, { quick: number; deep: number }>();
  const grantsById = new Map<string, ReturnType<typeof parseGrants>>();

  if (profiles && profiles.length > 0) {
    const ids = profiles.map((p) => p.id);
    const [{ data: brands }, { data: audits }, authUsers] = await Promise.all([
      supabase.from("brands").select("owner_id").in("owner_id", ids),
      supabase.from("audits").select("owner_id, audit_type, status").in("owner_id", ids),
      // Grants live in each account's app_metadata (see lib/usage/grants.ts).
      supabase.auth.admin.listUsers({ page: 1, perPage: 200 }),
    ]);
    for (const b of brands ?? []) brandCounts.set(b.owner_id, (brandCounts.get(b.owner_id) ?? 0) + 1);
    for (const a of audits ?? []) {
      // Same definition as the cap check: only audits ever submitted count, not abandoned drafts.
      if (a.status === "draft" || a.status === "cancelled") continue;
      const entry = submitted.get(a.owner_id) ?? { quick: 0, deep: 0 };
      entry[a.audit_type] += 1;
      submitted.set(a.owner_id, entry);
    }
    for (const u of authUsers.data?.users ?? []) grantsById.set(u.id, parseGrants(u.app_metadata));
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold text-(--color-text)">Users</h1>
        <p className="mt-1 text-sm text-(--color-text-secondary)">
          Everyone gets {FREE_CAPS.quick} free Quick and {FREE_CAPS.deep} free Deep audits. Use the row controls to add bonus
          audits on top of that, or mark an account unlimited (for team members). A teammate has to sign up first; then
          find them here. Admin accounts are always unlimited.
        </p>
      </div>

      {profiles && profiles.length > 0 ? (
        <Card className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-(--color-border) text-xs uppercase text-(--color-text-secondary)">
              <tr>
                <th className="p-3">Email</th>
                <th className="p-3">Name</th>
                <th className="p-3">Brands</th>
                <th className="p-3">Deep audits</th>
                <th className="p-3">Quick audits</th>
                <th className="p-3">Access</th>
                <th className="p-3">Joined</th>
              </tr>
            </thead>
            <tbody>
              {profiles.map((p) => {
                const grants = grantsById.get(p.id) ?? parseGrants(null);
                const admin = isAdminEmail(p.email);
                const unlimited = admin || grants.unlimited;
                const used = submitted.get(p.id) ?? { quick: 0, deep: 0 };
                return (
                  <tr key={p.id} className="border-b border-(--color-border) align-top last:border-0">
                    <td className="p-3">{p.email}</td>
                    <td className="p-3">{p.full_name ?? "—"}</td>
                    <td className="p-3">{brandCounts.get(p.id) ?? 0}</td>
                    <td className="p-3">{usageLabel(used.deep, effectiveAuditCap(FREE_CAPS.deep, grants.extraDeep, unlimited))}</td>
                    <td className="p-3">{usageLabel(used.quick, effectiveAuditCap(FREE_CAPS.quick, grants.extraQuick, unlimited))}</td>
                    <td className="p-3">
                      {admin ? (
                        <span className="text-xs text-(--color-text-secondary)">Admin: always unlimited</span>
                      ) : (
                        <GrantUsageForm
                          key={`${p.id}-${grants.extraDeep}-${grants.extraQuick}-${grants.unlimited}`}
                          userId={p.id}
                          extraDeep={grants.extraDeep}
                          extraQuick={grants.extraQuick}
                          unlimited={grants.unlimited}
                        />
                      )}
                    </td>
                    <td className="p-3">{new Date(p.created_at).toLocaleDateString()}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>
      ) : (
        <EmptyState title="No users yet" />
      )}
    </div>
  );
}
