# Inference integration plan

The current health endpoint reports disabled. The future authenticated server gateway should assign request IDs, validate a versioned request envelope, enforce consent and allocated visit access, allowlist provider destinations, and record only model identifier, version, status, elapsed time and request ID in operational logs. It must never log prompts, files or clinical text.

Bind timeouts and output schemas per adapter. Perform deployment validation with synthetic fixtures and confirmed model versions before enabling network traffic. Inference results remain separate drafts and never approve records, write prescriptions, publish findings or replace clinical judgment. Credential and network configuration require a separate authorization milestone.
