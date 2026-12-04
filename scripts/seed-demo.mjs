import { execFileSync } from "node:child_process";

if (
  process.env.NODE_ENV === "production" ||
  process.env.MEDSCRIBE_LOCAL_DEMO !== "true"
) {
  throw new Error(
    "Demo seeding requires MEDSCRIBE_LOCAL_DEMO=true outside production.",
  );
}

const container = "supabase_db_medscribeai-v02";
const runtime = execFileSync(
  "docker",
  ["inspect", "-f", "{{.State.Running}}", container],
  { encoding: "utf8" },
).trim();
if (runtime !== "true")
  throw new Error("Start the named local Supabase project first.");
const hostedDocker = process.env.DOCKER_HOST || process.env.DOCKER_CONTEXT;
if (
  hostedDocker ||
  execFileSync("docker", ["context", "show"], { encoding: "utf8" }).trim() !==
    "default"
) {
  throw new Error("Demo seeding requires the default local Docker context.");
}
const config = JSON.parse(
  execFileSync("pnpm", ["exec", "supabase", "status", "-o", "json"], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
  }),
);
const api = new URL(config.API_URL);
if (
  !["127.0.0.1", "localhost"].includes(api.hostname) ||
  api.port !== "54321" ||
  api.protocol !== "http:"
) {
  throw new Error(
    "Demo seeding is restricted to local Supabase on port 54321.",
  );
}
const key = config.SERVICE_ROLE_KEY || config.SECRET_KEY;
if (!key) throw new Error("Local Supabase did not report a server credential.");

const password = process.env.MEDSCRIBE_DEMO_PASSWORD;
if (!password || password.length < 16 || password.length > 72)
  throw new Error(
    "Set a disposable MEDSCRIBE_DEMO_PASSWORD of 16–72 characters.",
  );
