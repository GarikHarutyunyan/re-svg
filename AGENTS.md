# Re Svg contributor instructions

Read [CODE_GUIDELINES.md](CODE_GUIDELINES.md) before changing code. Apply its unit-test requirements when adding or changing utilities.

## Before implementation

- During planning and before writing code, evaluate whether the proposed change is necessary, even if it is already in `ROADMAP.md`. Challenge items whose value no longer justifies the work.
- Check whether existing functionality, tools or manual workflows already meet the need.
- Prefer the simplest maintainable solution. Weigh maintenance costs against how often the solution will be used. Avoid unnecessary abstractions, dependencies, scripts, automation and duplicated functionality.
- If a simpler approach meets the goal, explain it and recommend it before implementing the original proposal.
- If implementation appears unnecessary, pause and discuss the recommendation with the user before writing code.
- When the appropriate solution is clear, proceed without unnecessary confirmation.

## During review

- Review necessity and scope alongside correctness.
- Identify code that can be removed, simplified or replaced with existing functionality.
- Report unnecessary complexity as a review finding even when the implementation works correctly.

## Branch and release rules

## Planning a release

Choose the scope and version during roadmap discussion. Create a fresh `release/vX.Y.Z` or `release/vX.Y.Z-rc.N` branch from `master` for each release. Keep one active branch for the next planned release. An urgent production patch may have a concurrent release branch as described below.

## Developing features and fixes

- Start each feature from its target release branch. Name its branch `feature/<short-name>`, using lowercase words separated by hyphens.
- Start each independent bugfix from its target release branch. Name its branch `branch/<short-bug-name>`, using lowercase words separated by hyphens.
- A fix specific to an ongoing feature may be a commit on that feature branch until its PR merges. After that merge, give the fix its own bugfix branch and PR, even if the feature has yet to ship.
- Open a PR from every feature or independent bugfix branch to the release branch that will ship it. Squash-merge those PRs. If work moves to a later release, target its release branch and review the resulting diff before merging.

## Versioning

For a release candidate, append `-rc.N` to the target version, starting with `-rc.1` and incrementing N for each new candidate. Keep the suffix in both npm manifests, the release branch, release notes and annotated tag. Publish candidates under npm `next` as GitHub prereleases. Reserve npm `latest` for stable releases.

Use three numeric components, `X.Y.Z`, for major, minor, and patch. Before 1.0, increment the patch for fixes and the minor for new features or breaking API changes. From 1.0 onward, increment the major for breaking changes, the minor for backward-compatible features, and the patch for backward-compatible fixes. Choose the highest increment required by the release and reset lower components to zero.

## Shipping a release

1. Open a PR from the release branch to `master`. Update `package.json` once per release, on the release branch before merge. Verify that its version matches the release branch and intended tag, with the `v` prefix used only in the branch and tag names.
2. Include user-facing release notes in the release PR. Summarize features and fixes, and call out breaking changes and any required migration steps.
3. Merge the release PR into `master` using a merge commit. Immediately create the annotated tag `vX.Y.Z` or `vX.Y.Z-rc.N` on that exact merge commit. Use its commit SHA so a later update to `master` cannot move the tag target.
4. Follow [RELEASING.md](RELEASING.md) to stage the npm release from the tag, get maintainer approval, and finalize the GitHub Release.

## Urgent production patches

Create a patch release branch from `master`. Branch the bugfix from that patch release branch and submit the fix through its own PR. Ship the patch using the same release process. Then merge `master` back into the ongoing release branch so the next planned release includes the fix.
