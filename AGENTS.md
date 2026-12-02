# VOTR agents

Product, business, engineering, and UX are four agents. The first three scale VOTR one increment at a time. UX audits the screens a voter already has. The live app stays the Mecklenburg ballot until an increment says otherwise. The unbiased rules in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) and the phases in [docs/ROADMAP.md](docs/ROADMAP.md) bind all four.

- `.cursor/agents/product-agent.md` picks the next increment. It checks the open Now items first, then the Next item the following election needs. It opens one GitHub issue labeled `scale-product` and stops. It does not edit the app.
- `.cursor/agents/business-agent.md` reads that issue. It comments `Business: go`, `Business: no-go`, or `Business: waiting on Vince`. A go adds the label `scale-go`. It does not set a price, buy a license, or edit the app.
- `.cursor/agents/engineering-agent.md` builds a `scale-go` issue, or a Now or Next item Vince named in the run. It opens one pull request, labels the issue `scale-building`, and stops. It does not merge, and it does not publish GitHub Pages.
- `.cursor/agents/ux-agent.md` walks the live web app, fixes one usability problem, and opens a pull request labeled `ux`. It does not wait for `scale-go`. It does not merge, and it does not restyle the app when the walk finds nothing.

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
Follow .cursor/agents/engineering-agent.md. Build the scale-go issue. Do not merge.
```

A Thursday Cursor automation on this repo should use 8:00 AM America/New_York (`0 13 * * 4` while New York is on Eastern Standard Time, `0 12 * * 4` on Eastern Daylight Time) and this prompt:

```
Follow .cursor/agents/ux-agent.md. Audit the live UI and fix one usability issue. Do not merge.
```

Mail goes to `vincenzojreo@gmail.com`. Product, business, and engineering send nothing when their intake is empty. UX sends `UX: none` when the walk finds nothing.

Any other cloud agent on this repo leaves `main` unmerged and does not start a Later item from the roadmap unless the task itself asks for that.
