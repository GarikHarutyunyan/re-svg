# Release process

## Connect npm once

In the re-svg-pack package settings on npm, add a GitHub Actions trusted publisher. Use **GarikHarutyunyan** as the owner, **re-svg** as the repository, and **release.yml** as the workflow filename. Leave the environment blank. Keep the publisher at stage-only access.

## Choose a release channel

- For a candidate such as `1.0.0-rc.1`, use `release/v1.0.0-rc.1`, the notes heading `# v1.0.0-rc.1` and the annotated tag `v1.0.0-rc.1`. Start at 1 and increment for each new candidate without leading zeros. The workflow stages under npm `next` and marks the GitHub release as a prerelease.
- For a stable release such as `1.0.0`, omit the suffix everywhere. The workflow stages under npm `latest` and publishes a regular GitHub release.

## Rehearse the React quickstart

Run `npm run test:react` from the repository root after `npm ci`. Use Node 24, installed Google Chrome and access to the npm registry. To test an existing candidate archive, run `npm run test:react -- ./re-svg-pack-1.0.0-rc.1.tgz`. Without an archive the check packs the current checkout.

The check installs two temporary Vite apps, builds their JSX and TSX wrappers, and checks the default CSS and WOFF2 outputs. Headless Chrome verifies the generated font renders each icon before and after a gallery import. TypeScript must accept both generated names and reject a missing name. CI runs this check on Ubuntu with Node 24.

## Ship a version

1. Update the version in package.json and package-lock.json together with `npm version --no-git-tag-version <version>` and add a matching top-level heading such as `# v0.4.0` to RELEASE_NOTES.md. Merge the release PR into master and push an annotated tag on that merge commit.
2. In GitHub Actions, check the **Stage and finalize npm releases** run. It verifies the tag, builds the package, checks the packed CLI in a fresh install, attaches the .tgz archive to a draft GitHub Release, and stages that same archive on npm.
3. Open **Staged Packages** in your npm account and approve the matching version with two-factor authentication.
4. In GitHub Actions, open **Stage and finalize npm releases** on master, select **Run workflow**, and enter the tag. This checks the public npm package's integrity against the draft archive and publishes the GitHub Release.

After finalizing a candidate, verify that `npm view re-svg-pack dist-tags` shows the candidate under `next` and the previous stable version under `latest`. Check the prerelease label on GitHub.

For a tag that is already staged, finish the npm approval before running the finalization step. If finalization runs before the package appears on npm, wait for the public version and rerun the workflow with the same tag.

[npm trusted publishing](https://docs.npmjs.com/trusted-publishers/) · [npm staged publishing](https://docs.npmjs.com/staged-publishing/)