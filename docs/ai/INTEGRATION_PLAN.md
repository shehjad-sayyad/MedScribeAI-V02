# Inference integration plan

The current health endpoint reports disabled. The future authenticated server gateway should assign request IDs, validate a versioned request envelope, enforce consent and allocated visit access, allowlist provider destinations, and record only model identifier, version, status, elapsed time and request ID in operational logs. It must never log prompts, files or clinical text.

Bind timeouts and output schemas per adapter. Perform deployment validation with synthetic fixtures and confirmed model versions before enabling network traffic. Inference results remain separate drafts and never approve records, write prescriptions, publish findings or replace clinical judgment. Credential and network configuration require a separate authorization milestone.

### Transcript and speaker handoff

Use the version 1 transcript and entity contract in `src/lib/clinical-language.ts` for future ASR and diarization proposals. A proposal carries original text and an optional start/end range in audio milliseconds. Any speaker label is advisory until the assigned clinician verifies it. The current editor stores clinician-entered elapsed seconds and speaker labels separately with immutable original text and versioned corrections. It does not invoke a provider or write automated proposals into clinical records.
