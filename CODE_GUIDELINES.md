# Code guidelines

These conventions govern Re Svg source. Standalone SVG-to-React components follow [conversion defaults and consumer settings](docs/ARCHITECTURE.md). Repository declaration style, interface names, exports, folder layout and formatting apply only to repository code. Retain existing font wrapper generation behavior.

This is a living document for Re Svg. Add project-wide coding decisions here so contributors and coding assistants can apply them consistently.

## TypeScript

- Write repository source, tests, and tooling scripts in TypeScript. Use `.tsx` for files containing JSX. Use the existing compiler to run developer tooling on supported Node versions.
- Prefix every TypeScript interface name with uppercase `I`, for example `IIconProps`.
- Start every boolean variable, parameter, state value and internal boolean prop with a predicate such as `is`, `has`, `can` or `should`. Use `isOpen`, `hasErrors`, `canSave` and `shouldRefresh`. Keep external names such as HTML `disabled` and public API keys intact. Alias them locally when needed.
- Keep compiled tests and tooling in the ignored dist/test-runtime directory. Commit the TypeScript source.

```ts
// test/example.test.ts compiles into dist/test-runtime/test/example.test.js
interface IOptions { disabled: boolean; }

const canSubmit = ({ disabled: isDisabled }: IOptions) => {
  return !isDisabled;
};
```

## React

- Define React components, hooks, and named functions in React source with `const` and arrow syntax. Use `export const` for named exports.
- Preserve the existing declaration style in generated font wrappers. For standalone components use the consumer’s componentDeclaration setting or the approved conversion default.
- Define JSX event handlers outside the returned JSX and pass them by reference, for example `onClick={handleClick}`.

```tsx
export const useDialog = () => {
  const [isOpen, setIsOpen] = useState(false);
  const handleOpen = () => { setIsOpen(true); };

  return { isOpen, handleOpen };
};
```

## React layout and syntax

- Give each component its own folder and matching filename, for example `Button/Button.tsx` exports `Button`.
- Keep related types in `Button.types.ts`. Put only the props interface in the component file, immediately before its declaration.

```tsx
interface IButtonProps { label: string; }

export const Button = ({ label }: IButtonProps) => {
  return <button>{label}</button>;
};
```

- Use braces for arrow-function bodies and control-flow bodies, including single statements, for example `const double = (n: number) => { return n * 2; };` and `if (isReady) { save(); }`.
- Keep logic outside JSX. Pass literals or direct references as props. Compute comparisons, combined conditions, function calls and formatted values in named variables before the return. Prepare lists outside JSX and compute row-specific values before each row's return.
- For conditional rendering, use a named boolean with `&&`, for example `{isReady && <Button label="Save" />}`.
- Avoid nested ternaries throughout the code. Use `if` blocks for multiple decisions, for example `if (isBusy) { return 'Saving'; } return 'Save';`.

```tsx
const hasReviewErrors = review.some(row => { return Boolean(row.error); });
const isConfirmDisabled = isBusy || !isOpen || review.length !== uploads.length || hasReviewErrors;

return <button disabled={isConfirmDisabled} onClick={onConfirm}>Import</button>;
```

## Component CSS

- Keep all component styles beside the component in `ComponentName.module.css`. Each component imports only its own CSS module as `styles`. Keep page-wide base styles in the application entry point. A child component owns its own styling.
- Use PascalCase for every local class and CSS custom property name, retaining the required `--` prefix. Access classes with dot notation such as `styles.Button` and `styles.ButtonLabel`.

```text
Button/
  Button.tsx
  Button.module.css
  Button.types.ts
```

```css
/* Button.module.css */
.Button {
  --ButtonPadding: 0.5rem;
  padding: var(--ButtonPadding);
}

.ButtonLabel {
  font-weight: 600;
}
```

```tsx
// Button.tsx
import styles from './Button.module.css';

interface IButtonProps { label: string; onClick: () => void; }

export const Button = ({ label, onClick }: IButtonProps) => {
  return (
    <button className={styles.Button} onClick={onClick}>
      <span className={styles.ButtonLabel}>{label}</span>
    </button>
  );
};
```

Use `clsx` whenever combining multiple class names, including conditional classes. Compute the result before returning JSX. For a single class, use `className={styles.Button}` directly.

```tsx
import clsx from 'clsx';

import styles from './Button.module.css';

// Inside Button
const buttonClassName = clsx(styles.Button, isActive && styles.Active, className);

return <button className={buttonClassName}>{label}</button>;
```

## Spacing

- Group consecutive `useState` declarations without blank lines. Keep related variable declarations together. Use one blank line between logical groups, around separate effects and between functions.
- Leave one blank line before the final `return` in a multiline component, hook or helper when another statement precedes it in the same block.

```tsx
const [isOpen, setIsOpen] = useState(false);
const [isBusy, setIsBusy] = useState(false);

useEffect(() => {
  load();
}, []);

const handleOpen = () => {
  setIsOpen(true);
};

const handleClose = () => {
  setIsOpen(false);
};
```

