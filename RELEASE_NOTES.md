# v0.5.0

- Try the prebuilt gallery with `npx icon-gen demo` in a temporary project.
- When generating SVG fonts, choose an output directory outside the SVG input folder to protect your source files.
- Start the local React icon gallery with `npx icon-gen dev`. Choose whether clicking an icon copies its name, its IconName reference, or a JSX snippet. The newest generated icons appear first.
- Choose or drop multiple SVGs, review and edit each filename, and confirm the batch to regenerate once and refresh the grid.
- Normalize glyphs from SVGs with different viewBox sizes so a larger SVG does not shrink existing icons.
- Edit and save project settings in the gallery's Config tab. The tab uses the config file selected with --config.
- The gallery works without the generated HTML preview. Keep `html` in `assetTypes` if you also use the static preview.

# v0.4.0

- Configure generation in `re-svg.config.json`. Set input and output folders, font formats, and the generated React component’s path and name. CLI flags can override the saved settings for a run.
- Preserve glyph codepoints across regeneration. Adding an icon leaves existing assignments intact, and removing one reserves its slot for restoration. Existing projects can import assignments from their generated JSON metadata when upgrading.
- Keep each font’s saved mappings and cleanup inventory under `<outputDir>/.re-svg/`. Multiple icon sets can share an output folder. Use `codepointsFile` to keep mappings outside a folder that is cleaned between builds.
- Removing the last SVG clears tracked generated icon data while preserving the editable React component and saved codepoints. Empty outputs keep the existing TypeScript and stylesheet import paths.

Node.js 22 or newer is required. Font names are used as filename stems. Set `outputDir` to place files in a different folder.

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