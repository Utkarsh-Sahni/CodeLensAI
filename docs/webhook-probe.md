# Webhook delivery probe

Temporary file used to open a pull request and confirm that CodeLens AI
receives `pull_request` events from GitHub, verifies the HMAC signature, and
persists PullRequest and Review rows.

This branch and its PR are deleted once the check passes.

Probe updated to trigger a synchronize event.
