# OpenAI session testing in Dot or Codex

Studio has a local, agent-driven test path. Ask the active Dot or Codex session to run a **Studio model test**. That session supplies the OpenAI model responses through a JSON handoff, instead of asking Studio to call OpenRouter. This is not a public model endpoint, a background worker, an OpenAI API integration, or a means of lending the website your ChatGPT credentials.

In Studio, open **Optional model setup → Test with Dot or Codex**. Download or copy the synthetic request, send it to your active session, then paste or open the reply and select **Verify reply**. Download the receipt if you want a record. The browser and CLI use the same validators. The page never connects to a model or reads the current workspace.

## Command line

1. Run `node scripts/studio-agent-test.mjs request > request.json`.
2. Read the request in the active Dot or Codex session. Use each task’s system guidance, prompt and schema to draft an output. Save JSON containing the original `format` and `requestId`, `host` set to `dot` or `codex`, and an `outputs` object keyed by every task ID. Each value is a JSON object matching that task’s schema. Do not copy a canned unit-test answer and call it a live model test.
3. Run `node scripts/studio-agent-test.mjs verify reply.json`. The receipt shows which outputs the real Studio evidence and stage validators accepted. Exit status 2 means one or more drafts were not accepted; status 1 means the handoff could not be read or did not match the requested format.

The fixture is built into the test: a non-load-bearing desktop plate. The script does not accept a production brief, read keys, make network calls or alter a saved project. It checks seven advisory model tasks, not unattended orchestration or physical qualification. The host field identifies how the test was run as reported by the operator, not a security credential or an independently attested model ID.

Normal website use is unchanged: OpenRouter remains optional and separately configured, and the supported keyless deterministic workflows still work.
