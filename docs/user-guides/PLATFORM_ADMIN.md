# Platform onboarding administration

Public registration creates an account with no privileged role. To bootstrap the first platform operator, have an authorized database administrator identify the verified operator's account UUID in Supabase Auth. In the intended project, add that UUID to `public.platform_operators` using privileged database access. Review the project and identity before making the grant.

After signing in, open **Account security** and enroll or verify your authenticator. Open **Platform onboarding** from the account workspace. Choose **Approve** or **Decline** and confirm. Approval creates the organization, assigns the applicant the initial clinic administrator role, and stores the decision in the audit table. Declining records the decision without creating an organization.

The database checks operator membership and MFA for every privileged review. Removing the operator's database membership revokes review access on subsequent requests.

The platform dashboard shows real organization and pending request counts. From **Organizations**, open an organization to suspend or reactivate it. Suspension removes effective tenant access for members. **Audit log** lists recent onboarding decisions and status changes.

Under **Plans**, enter a stable plan code, name, branch limit and staff limit. Use **Subscriptions** to assign a plan or trial to an organization. The assignment is administrative data. Enforcement of plan limits belongs to the remaining clinic modules. Plan and assignment changes appear in **Audit log**.
