# Release process

## Connect npm once

In the re-svg-pack package settings on npm, add a GitHub Actions trusted publisher. Use **GarikHarutyunyan** as the owner, **re-svg** as the repository, and **release.yml** as the workflow filename. Leave the environment blank. Keep the publisher at stage-only access.

## Ship a version

1. Update the version in package.json and package-lock.json together with `npm version --no-git-tag-version <version>` and add a matching top-level heading such as `# v0.4.0` to RELEASE_NOTES.md. Merge the release PR into master and push an annotated tag on that merge commit.
2. In GitHub Actions, check the **Stage and finalize npm releases** run. It verifies the tag, builds the package, checks the packed CLI in a fresh install, attaches the .tgz archive to a draft GitHub Release, and stages that same archive on npm.
3. Open **Staged Packages** in your npm account and approve the matching version with two-factor authentication.
4. In GitHub Actions, open **Stage and finalize npm releases** on master, select **Run workflow**, and enter the tag. This checks the public npm package's integrity against the draft archive and publishes the GitHub Release.

For a tag that is already staged, finish the npm approval before running the finalization step. If finalization runs before the package appears on npm, wait for the public version and rerun the workflow with the same tag.

[npm trusted publishing](https://docs.npmjs.com/trusted-publishers/) · [npm staged publishing](https://docs.npmjs.com/staged-publishing/)