- Separate import groups, export groups, and the surrounding code with blank lines. Keep related statements together within a group.

```ts
import { useState } from 'react';

import type { IButtonState } from './Button.types';

const initialState: IButtonState = { isReady: false };

export { Button };

export type { IButtonState };
```

- Leave a blank line before and after an entire `if / else if / else` chain when adjacent statements exist in the same block. Keep `else` attached to its conditional chain.

```ts
const isReady = validate();

if (isReady) {
  save();
} else {
  showError();
}

refresh();
```

## Shared operations

Keep policy in the package and translate inputs and diagnostics in each adapter. Prefer ordinary typed functions. Extract a boundary when two callers need the same behavior. Review stale state, cancellation, retry and partial failure before exposing writes. Cover the failure that motivated each fix. Use the [verification matrix](docs/TESTING.md) to select integration checks.

## Verification

Use the [verification levels](docs/TESTING.md) for task checks and the mandatory PR checks below. Review the style and React conventions above when reviewing the diff.

## Before opening or updating a pull request

- Review the complete diff against its target branch before opening a PR. Repeat the review after addressing feedback, including earlier commits in the PR.
- Follow the affected workflows through their normal entry points. Check upgrades, changed settings, empty inputs, reruns, and partial failures where relevant. For file changes, verify that user-owned files survive, including same-name files the tool did not generate.
- Reproduce and fix actionable findings, add regression coverage, then review the revised diff and run the required checks before opening or updating the PR. Report the checks that ran and any remaining findings or verification gaps.

## Unit tests

- Playground-only code under `playground/` is verified manually. Run `npm run playground:prepare`, exercise startup, gallery imports, font rendering, persistence, reset and shutdown, and verify package contents. Record the results in the PR. Keep the detailed checklist in the [archived playground checklist](docs/archive/History.md#manual-playground-checklist--dev1dev3).
- Every other utility function added or changed, including shared code used by the playground, must have unit tests in the same PR. Cover its normal behavior, relevant edge cases, and any error paths it handles.
- Test internal helpers through their observable behavior when they are part of a larger utility. Keep implementation details private where possible.
- Use Node's built-in test runner and assertions. Place tests under test/ and keep fixtures isolated from the source checkout.
- Run `npm test` before opening or updating a PR. For playground-only fixes, repeat the relevant manual check. For other utility fixes, add a regression test.
- The **Unit tests** GitHub Actions workflow runs on PRs into release branches and master, and on pushes to master. The release workflow also runs `npm test` before packing and staging the npm release.

## Developing the gallery

Use Node.js 22.12+ or 24+ for the Vite development tools. Run `npm ci --ignore-scripts` and `npm run build`, then start `node lib/cli.js dev --config <path>` with a project config. In another terminal, set `RE_SVG_GALLERY_BACKEND` to the printed loopback URL and run `npm run dev:gallery`. Open the Vite URL for React Fast Refresh and proxied API requests.

Hosts can optionally implement `IGalleryHost.pickDirectory(initialPath)` to offer a native folder picker. Return a config-relative or absolute path on selection and `undefined` on cancellation. ConfigEditor shows Browse only when that method exists. The browser host uses editable paths.

### Local playground

From the repository root with Node 24, run `npm ci --ignore-scripts` once, then `npm start`. Vite loads the gallery backend from source, prepares the sample when needed, and opens the printed loopback URL once the gallery responds. For a terminal-only start, run `npm start -- --headless`. No separate package install, link or backend URL is needed.

The browser shows the same Gallery and Config tabs as `npx icon-gen dev`. Press Ctrl+C to stop both servers. If port 5173 is busy, stop the other development server before retrying.

Use `npm run playground:prepare` to force sample generation without starting servers. Both commands copy `playground/template/` into ignored `playground/sample/` on first use and use the source generator directly. Neither command builds the npm package. The sample includes a generated wrapper for the gallery's React copy options.

Edit SVGs in `playground/sample/icons/`. Keep the template paths, font name, component export and default mapping location. Rerun preparation after manual changes with both servers stopped. The working copy preserves edits and deletions. To reset, move only `playground/sample/` to a backup outside the checkout, then rerun preparation. Leave the tracked template and other projects untouched.

### React release rehearsals

Use isolated copies of the standalone `react-preview` workspace project for JSX and TSX checks. The local gallery works independently of that project. Install the exact candidate tarball in each copy without checkout links or aliases. Verify the installed version and package path, then generate using the installed CLI. Check the rendered icons, CSS and font loading before and after a gallery import. Build both apps and check that TypeScript rejects an unknown icon name.

For upgrade checks, start with the published baseline in separate copies. Keep the edited wrapper, settings and mapping when installing the same candidate archive. Regenerate twice and check that edits and glyph assignments survive. Record the archive checksum and results.
