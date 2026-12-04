# Environment variables

| Name                                   | Purpose                                                                                             |
| -------------------------------------- | --------------------------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_APP_URL`                  | Canonical application origin for metadata and email redirects. Defaults to `http://localhost:3000`. |
| `NEXT_PUBLIC_SUPABASE_URL`             | Local Supabase API URL or dedicated hosted project URL.                                             |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Project publishable key. Requests remain subject to RLS.                                            |

Leave both Supabase variables unset to run only the public website. Supply both together to use accounts and inquiry submission. The prototype has no external AI or transactional email provider.
