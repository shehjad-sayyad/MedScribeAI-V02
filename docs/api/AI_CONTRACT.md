# Disabled AI provider boundary

`GET /api/ai/health` returns `{"status":"disabled","configured":false}`. The application configures no provider, credentials, inference route or outbound model destination.

The registry recognizes `clinical-summary` for draft summaries only. A future authorized caller can inject an adapter implementing `generate({model, text}, signal)`. Input is bounded at 20,000 characters, the adapter has a five-second deadline with an abort signal, and its response must contain exactly `{model, draft}`. An adapter is a server-side dependency. Connecting a model requires explicit project approval and a separate review of access control, consent, logs and clinical review.
