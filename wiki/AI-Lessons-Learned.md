# AI Lessons Learned — Cheap Books IE

This page captures what I learned while building, modernizing, and testing **cheap-books-ie** with AI coding tools.

## Key Takeaways

- Iterating with AI on edge cases in scraped/catalog data — such as duplicate listings with incomplete publisher metadata and limited-stock offers — caught subtle filtering bugs early.
- Storing search and sort state in URL query parameters kept the UI stateless and shareable without adding a frontend framework.
- Writing explicit eligibility predicates (price < €1, non-self-published, complete publisher fields) gave AI clear invariants to test against.
- Heuristics need honest labelling: the publisher filter is a guess, so the UI says so (**Show excluded**) instead of presenting exclusions as facts.
- Platform rules are part of the design: Associates eligibility, API rate limits and caching windows shaped the architecture as much as the code did, and a labelled fictional sample shelf kept the app demoable without credentials.

## Workflow Notes

- I keep verification automated (unit tests, linters, or offline checks) so AI-assisted changes are validated objectively rather than by eye.
- I review security-sensitive paths — credentials, proxy headers, serialization, and file I/O — explicitly before publishing a repository.
