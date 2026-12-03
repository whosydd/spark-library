## Agent skills

### Issue tracker

Issues and specs are tracked in GitHub Issues via the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

Use `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, and `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context domain docs use root `GLOSSARY.md` and `docs/adr/`. See `docs/agents/domain.md`.

### Design system

Follow the Spark Library adaptation in `DESIGN.md` for UI direction. Use `src/figma-tokens.css` for the Figma color palette and pastel category accents.

## Pull requests

### Closeout

A merge is the start of closeout, not the end of the work. After any PR merges — squash-merged from `gh pr merge` or merged on GitHub — and whenever the user hands over a PR number to "close out", run `docs/agents/pr-closeout.md`: merge gate, issue closeout, queue-label cleanup, head-branch deletion, verification. Do it without being asked; report anything you could not finish.