const accounts = ["platform", "clinic", "doctor", "reception", "patient"];
const headers = {
  apikey: key,
  Authorization: `Bearer ${key}`,
  "Content-Type": "application/json",
};
const ids = {};
for (const account of accounts) {
  const email = `demo-${account}@medscribe.example.test`;
  const response = await fetch(new URL("/auth/v1/admin/users", api), {
    method: "POST",
    headers,
    body: JSON.stringify({
      email,
      password,
      email_confirm: true,
      app_metadata: { local_demo: true },
    }),
  });
  if (response.ok) {
    ids[account] = (await response.json()).id;
  } else {
    if (![409, 422].includes(response.status))
      throw new Error(`Could not seed ${account} (${response.status}).`);
    const accountId = execFileSync(
      "docker",
      [
        "exec",
        container,
        "psql",
        "-XAt",
        "-U",
        "postgres",
        "-c",
        `select id from auth.users where email='${email}' and raw_app_meta_data->>'local_demo'='true'`,
      ],
      { encoding: "utf8" },
    ).trim();
    if (!accountId)
      throw new Error(
        `The ${account} address already belongs to a different account.`,
      );
    ids[account] = accountId;
  }
  if (!/^[0-9a-f-]{36}$/i.test(ids[account]))
    throw new Error("Invalid Auth account identifier.");
}
execFileSync(
  "docker",
  [
    "exec",
    "-i",
    container,
    "psql",
    "-X",
    "-U",
    "postgres",
    "-v",
    "ON_ERROR_STOP=1",
  ],
  {
    input: `begin;
  insert into public.platform_operators(user_id) values ('${ids.platform}') on conflict do nothing;
  insert into public.organizations(id,name) values ('de000000-0000-4000-8000-000000000001','MedScribe Synthetic Clinic') on conflict do nothing;
  insert into public.clinic_branches(id,organization_id,name) values ('de000000-0000-4000-8000-000000000002','de000000-0000-4000-8000-000000000001','Demo Main Branch') on conflict do nothing;
  insert into public.organization_roles(organization_id,name,protected)
    select 'de000000-0000-4000-8000-000000000001',role,true from (values ('CLINIC_ADMIN'),('DOCTOR'),('RECEPTIONIST')) r(role) on conflict do nothing;
  insert into public.organization_role_permissions(organization_id,role_id,permission_code)
    select organization_id,id,p.code from public.organization_roles cross join public.permissions p
    where organization_id='de000000-0000-4000-8000-000000000001' and name='CLINIC_ADMIN'
    and p.code in ('organization.settings.manage','organization.members.manage','organization.roles.manage','analytics.read')
    on conflict do nothing;
  insert into public.organization_memberships(organization_id,user_id,role_id,branch_id,display_name)
    select r.organization_id,a.user_id,r.id,a.branch_id,a.display_name
    from public.organization_roles r join (values
      ('CLINIC_ADMIN','${ids.clinic}'::uuid,null::uuid,'Demo Clinic Administrator'),
      ('DOCTOR','${ids.doctor}'::uuid,'de000000-0000-4000-8000-000000000002'::uuid,'Demo Doctor'),
      ('RECEPTIONIST','${ids.reception}'::uuid,'de000000-0000-4000-8000-000000000002'::uuid,'Demo Receptionist')
    ) a(role,user_id,branch_id,display_name) on r.name=a.role where r.organization_id='de000000-0000-4000-8000-000000000001'
    on conflict do nothing;
  insert into public.care_patients(organization_id,branch_id,name,email)
    values ('de000000-0000-4000-8000-000000000001','de000000-0000-4000-8000-000000000002','Demo Patient','demo-patient@medscribe.example.test') on conflict do nothing;
  insert into public.care_slots(id,organization_id,branch_id,doctor_id,starts_at,ends_at)
    values
      ('de000000-0000-4000-8000-000000000003','de000000-0000-4000-8000-000000000001','de000000-0000-4000-8000-000000000002','${ids.doctor}',date_trunc('hour',now()),date_trunc('hour',now())+interval '30 minutes'),
      ('de000000-0000-4000-8000-000000000004','de000000-0000-4000-8000-000000000001','de000000-0000-4000-8000-000000000002','${ids.doctor}',date_trunc('hour',now())+interval '1 day',date_trunc('hour',now())+interval '1 day 30 minutes')
    on conflict (id) do nothing;
  insert into public.care_appointments(id,organization_id,patient_id,slot_id,status,checked_in_at)
    select 'de000000-0000-4000-8000-000000000005',p.organization_id,p.id,
      'de000000-0000-4000-8000-000000000003','waiting',now()
    from public.care_patients p where p.organization_id='de000000-0000-4000-8000-000000000001' and p.email='demo-patient@medscribe.example.test'
    on conflict (id) do nothing;
  insert into public.clinic_departments(id,organization_id,branch_id,name)
    values('de000000-0000-4000-8000-000000000006','de000000-0000-4000-8000-000000000001',
    'de000000-0000-4000-8000-000000000002','Synthetic clinic operations') on conflict do nothing;
  insert into public.care_slots(id,organization_id,branch_id,doctor_id,starts_at,ends_at)
    values
      ('de000000-0000-4000-8000-000000000007','de000000-0000-4000-8000-000000000001','de000000-0000-4000-8000-000000000002','${ids.doctor}',now()-interval '2 days',now()-interval '2 days'+interval '30 minutes'),
      ('de000000-0000-4000-8000-000000000008','de000000-0000-4000-8000-000000000001','de000000-0000-4000-8000-000000000002','${ids.doctor}',date_trunc('hour',now())-interval '1 hour',date_trunc('hour',now())-interval '30 minutes')
    on conflict(id) do nothing;
  insert into public.care_appointments(id,organization_id,patient_id,slot_id,status,checked_in_at)
    select v.visit,p.organization_id,p.id,v.slot,v.status,v.arrival from public.care_patients p cross join (values
      ('de000000-0000-4000-8000-000000000009'::uuid,'de000000-0000-4000-8000-000000000007'::uuid,'completed',now()-interval '2 days'),
      ('de000000-0000-4000-8000-000000000010'::uuid,'de000000-0000-4000-8000-000000000008'::uuid,'in_consultation',now()-interval '1 hour')
    ) v(visit,slot,status,arrival)
    where p.organization_id='de000000-0000-4000-8000-000000000001' and p.email='demo-patient@medscribe.example.test'
    on conflict(id) do nothing;
  insert into public.care_intake(visit_id,complaint,symptoms,duration,severity,medications,allergies,history)
    values('de000000-0000-4000-8000-000000000010','Synthetic intake example','Synthetic symptoms for UI testing','Synthetic duration',2,'','','')
    on conflict(visit_id) do nothing;
  insert into public.care_records(visit_id,version,status,author_id,reviewer_id,approver_id,subjective,objective,assessment,plan,
    transcript,medication,dosage,frequency,duration,instructions,approved_at,released_at)
    values('de000000-0000-4000-8000-000000000009',1,'released','${ids.doctor}','${ids.doctor}','${ids.doctor}',
      'Synthetic released example','Synthetic observation fixture','Synthetic assessment fixture','Synthetic plan fixture',
      '','','','','','',now()-interval '2 days',now()-interval '2 days')
    on conflict(visit_id,version) do nothing;
  commit;`,
    stdio: ["pipe", "ignore", "inherit"],
  },
);
console.log("Five disposable local demo accounts are ready.");
