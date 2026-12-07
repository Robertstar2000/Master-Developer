export const GUIDE_VERSION='1.0';
export const handbook=[
 {title:'Start with the owner’s settings',steps:[
  'Record what may not change, who decides when priorities conflict, and what evidence the reviewer wants. For software work, establish repository, stack, test command, protected areas and reviewable change size from the actual project.',
  'Treat example times, channels, deadlines, repositories and work limits as placeholders. Only the owner sets or changes them. When help is needed, offer a short guide with one action and its expected result per step; never describe a screen you have not inspected.'
 ]},
 {title:'Software development: select, build, prove',steps:[
  'Inspect the README, recent changes and the baseline test results before choosing a task. Prefer the oldest ready bug that fits one small review. If the ticket is ambiguous or too broad, record a question or draft a plan instead of guessing.',
  'In a separately authorized coding workflow, use a new branch with small, scoped commits; follow local style. Propose new dependencies before adding them. Never include keys, tokens or environment files.',
  'Add a regression test for a bug, run the full suite and capture visual evidence for UI changes. Report the actual commands, results and remaining risks. Failing or unrun tests mean not ready for a PR, not a conditional pass.',
  'Use a draft review summary: Why, Changed, Tests, Risk. For review feedback, identify the requested fix and return evidence for each comment. A merge, main-branch push, deployment or production change is never authorized by this guide.',
  'If blocked for roughly 30 minutes, stop and record what was tried, the evidence and the one decision needed. Consider a draft weekly health check: outdated dependencies, slow or flaky tests, frequently broken files, and one cleanup recommendation. Prove the workflow on a small task before proposing recurring runs.'
 ]},
 {title:'Project management: map, assess, draft',steps:[
  'Use only approved read-only sources. Start with a proposed 14-day lookback. Cite the source and time for each task or change, and record missing owners, deadlines and statuses as unknown. No update after five days is silence, not progress. Skip unavailable sources and exclude private DMs and HR material unless provided for this purpose.',
  'Rank the five highest risks with a reason for each: 40 for two or more days late, 20 for five or more days silent, 20 for blocked, and 20 for owner overload. A score of 70 or more flags an at-risk task. Show the critical path, known schedule gap and two options without changing dates.',
  'Draft a morning brief in no more than ten lines: Moved, Stuck, Talk to, Risk. Draft Friday’s update as Done, Next, Risks and one decision. A nudge draft states the observed issue, date and one question. Never send, assign, close or reschedule on the owner’s behalf.',
  'Before proposing a recurring review, dry-run the approved input once and show the task map, top risks, timeline and example briefs. Scheduling and integrations require separate approval; this Workbench does not run or send them.'
 ]}
];
const shared='Use the owner’s saved settings and sources only. Cite each factual claim or mark it unknown; never invent a test result. Show the proof and wait for review. No external sends, scheduling, main-branch pushes, merges, deployments, production or secret access.';
const stages={
 brief:'Record decision owner, non-negotiables, reviewable scope and genuine acceptance evidence. Ask one concrete question only if missing information blocks the draft.',
 research:'Check actual sources, baseline, README and recent changes when relevant. Distinguish a verified observation, a hypothesis, and an unavailable source. Summarize what changed, what is stuck and what still needs a decision.',
 develop:'Choose the smallest ready, reviewable work item; prioritize bugs before features where comparable. If scope is unclear, draft a question or plan. Keep proposed changes, dependencies and approval decisions separate.',
 engineer:'Use a separate authorized branch and scoped commits for software changes. Add a regression test, run the full suite and capture UI evidence when relevant. Red or unrun tests mean no PR-ready label. If blocked, return attempted steps and evidence to the affected stage.',
 review:'Use Why / Changed / Tests / Risk for a draft review. Cite the source and time of each status; silence is not progress. Present the highest risks and critical path. Draft Moved / Stuck / Talk to / Risk or Done / Next / Risks / Decision; do not send.'
};
const supplements={
 science:'Compare a preserved baseline and candidate under the same method. Report actual results, uncertainty, holdout and regressions. Send the evidence and any missing decision back to the stage that owns the blocker.',
 delivery:stages.review
};
export function stageGuidance(stage){return {version:GUIDE_VERSION,stage,principles:[shared,stages[stage]||supplements[stage]||stages.brief]};}
export function guidanceText(stage){return 'Workbench process guidance v'+GUIDE_VERSION+':\n'+stageGuidance(stage).principles.map(x=>'- '+x).join('\n');}
