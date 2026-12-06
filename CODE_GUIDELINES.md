# Code guidelines

This is a living document for Re Svg. Add project-wide coding decisions here so contributors and coding assistants can apply them consistently.

## TypeScript

- Write repository source, tests, and tooling scripts in TypeScript with a .ts extension. Use the existing compiler to run developer tooling on supported Node versions.
- Keep compiled tests and tooling in the ignored dist/test-runtime directory. Commit the TypeScript source.

## Unit tests

- Every utility function added or changed must have unit tests in the same PR. Cover its normal behavior, relevant edge cases, and any error paths it handles.
- Test internal helpers through their observable behavior when they are part of a larger utility. Keep implementation details private where possible.
- Use Node's built-in test runner and assertions. Place tests under test/ and keep fixtures isolated from the source checkout.
- Run `npm test` before opening or updating a PR. Add a regression test when fixing a utility bug.
- The **Unit tests** GitHub Actions workflow runs on PRs into release branches and master, and on pushes to master. The release workflow also runs `npm test` before packing and staging the npm release.
