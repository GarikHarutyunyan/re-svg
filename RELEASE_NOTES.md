# v0.3.0

- Added editable React icon components for React 18 and 19. Generate an `Icon.tsx` or `Icon.jsx` with `--react-component` or the Node API's `reactComponent` option.
- Generated `IconName` values follow the SVG input set. TypeScript projects get autocomplete and icon-name checking.
- Regeneration refreshes the font, CSS, and icon data while preserving edits to the app's component file.
- Added setup and troubleshooting instructions for TypeScript and JavaScript. Font-only generation remains available through the existing CLI and Node API.

Node.js 22 or newer is required.

# v0.2.0

- Fixed SVG discovery on Windows for both the CLI and the TypeScript API, including nested SVGs and input folders with spaces.
- Replaced the native WOFF2 converter, removing the vulnerable tar dependency chain. The installed package still has moderate glob and minimatch audit findings.
- Updated the published README with the correct npm package name and generator options.

Node.js 22 or newer is required. Upgrade Node.js before installing this version.