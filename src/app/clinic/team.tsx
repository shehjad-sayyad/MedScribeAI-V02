import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/server";
import { manageClinicTeam } from "./actions";

type Option = { id: string; name: string; active: boolean };
type Role = { id: string; name: string; protected: boolean };
type Member = {
  user_id: string;
  role_id: string;
  status: string;
  branch_id: string | null;
  department_id: string | null;
  display_name: string;
  specialty: string;
  availability: string;
  email: string;
};
type Grant = { role_id: string; permission_code: string };
type Invite = {
  id: string;
  email: string;
  role_id: string;
  status: string;
  expires_at: string;
  pending_total: number;
};

function TeamForm({
  organization,
  section,
  action,
  id,
  children,
}: {
  organization: string;
  section: string;
  action: string;
  id?: string;
  children: React.ReactNode;
}) {
  return (
    <form
      action={manageClinicTeam}
      className="space-y-3 rounded-lg border border-border bg-white p-4"
    >
      <input type="hidden" name="organization" value={organization} />
      <input type="hidden" name="section" value={section} />
      <input type="hidden" name="action" value={action} />
      <input type="hidden" name="id" value={id ?? ""} />
      {children}
    </form>
  );
}

function Select({
  name,
  label,
  options,
  value,
  empty,
}: {
  name: string;
  label: string;
  options: { id: string; name: string }[];
  value?: string | null;
  empty?: string;
}) {
  return (
    <label className="block text-sm font-medium">
      {label}
      <select
        name={name}
        defaultValue={value ?? ""}
        required={!empty}
        className="mt-1 w-full rounded border border-border p-2"
      >
        <option value="" disabled={!empty}>
          {empty ?? "Choose an option"}
        </option>
        {options.map((option) => (
          <option key={option.id} value={option.id}>
            {option.name}
          </option>
        ))}
      </select>
    </label>
  );
}

function TextField({
  name,
  label,
  value,
  max = 100,
  required = false,
}: {
  name: string;
  label: string;
  value?: string;
  max?: number;
  required?: boolean;
}) {
  return (
    <label className="block text-sm font-medium">
      {label}
      <input
        name={name}
        defaultValue={value ?? ""}
        maxLength={max}
        required={required}
        className="mt-1 w-full rounded border border-border p-2"
      />
    </label>
  );
}

