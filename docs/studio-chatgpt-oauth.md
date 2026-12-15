# Local Studio with Sign in with ChatGPT

This is the normal Studio app running on your own computer. It uses OpenAI’s [local OAuth preview](https://developers.openai.com/siwc/token-sharing-open-source) for eligible ChatGPT accounts, not the OpenRouter key and not a token borrowed from Dot or Codex. Keep the local launcher on your own computer. The existing public Studio site and its OpenRouter model setup are unchanged.

## First run

1. In a fresh checkout of Master-Developer on your computer, run `node scripts/studio-local-server.mjs` (Node.js 22 or later). Leave the terminal open.
2. Open `http://127.0.0.1:43181/` in a browser **on that computer**. Under **Optional model setup**, choose **Continue with ChatGPT**. Approve Studio’s access on the OpenAI sign-in page; never paste a token or key into Studio or a chat.
3. It returns you to Studio. A connection is not proof of model eligibility. Use a synthetic fixture-plate example first to verify that evidence and a stage draft actually use GPT‑6.2 Sol. When eligible, normal Studio text steps use it automatically. CAD and drawing generation are still deterministic. Plan limits and workspace policy apply.

Studio keeps the OAuth grant in the OS user’s private profile, not in the workspace or browser storage. Relaunch on the same port to reopen the same browser workspace. To move a project from the public website, use Studio’s workspace export and restore it locally; the two sites do not share storage. Run only one local Studio instance. For a stuck lock after an abnormal shutdown, first confirm the local runtime is no longer running.

Select **Disconnect ChatGPT** to remove the local renewable credentials and attempt revocation. If remote revocation isn’t confirmed, use [ChatGPT Settings → Usage](https://chatgpt.com/#settings/usage). Authorization can expire or be revoked and may require reconnection.

## What this does not do

It does not add model calls to the public website, make a hosted Dot or Codex browser inherit its signed-in credentials, or expose a network-accessible inference service. It does not fall back to another model/provider if Sol is unavailable. [The OAuth preview](https://developers.openai.com/siwc/token-sharing-open-source/preview-limitations) does not support image generation; the local build leaves separate image-model controls off. Studio sends selected brief and evidence excerpts only when an enabled workflow uses the model, not the complete project backup.

The local setup tests use simulated OpenAI responses to verify OAuth state/PKCE, ID-token claims, plan consent, refresh, revocation, model identity, and rejection of foreign origins. Account-specific consent and the first real Sol response must still be verified.
