# v1.0.0

- Install the first stable release with `npm install re-svg-pack@1.0.0`. The CLI, Node API and React imports remain compatible with v0.8.0. Existing projects can keep their configuration, React wrappers and saved glyph mappings.
- In `npx icon-gen dev`, switching between Gallery and Config keeps unsaved settings in place. Saving settings refreshes the gallery without a full page reload.

# v0.8.0

- The CLI and Node API now report SVG validation failures together in path order. If a file contains only a `<path>`, export the complete `<svg>` document and rerun `npx icon-gen` or retry the API call. Validation failures leave generated assets and glyph mappings unchanged.
- Gallery upload review explains each error beside the file. For example, if one icon contains a `DOCTYPE`, cancel the review, remove the declaration and select the batch again. The gallery rechecks the batch on import and skips the entire batch if validation fails. Local generation still accepts legacy SVG doctypes.

# v0.7.0

- Removed `icon-gen demo`. Follow the README quickstart, run `npx icon-gen` and open the project gallery with `npx icon-gen dev`.
- If settings change after upload review, the gallery now blocks the import. Check the destination and review the files again.
- Switching between JSX and TSX keeps existing generated icon data in sync. Back up and move any conflicting edited data files before retrying.
- Config warns when a renamed component already exists. Match its export and your imports to the name used in copied JSX.
- Reorganized internal modules and component styles. The public Node and React imports stay the same.

# v0.6.0

- Generation defaults to WOFF2 and CSS. Keep only `woff2`, `woff` and `ttf` in `fontTypes`. For `assetTypes`, use `["css"]` or `[]`. Remove both options to use defaults. SVG inputs and JS/TS React data remain supported.
- Use the gallery for previews and the generated IconName object for typed names. Public JSON, HTML, TypeScript enums, SCSS, Sass, SVG fonts and EOT are retired. Previously generated files are left in place. Stop distributing older EOT files because they could include bytes outside the font.
- In TypeScript wrappers, replace the imported `IconProps` with `IIconProps`. Update Node API imports from `IconFontConfig` to `IIconFontConfig`.
- Move React options in JSON into `react.componentPath` and `react.componentName`. Keep the saved codepoint mapping. To reuse a previous public JSON file as the writable mapping, set `codepointsFile` to its path explicitly. Config and upload review warn about a missing mapping even when only the asset inventory survives.
- The gallery loads one verified font and refreshes icons in place. If a refresh fails after a successful upload, retry the refresh without submitting the files again.
- The CLI, Node API and gallery check output ownership before publishing and attempt to restore the previous files if a write fails. Keep the per-font inventory alongside generated assets.
- Config edits preserve relative paths and explicit empty format lists. Existing React wrappers remain editable.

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
