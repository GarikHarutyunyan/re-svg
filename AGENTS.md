# Re Svg contributor instructions

Read [CODE_GUIDELINES.md](CODE_GUIDELINES.md) before changing code. Apply its unit-test requirements when adding or changing utilities.

## Code clarity

- Use descriptive names and straightforward control flow first. Comment every part whose purpose or behavior is still unclear at first glance. Explain the reason, constraint or edge case beside the relevant code. Skip comments that only repeat what clear names and code already say.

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

Choose the product, scope and version during roadmap discussion. Branch from `master` using `release/vX.Y.Z` or `release/vX.Y.Z-rc.N` for npm and `release/vscode-vX.Y.Z` for VS Code. Keep one active branch for the next planned release. An urgent production patch may have a concurrent release branch as described below.

## Developing features and fixes

- Give each pull request a descriptive title in plain language that states what changes. Use the same descriptive name in plans, status updates and documentation. Do not use letter labels, initials, abbreviations or internal task codes as pull request names. Use GitHub numbers for links and preserve official product names.

- Start each feature from its target release branch. Name its branch `feature/<short-name>`, using lowercase words separated by hyphens.
- Start each independent bugfix from its target release branch. Name its branch `branch/<short-bug-name>`, using lowercase words separated by hyphens.
- A fix specific to an ongoing feature may be a commit on that feature branch until its PR merges. After that merge, give the fix its own bugfix branch and PR, even if the feature has yet to ship.
- Open a PR from every feature or independent bugfix branch to the release branch that will ship it. Squash-merge those PRs. If work moves to a later release, target its release branch and review the resulting diff before merging.

## Versioning

Version npm and VS Code independently. For an npm release candidate, append `-rc.N` to the target version, starting with `-rc.1` and incrementing N for each new candidate. Keep the suffix in both root manifests, the release branch, release notes and annotated tag. Publish candidates under npm `next` as GitHub prereleases. Reserve npm `latest` for stable releases.

For VS Code, use numeric versions even for Marketplace pre-releases. Select the channel when packaging. Keep the extension version, lockfile and changelog in `extensions/vscode/`. Leave the root npm version and release notes unchanged for extension-only releases.

Use three numeric components, `X.Y.Z`, for major, minor, and patch. Before 1.0, increment the patch for fixes and the minor for new features or breaking API changes. From 1.0 onward, increment the major for breaking changes, the minor for backward-compatible features, and the patch for backward-compatible fixes. Choose the highest increment required by the release and reset lower components to zero.

## Shipping a release

1. Open a PR from the release branch to `master`. Set the product version once on the release branch. Verify its manifest and lockfile agree with the branch and intended tag after removing the product prefix.
2. Include user-facing release notes in the release PR. Summarize features and fixes, and call out breaking changes and any required migration steps.
3. Merge the release PR into `master` using a merge commit. Use its exact SHA for the annotated tag. Push only the intended tag, `vX.Y.Z` or `vX.Y.Z-rc.N` for npm and `vscode-vX.Y.Z` for VS Code.
4. Follow [RELEASING.md](RELEASING.md) for the product's publication checks and approval. Before the first extension tag, verify that both tag isolation and the dedicated extension workflow are present on the release commit.

## Urgent production patches

Create a patch release branch from `master`. Branch the bugfix from that patch release branch and submit the fix through its own PR. Ship the patch using the same release process. Then merge `master` back into the ongoing release branch so the next planned release includes the fix.
