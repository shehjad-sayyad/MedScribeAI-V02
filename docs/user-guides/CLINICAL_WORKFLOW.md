# Synthetic care workflow

Start local Supabase with Auth, Mailpit and Storage enabled. Prepare a verified platform operator with TOTP, a verified clinic owner, and synthetic staff and patient accounts. The [Clinic Admin guide](CLINIC_ADMIN.md) covers approvals and invitations.

1. Approve the clinic, create an active branch, and invite one doctor and one receptionist to that branch. Each staff member accepts in their verified account workspace.
2. As receptionist, open **Reception desk**. Register the patient's synthetic, verified account email. The patient can then see the associated clinic in **Patient portal**.
3. Add availability from **Reception desk** or **Clinical workstation**. The slot editor expects UTC. Appointments display the clinic timezone. Book for the patient at the desk or book through the patient portal.
4. Open **Visit intake** in the patient portal, complete the static questionnaire and confirm consent. Attach a synthetic PDF or image before consultation if needed.
5. At reception, check in the patient and use the queue token to call them. The doctor opens the assigned encounter from the queue, sees intake and starts consultation.
6. The doctor documents SOAP fields manually, enters optional prescription details, saves a draft, submits it for review, approves it and explicitly releases it. An amendment creates a new version. **Open printable record** uses browser print or Save as PDF.
7. When appropriate, the doctor confirms consent, records locally in a WebM-capable browser, reviews the clip, and saves or discards it. Audio stays private to the assigned doctor. The browser needs microphone permission and localhost or HTTPS.
8. The patient reloads **Released records** and sees the released SOAP and prescription. **Notifications** shows the release event and supports marking it read. The clinic dashboard and audit reflect authorized activity.

This is a synthetic academic workflow. The editor stores up to five manual prescription entries per record version. A verified account can request a transfer through **Patient account links**, and the intended verified account must accept within 30 minutes. Independent clinician co-signature is outside this implementation.
