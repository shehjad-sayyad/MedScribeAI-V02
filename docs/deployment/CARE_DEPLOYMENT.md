# Clinical workflow deployment prerequisites

For local development, enable Supabase Auth, PostgreSQL, Mailpit and private Storage. Apply all versioned migrations before starting Next.js. Never skip the storage or authorization migrations. Serve the prototype from a secure origin for browser microphone access or use localhost.

A public deployment requires separate authorization, production security review, clinical validation, jurisdiction-specific privacy review, backup and retention design, monitoring and operational support. Keep external AI and paid services disabled in the development environment.
