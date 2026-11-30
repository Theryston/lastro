# GitHub Issues

Track issues and specs in `Theryston/lastro`. Use `gh` from the repository root.

- Publish a spec or ticket with `gh issue create --title "..." --body-file <file>`.
- Fetch a ticket with `gh issue view <number> --json number,title,body,labels,comments`.
- Find open work with `gh issue list --state open`. Filter by `--label` when needed.
- Apply or remove a label with `gh issue edit <number> --add-label <label>`
  or `--remove-label <label>`.
- Link child tickets as GitHub sub-issues and record blockers as native issue
  dependencies. A ticket is unblocked when all its blockers are closed.
- Before closing a ticket, record the outcome with `gh issue comment`,
  then run `gh issue close`.
- For `/wayfinder`, keep the map in an issue labelled `wayfinder:map`.
  Claim the first open child in map order that has no assignee or open blocker.
  Assign it to yourself and record the outcome on the map when it is resolved.

**PRs as a request surface: no.**
