# Code guidelines

This is a living document for Re Svg. Add project-wide coding decisions here so contributors and coding assistants can apply them consistently.

## TypeScript

- Write repository source, tests, and tooling scripts in TypeScript. Use `.tsx` for files containing JSX. Use the existing compiler to run developer tooling on supported Node versions.
- Prefix every TypeScript interface name with uppercase `I`, for example `IIconProps`.
- Keep compiled tests and tooling in the ignored dist/test-runtime directory. Commit the TypeScript source.

## React

- Define React components, hooks, and named functions in React source with `const` and arrow syntax. Use `export const` for named exports.
- Use the same declaration style in generated React components.
- Define JSX event handlers outside the returned JSX and pass them by reference, for example `onClick={handleClick}`.

## React layout and syntax

- Use CSS Modules for React styles, for example `import styles from './Button.module.css'` and `className={styles.button}`.
- Give each component its own folder and matching filename, for example `Button/Button.tsx` exports `Button`.
- Keep related types in `Button.types.ts`. Put only the props interface in the component file, immediately before its declaration.

```tsx
interface IButtonProps { label: string; }

export const Button = ({ label }: IButtonProps) => {
  return <button>{label}</button>;
};
```

- Use braces for arrow-function bodies and control-flow bodies, including single statements, for example `const double = (n: number) => { return n * 2; };` and `if (ready) { save(); }`.
- Use `&&` for conditional JSX, for example `{ready && <Button label="Save" />}`. Compute conditional attribute values before returning JSX.
- Avoid nested ternaries throughout the code. Use `if` blocks for multiple decisions, for example `if (busy) { return 'Saving'; } return 'Save';`.

## Spacing

- Leave a blank line between function declarations and between hook calls.

```tsx
const [open, setOpen] = useState(false);

useEffect(() => {
  load();
}, []);

const handleOpen = () => {
  setOpen(true);
};

const handleClose = () => {
  setOpen(false);
};
```

- Separate import groups, export groups, and the surrounding code with blank lines. Keep related statements together within a group.

```ts
import { useState } from 'react';

import type { IButtonState } from './Button.types';

const initialState: IButtonState = { ready: false };

export { Button };

export type { IButtonState };
```

- Leave a blank line before and after an entire `if / else if / else` chain when adjacent statements exist in the same block. Keep `else` attached to its conditional chain.

```ts
const ready = validate();

if (ready) {
  save();
} else {
  showError();
}

refresh();
```

## Verification

Run `npm test` for type checking, the package build and unit tests. Review the style and React conventions above when reviewing the diff.

## Before opening or updating a pull request

- Review the complete diff against its target branch before opening a PR. Repeat the review after addressing feedback, including earlier commits in the PR.
- Follow the affected workflows through their normal entry points. Check upgrades, changed settings, empty inputs, reruns, and partial failures where relevant. For file changes, verify that user-owned files survive, including same-name files the tool did not generate.
- Reproduce and fix actionable findings, add regression coverage, then review the revised diff and run the required checks before opening or updating the PR. Report the checks that ran and any remaining findings or verification gaps.

## Unit tests

- Every utility function added or changed must have unit tests in the same PR. Cover its normal behavior, relevant edge cases, and any error paths it handles.
- Test internal helpers through their observable behavior when they are part of a larger utility. Keep implementation details private where possible.
- Use Node's built-in test runner and assertions. Place tests under test/ and keep fixtures isolated from the source checkout.
- Run `npm test` before opening or updating a PR. Add a regression test when fixing a utility bug.
- The **Unit tests** GitHub Actions workflow runs on PRs into release branches and master, and on pushes to master. The release workflow also runs `npm test` before packing and staging the npm release.

## Developing the gallery

Use Node.js 22.12+ or 24+ for the Vite development tools. Run `npm ci --ignore-scripts` and `npm run build`, then start `node lib/cli.js dev --config <path>` with a project config. In another terminal, set `RE_SVG_GALLERY_BACKEND` to the printed loopback URL and run `npm run dev:gallery`. Open the Vite URL for React Fast Refresh and proxied API requests.

The existing `react-preview` workspace app shows how the generated icons render inside a React project. From that app, run `npm run link:local -- "<path to this checkout>"` to install a fresh local package, then run `npm run icons` and `npm run dev`. The preview and the demo share the arrow-left, check, and plus sample designs.

Hosts can optionally implement `IGalleryHost.pickDirectory(initialPath)` to offer a native folder picker. Return a config-relative or absolute path on selection and `undefined` on cancellation. ConfigEditor shows Browse only when that method exists. The browser host uses editable paths.
