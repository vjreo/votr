# VOTR agents

Product, business, and engineering are three agents. They scale VOTR one increment at a time. The live app stays the Mecklenburg ballot until an increment says otherwise. The unbiased rules in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) and the phases in [docs/ROADMAP.md](docs/ROADMAP.md) bind all three.

- `.cursor/agents/product-agent.md` picks the next increment. It checks the open Now items first, then the Next item the following election needs. It opens one GitHub issue labeled `scale-product` and stops. It does not edit the app.
- `.cursor/agents/business-agent.md` reads that issue. It comments `Business: go`, `Business: no-go`, or `Business: waiting on Vince`. A go adds the label `scale-go`. It does not set a price, buy a license, or edit the app.
- `.cursor/agents/engineering-agent.md` builds a `scale-go` issue, or a Now or Next item Vince named in the run. It opens one pull request, labels the issue `scale-building`, and stops. It does not merge, and it does not publish GitHub Pages.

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

Mail goes to `vincenzojreo@gmail.com`. A week with nothing new sends nothing: each agent stops when its intake is empty.

Any other cloud agent on this repo leaves `main` unmerged and does not start a Later item from the roadmap unless the task itself asks for that.
