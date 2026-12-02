# VOTR agents

Product, business, engineering, UX, and the bug agent prepare one Friday release. Friday is the only merge to `main`. That merge publishes GitHub Pages when it touches `web/**`. The unbiased rules in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) and the phases in [docs/ROADMAP.md](docs/ROADMAP.md) bind all of them.

- `.cursor/agents/product-agent.md` picks the next increment. It checks the open Now items first, then the Next item the following election needs. It opens one GitHub issue labeled `scale-product` and stops. It does not edit the app.
- `.cursor/agents/business-agent.md` reads that issue. It comments `Business: go`, `Business: no-go`, or `Business: waiting on Vince`. A go adds the label `scale-go`. It does not set a price, buy a license, or edit the app.
- `.cursor/agents/engineering-agent.md` builds a `scale-go` issue, or a Now or Next item Vince named in the run. It opens one pull request labeled `scale` and `release-pending`. It does not merge.
- `.cursor/agents/ux-agent.md` walks the live web app and opens one pull request labeled `ux` and `release-pending`. It does not wait for `scale-go`. It does not merge. A clean walk sends `UX: none`.
- `.cursor/agents/bug-agent.md` fixes one open issue labeled `bug`. It opens one pull request labeled `bug` and `release-pending`. It does not merge.
- `.cursor/agents/friday-release.md` is the only agent that merges. It bundles the green `release-pending` pull requests that are also labeled `bug`, `scale`, or `ux`, and squash-merges that one Friday pull request into `main`.

A Monday Cursor automation on this repo should use 8:00 AM America/New_York (`0 13 * * 1` while New York is on Eastern Standard Time, `0 12 * * 1` on Eastern Daylight Time) and this prompt:

```
Follow .cursor/agents/product-agent.md. Open one scale-product issue. Do not edit the app.
```

A Tuesday Cursor automation on this repo should use 8:00 AM America/New_York (`0 13 * * 2` while New York is on Eastern Standard Time, `0 12 * * 2` on Eastern Daylight Time) and this prompt:

```
Follow .cursor/agents/business-agent.md. Decide the open scale-product issue. Do not edit the app.
```

A Wednesday Cursor automation on this repo should use 8:00 AM America/New_York (`0 13 * * 3` while New York is on Eastern Standard Time, `0 12 * * 3` on Eastern Daylight Time) and this prompt:

```
Follow .cursor/agents/engineering-agent.md. Build the scale-go issue. Label the pull request release-pending. Do not merge.
```

A Thursday Cursor automation on this repo should use 8:00 AM America/New_York (`0 13 * * 4` while New York is on Eastern Standard Time, `0 12 * * 4` on Eastern Daylight Time) and this prompt:

```
Follow .cursor/agents/ux-agent.md. Audit the live UI and fix one usability issue. Label the pull request release-pending. Do not merge.
```

A Monday-through-Thursday Cursor automation on this repo should use 9:00 AM America/New_York (`0 14 * * 1-4` while New York is on Eastern Standard Time, `0 13 * * 1-4` on Eastern Daylight Time) and this prompt:

```
Follow .cursor/agents/bug-agent.md. Fix one bug. Label the pull request release-pending. Do not merge.
```

A Friday Cursor automation on this repo should use 10:00 AM America/New_York (`0 15 * * 5` while New York is on Eastern Standard Time, `0 14 * * 5` on Eastern Daylight Time) and this prompt:

```
Follow .cursor/agents/friday-release.md. Publish the week's bug, scale, and UX pull requests as one merge. Do not fix bugs.
```

Mail goes to `vincenzojreo@gmail.com`. Product, business, engineering, and the bug agent send nothing when their intake is empty. UX sends `UX: none` when the walk finds nothing. Friday sends `Published: none` when nothing is green.

Any other cloud agent on this repo leaves `main` unmerged and does not start a Later item from the roadmap unless the task itself asks for that.
