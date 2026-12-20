# Release process

## Choose the product before tagging

| Product | Branch example | Annotated tag | Version and notes |
| --- | --- | --- | --- |
| npm stable | `release/v1.1.0` | `v1.1.0` | Root manifests and `RELEASE_NOTES.md` |
| npm candidate | `release/v1.1.0-rc.1` | `v1.1.0-rc.1` | Root manifests and `RELEASE_NOTES.md` |
| VS Code | `release/vscode-v0.1.0` | `vscode-v0.1.0` | Manifests and changelog under `extensions/vscode/` |

Merge the release PR into `master` with a merge commit. Fetch `origin/master` and use the merge SHA recorded on that PR. Check the product version and workflows at that SHA before pushing a tag. For example, for an npm stable release, replace `MERGE_SHA` with the actual commit and use the agreed version throughout.

```sh
git fetch origin master &&
git merge-base --is-ancestor MERGE_SHA origin/master &&
git tag -a v1.1.0 MERGE_SHA -m "Release re-svg-pack 1.1.0" &&
git push --no-follow-tags origin refs/tags/v1.1.0
```

Stop if the ancestry check fails. Push only the selected tag. Creating a local tag alone does not start Actions. The [npm workflow](.github/workflows/release.yml) accepts numeric npm stable and RC tag pushes. Its [release verifier](.github/scripts/release-notes.ts) also checks exact syntax, package name, version and release notes before staging or finalizing. Use manual finalization only for npm.

## npm

### Connect npm once

In the re-svg-pack package settings on npm, add a GitHub Actions trusted publisher. Use **GarikHarutyunyan** as the owner, **re-svg** as the repository, and **release.yml** as the workflow filename. Leave the environment blank. Keep the publisher at stage-only access.

### Choose a release channel

- For a candidate such as `1.0.0-rc.1`, use `release/v1.0.0-rc.1`, the notes heading `# v1.0.0-rc.1` and the annotated tag `v1.0.0-rc.1`. Start at 1 and increment for each new candidate without leading zeros. The workflow stages under npm `next` and marks the GitHub release as a prerelease.
- For a stable release such as `1.0.0`, omit the suffix everywhere. The workflow stages under npm `latest` and publishes a regular GitHub release.

### Ship a version

1. Update the version in package.json and package-lock.json together with `npm version --no-git-tag-version <version>` and add a matching top-level heading such as `# v0.4.0` to RELEASE_NOTES.md. Merge the release PR into master and push an annotated tag on that merge commit.
2. In GitHub Actions, check the **Stage and finalize npm releases** run. It verifies the tag, builds the package, checks the packed CLI in a fresh install, attaches the .tgz archive to a draft GitHub Release, and stages that same archive on npm.
3. Open **Staged Packages** in your npm account and approve the matching version with two-factor authentication.
4. In GitHub Actions, open **Stage and finalize npm releases** on master, select **Run workflow**, and enter the tag. This checks the public npm package's integrity against the draft archive and publishes the GitHub Release.

After finalizing a candidate, verify that `npm view re-svg-pack dist-tags` shows the candidate under `next` and the previous stable version under `latest`. Check the prerelease label on GitHub.

For a tag that is already staged, finish the npm approval before running the finalization step. If finalization runs before the package appears on npm, wait for the public version and rerun the workflow with the same tag.

[npm trusted publishing](https://docs.npmjs.com/trusted-publishers/) · [npm staged publishing](https://docs.npmjs.com/staged-publishing/)

## VS Code

The [preview workflow](.github/workflows/release-vscode.yml) stages a VSIX for review. Publication is manual. Before tagging, confirm access to [Marketplace publisher management](https://marketplace.visualstudio.com/manage) for `garikharutyunyan`. The extension ID is `garikharutyunyan.re-svg`.

1. Update the extension manifests and changelog. Leave the root npm version unchanged. Use the [Marketplace pre-release channel](https://code.visualstudio.com/api/working-with-extensions/publishing-extension#prerelease-extensions) for the planned 0.1.0 through 0.4.0 previews. Each upload needs a distinct numeric version. Reserve 1.0.0 for stable after compatibility and cross-editor sign-off.
2. Verify the release commit contains both workflows. Only the extension workflow should match `vscode-v0.1.0`. Use the tagging procedure above with `vscode-v0.1.0` in both commands and an extension-specific message. Never use the bare npm tag `v0.1.0` for the extension.
3. The preview workflow verifies the annotated tag, merge commit on `master`, extension version and lockfile. It runs tests, builds the extension and packages it with `vsce package --pre-release`. A separate job attaches the VSIX to a draft GitHub prerelease.
4. Install the draft VSIX in a clean profile. Check search, keyboard navigation, copy, manual refresh, error recovery and workspace isolation against a sample generated with npm 1.0.0. After maintainer approval, upload that same VSIX through the [Marketplace publisher portal](https://marketplace.visualstudio.com/manage). Verify the pre-release listing before publishing the GitHub prerelease. Keep it out of the Latest slot. No Marketplace token is needed in GitHub for manual upload.

### Rehearse the preview locally

From the repository root with Node 24 and both sets of dependencies installed, run the following command. This builds a local VSIX without creating a tag or uploading anything.

```sh
npm run package:vscode
```

Use an isolated user data directory and extensions directory for installation. For example, in PowerShell from the repository root:

```powershell
$testRoot = Join-Path ([System.IO.Path]::GetTempPath()) ([guid]::NewGuid().ToString())
$profileArgs = @('--user-data-dir', "$testRoot/user", '--extensions-dir', "$testRoot/extensions")
code @profileArgs --install-extension ./extensions/vscode/dist/re-svg-preview.vsix
code @profileArgs --list-extensions --show-versions
code @profileArgs --new-window ./playground/sample
```

Use a prepared sample with generated assets. Confirm the only installed extension is `garikharutyunyan.re-svg` at the expected version. Run **Re Svg: Open Icon Gallery** and follow the checks above.
