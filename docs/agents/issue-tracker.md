# Issue tracker: Linear (MCP)

Issues and specs for this repo live in Linear under the **`Jeff-Gibson-Monorepo`** team and are accessed through the connected Linear MCP server (`tools.linear.*`).

## Team & Project Selection

- **Linear team**: `Jeff-Gibson-Monorepo`
- **Linear project**: Because applications and features in this monorepo can span multiple workspace directories (`apps/*`, `packages/*`, shared libraries, etc., scoped via Nx tags), directory paths do not map 1:1 to a Linear project.
- **Always ask before creating issues**: Each time you create issues (or when a command/skill needs a target project and the user hasn't explicitly named one in the conversation), list the available projects in `Jeff-Gibson-Monorepo` via `list_projects` and ask the user which Linear project the issue(s) should go under.

## Conventions

- **Create an issue**: Confirm the target Linear project with the user, check `list_issues` to avoid duplicates, then call `save_issue` with `team: "Jeff-Gibson-Monorepo"`, `project`, `title`, and `description`.
- **Read an issue**: Use `get_issue` with the issue identifier (e.g., `LIN-123`) and `includeRelations: true`, followed by `list_comments` with the issue ID to read its discussion thread.
- **List issues**: Use `list_issues` with `team: "Jeff-Gibson-Monorepo"` (and filter by `project`, `status`, `label`, or `query` as appropriate). Follow pagination (`cursor`) when `hasNextPage` is true.
- **Make an issue a sub-issue of a parent**: Pass `parentId: "<parent-issue-id>"` to `save_issue`.
- **Blocking**: Use `save_issue` relation fields (`blocks` / `blockedBy`) or inspect relations via `get_issue` with `includeRelations: true`. A ticket is unblocked when every blocking issue is completed or canceled.
- **Comment on an issue**: Use `save_comment` with `issueId` and `body`.
- **Apply / remove labels**: Use `save_issue` with `addLabels` and `removeLabels` (do not pass `labels` unless intentionally replacing the full label set). If a required label does not exist yet in the team/workspace, create it with `save_issue_label`.
- **Close / resolve**: Post the explanation with `save_comment`, then update the issue's `status` via `save_issue` to the team's completed or canceled status (check `list_issue_statuses` for `Jeff-Gibson-Monorepo` if needed).

## When a skill says "publish to the issue tracker"

Ask the user which Linear project under `Jeff-Gibson-Monorepo` to use (if not already specified), then create the Linear issue with `save_issue`.

## When a skill says "fetch the relevant ticket"

Read the Linear issue using `get_issue` and `list_comments`.

## Wayfinding operations

Used by `/wayfinder`. The **map** is a parent Linear issue with **child** sub-issues as tickets:

- **Map**: A parent Linear issue in the chosen Linear project under `Jeff-Gibson-Monorepo` labelled `wayfinder:map`, holding the Notes / Decisions-so-far / Fog body (`save_issue` with `team: "Jeff-Gibson-Monorepo"`, `project`, and `addLabels: ["wayfinder:map"]`).
- **Child ticket**: A sub-issue linked to the map via `parentId` (`save_issue` with `team: "Jeff-Gibson-Monorepo"`, `project`, `parentId: "<map-id>"`, and label `wayfinder:<type>` where `<type>` is `research`, `prototype`, `grilling`, or `task`).
- **Blocking**: Tracked via Linear issue blocking relations (`blockedBy` / `blocks`).
- **Frontier query**: List the map's open sub-issues (`list_issues` with `parentId: "<map-id>"`) that have no `assignee` and no open blocking issues; the first in map order wins.
- **Claim**: Assign the issue to `"me"` via `save_issue` (`assignee: "me"`).
- **Resolve**: Post the answer with `save_comment`, move the issue status to completed via `save_issue`, and append a context pointer (gist + issue identifier) to the map issue's Decisions-so-far section.