export async function ClinicTeam({
  organization,
  section,
  branches,
  departments,
  search = "",
  duplicate,
}: {
  organization: string;
  section: string;
  branches: Option[];
  departments: Option[];
  search?: string;
  duplicate?: string;
}) {
  const client = await createClient();
  if (!client) return null;
  const [
    rolesResult,
    grantsResult,
    availableResult,
    membersResult,
    invitationsResult,
  ] = await Promise.all([
    client
      .from("organization_roles")
      .select("id,name,protected")
      .eq("organization_id", organization)
      .order("name"),
    client
      .from("organization_role_permissions")
      .select("role_id,permission_code")
      .eq("organization_id", organization),
    client.rpc("clinic_delegable_permissions", { target: organization }),
    client.rpc("clinic_staff_directory", { target: organization }),
    client.rpc("clinic_invitation_directory", { target: organization }),
  ]);
  if (
    [
      rolesResult,
      grantsResult,
      availableResult,
      membersResult,
      invitationsResult,
    ].some((result) => result.error)
  )
    return <p role="alert">Team data could not be loaded.</p>;
  const roles = (rolesResult.data ?? []) as Role[];
  const grants = (grantsResult.data ?? []) as Grant[];
  const available = (availableResult.data ?? []) as { code: string }[];
  const members = (membersResult.data ?? []) as Member[];
  const invitations = (invitationsResult.data ?? []) as Invite[];
  const roleName = (id: string) =>
    roles.find((role) => role.id === id)?.name ?? "Unknown role";
  const allowed = roles.filter(
    (role) =>
      !["CLINIC_ADMIN", "PATIENT", "PLATFORM_SUPER_ADMIN"].includes(
        role.name,
      ) &&
      grants
        .filter((g) => g.role_id === role.id)
        .every((g) => available.some((p) => p.code === g.permission_code)),
  );
  const branchOptions = branches.filter((branch) => branch.active);
  const pending = (invite: Invite) => invite.status === "pending";
  const active = members.filter((member) => member.status === "active");
  const doctorRole = roles.find((role) => role.name === "DOCTOR");

  if (section === "dashboard")
    return (
      <section className="rounded-lg border border-border bg-white p-4">
        <h2 className="font-bold">Team overview</h2>
        <dl className="mt-3 grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
          <div>
            <dt>Active doctors</dt>
            <dd className="font-bold">
              {
                active.filter((member) => member.role_id === doctorRole?.id)
                  .length
              }
            </dd>
          </div>
          <div>
            <dt>Active staff</dt>
            <dd className="font-bold">{active.length}</dd>
          </div>
          <div>
            <dt>Pending invitations</dt>
            <dd className="font-bold">{invitations[0]?.pending_total ?? 0}</dd>
          </div>
        </dl>
        <ul className="mt-3 flex flex-wrap gap-3 text-sm text-muted-foreground">
          {roles.map((role) => (
            <li key={role.id}>
              {role.name} ·{" "}
              {active.filter((member) => member.role_id === role.id).length}
            </li>
          ))}
        </ul>
      </section>
    );

  if (section === "invitations")
    return (
      <>
        <TeamForm organization={organization} section={section} action="invite">
          <label className="block text-sm font-medium">
            Invitee email
            <input
              type="email"
              name="email"
              required
              maxLength={254}
              className="mt-1 w-full rounded border border-border p-2"
            />
          </label>
          <Select label="Team role" name="role" options={allowed} />
          <Select
            label="Branch"
            name="branch"
            options={branchOptions}
            empty="Organization-wide"
          />
          <Button>Invite staff</Button>
        </TeamForm>
        <ul className="space-y-2">
          {invitations.map((invite) => (
            <li
              key={invite.id}
              className="space-y-2 rounded border border-border bg-white p-3"
            >
              <p className="break-all">
                {invite.email} · {roleName(invite.role_id)} · {invite.status}
              </p>
              <p className="text-sm text-muted-foreground">
                Expires {invite.expires_at.slice(0, 10)}
              </p>
              {pending(invite) && (
                <TeamForm
                  organization={organization}
                  section={section}
                  action="revoke"
                  id={invite.id}
                >
                  <Button variant="outline">Revoke invitation</Button>
                </TeamForm>
              )}
            </li>
          ))}
        </ul>
      </>
    );

  if (section === "roles" || section === "permissions") {
    const matrix = [
      ...new Set(grants.map((grant) => grant.permission_code)),
    ].sort();
    const template = roles.find((role) => role.id === duplicate);
    return (
      <>
        {section === "roles" && (
          <TeamForm organization={organization} section={section} action="role">
            <h2 className="font-bold">
              {template ? `Duplicate ${template.name}` : "Create custom role"}
            </h2>
            <TextField
              label="Role name"
              name="label"
              required
              value={
                template ? `${template.name} copy`.slice(0, 100) : undefined
              }
            />
            {available.map(({ code }) => (
              <label key={code} className="block text-sm">
                <input
                  type="checkbox"
                  name="grant"
                  value={code}
                  defaultChecked={grants.some(
                    (grant) =>
                      grant.role_id === template?.id &&
                      grant.permission_code === code,
                  )}
                />{" "}
                {code}
              </label>
            ))}
            <Button>Create role</Button>
          </TeamForm>
        )}
        {section === "permissions" && (
          <div className="overflow-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr>
                  <th className="p-2">Permission</th>
                  {roles.map((role) => (
                    <th key={role.id} className="p-2">
                      {role.name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {matrix.map((code) => (
                  <tr key={code} className="border-t border-border">
                    <th className="p-2 font-medium">{code}</th>
                    {roles.map((role) => (
                      <td key={role.id} className="p-2">
                        {grants.some(
                          (g) =>
                            g.role_id === role.id && g.permission_code === code,
                        )
                          ? "Granted"
                          : "—"}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {section === "roles" &&
          roles.map((role) => (
            <details
              key={role.id}
              className="rounded border border-border bg-white p-3"
            >
              <summary className="cursor-pointer font-semibold">
                {role.name}
                {role.protected ? " · system role" : ""}
              </summary>
              <a
                className="mt-2 inline-block text-sm text-primary underline"
                href={`?organization=${organization}&duplicate=${role.id}`}
              >
                Duplicate role
              </a>
              {!role.protected && (
                <TeamForm
                  organization={organization}
                  section={section}
                  action="role"
                  id={role.id}
                >
                  <TextField
                    label="Role name"
                    name="label"
                    required
                    value={role.name}
                  />
                  {available.map(({ code }) => (
                    <label key={code} className="block text-sm">
                      <input
                        type="checkbox"
                        name="grant"
                        value={code}
                        defaultChecked={grants.some(
                          (g) =>
                            g.role_id === role.id && g.permission_code === code,
                        )}
                      />{" "}
                      {code}
                    </label>
                  ))}
                  <Button>Save role</Button>
                </TeamForm>
              )}
            </details>
          ))}
      </>
    );
  }

  const shown = members.filter(
    (member) =>
      (section === "staff" || member.role_id === doctorRole?.id) &&
      `${member.email} ${member.display_name} ${roleName(member.role_id)} ${member.status}`
        .toLowerCase()
        .includes(search.toLowerCase()),
  );
  return (
    <>
      <form className="flex items-end gap-2">
        <input type="hidden" name="organization" value={organization} />
        <TextField label="Find team members" name="q" value={search} />
        <Button variant="outline">Search</Button>
      </form>
      {!shown.length && (
        <p className="text-sm text-muted-foreground">
          No team members match this view.
        </p>
      )}
      {shown.map((member) => (
        <details
          key={member.user_id}
          className="rounded border border-border bg-white p-3"
        >
          <summary className="cursor-pointer break-all">
            {member.display_name || member.email} · {roleName(member.role_id)} ·{" "}
            {member.status}
          </summary>
          {allowed.some((role) => role.id === member.role_id) && (
            <TeamForm
              organization={organization}
              section={section}
              action="member"
              id={member.user_id}
            >
              <TextField
                label="Display name"
                name="label"
                value={member.display_name}
              />
              <TextField
                label="Specialty or professional information"
                name="specialty"
                value={member.specialty}
              />
              <TextField
                label="Availability"
                name="availability"
                value={member.availability}
                max={300}
              />
              <Select
                name="role"
                label="Team role"
                options={allowed}
                value={member.role_id}
              />
              <Select
                name="branch"
                label="Branch"
                options={branchOptions}
                value={member.branch_id}
                empty="Organization-wide"
              />
              <Select
                name="department"
                label="Department"
                options={departments.filter((department) => department.active)}
                value={member.department_id}
                empty="Unassigned"
              />
              <label className="block text-sm">
                <input
                  type="checkbox"
                  name="active"
                  defaultChecked={member.status === "active"}
                />{" "}
                Active membership
              </label>
              <Button>Save staff profile</Button>
            </TeamForm>
          )}
        </details>
      ))}
    </>
  );
}
