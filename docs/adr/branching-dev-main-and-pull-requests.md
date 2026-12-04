# ADR: `dev` as the integration branch, `main` for stable releases only

- Status: Accepted
- Date: 2026-12-04

## Context

Five team members worked in parallel on separate modules (village core, geography and the external API, population, history and heritage, security). Contribution habits differed: some members opened Pull Requests, others pushed to personal branches. We needed a way to keep a stable branch that always builds, passes its tests and can be graded or demonstrated at any moment, without blocking anyone's work.

Observed history: PRs #1 to #4 were opened against `dev`; the personal branches of the other members were integrated by the maintainer when `dev` was released to `main` in PR #5.

## Decision

- **`main` holds stable, verified releases only.** Nobody pushes to it directly. It changes only through a Pull Request from `dev`.
- **`dev` is the integration branch.** Feature and personal branches merge into `dev` through Pull Requests, and the maintainer reviews and merges them.
- **Release gate:** before `dev` is merged into `main`, the maintainer runs the type check, the unit tests, the integration tests on a disposable PostgreSQL database, and a clean-clone Docker start with a manual pass over every role (anonymous, VIEWER, EDITOR, ADMIN). The result is recorded in the PR description.
- **Merge style:** merge commits (not squash), so each member's individual commits stay visible in the history.

## Consequences

- `main` stayed buildable and tested throughout the project; unfinished or untested work could not break it.
- Integration problems surface on `dev`, where they are cheap to fix. The late integration pass found and fixed real defects (missing route protection, unprovisioned administrator, CORS policy).
- The maintainer is a single reviewer, which is a bottleneck and a single point of failure.
- Members who did not open PRs bypassed per-change review; their work was reviewed only at integration time. The branching rule does not enforce PRs by itself.
- Commit authorship follows each member's local Git identity, so a member who uses two e-mail addresses appears under two names. Adding the second address to the GitHub account fixes the attribution without rewriting history.

## Alternatives considered

- **Everyone merges into `main` directly:** fastest, but one bad push breaks the only stable branch. Rejected.
- **Feature branches straight into `main`, no `dev`:** simpler, but every PR would need the full release gate. Rejected as too heavy for a five-person team.
- **Squash merges:** produce a tidier history but hide who wrote what. Rejected so that individual contributions remain traceable.
- **Branch protection requiring two approvals:** ideal in a larger team. With five students and one reviewer it would have blocked progress. It remains a recommended hardening step.
