# re-svg-pack

[![npm version](https://img.shields.io/npm/v/re-svg-pack.svg)](https://www.npmjs.com/package/re-svg-pack)

Turn a folder of SVGs into typed icons for React. Generate an icon font and an editable `<Icon />` component, get autocomplete through `IconName`, and preview or import icons in a local gallery.

## Use Re Svg in Visual Studio Code

[Install Re Svg](https://marketplace.visualstudio.com/items?itemName=garikharutyunyan.re-svg) and open the Re Svg icon in the Activity Bar. The 0.2.0 preview adds project setup, settings, reviewed SVG imports and generation with the local `re-svg-pack@1.0.0` installation. [See the extension guide](extensions/vscode/README.md).

## Try the gallery

Follow the React quickstart below, then run `npx icon-gen dev` from your project root and open the printed URL. Press Ctrl+C to stop the gallery.

## React quickstart

Use Node.js 22 or newer, React 18 or 19, and a bundler that supports JSX and CSS imports. Run the commands from your app root. Install Re Svg as an app dependency because the generated component imports its renderer.

1. Install the package and place an SVG named `arrow-left.svg` in `icons/`.

   ```bash
   npm install re-svg-pack
   ```

2. Create `re-svg.config.json` in the app root.

   ```json
   {
     "inputDir": "./icons",
     "outputDir": "./src/generated/icons",
     "react": {
       "componentPath": "./src/components/Icon.tsx"
     }
   }
   ```

3. Generate the component and font files.

   ```bash
   npx icon-gen
   ```

4. Import the generated component and icon names. This example assumes the importing file is directly under `src/`.

   ```tsx
   import { Icon, IconName } from './components/Icon';

   export const BackButton = () => (
     <button type="button">
       <Icon iconName={IconName.ArrowLeft} />
       Back
     </button>
   );
   ```

In TypeScript, typing `IconName.` suggests the names from your SVG folder, and `iconName` is checked against those values. For JavaScript, set `react.componentPath` to `./src/components/Icon.jsx` and use the same JSX.

### What gets created

The quickstart creates the component and its generated assets.

| Path | When it changes | Where to make changes |
| --- | --- | --- |
| `src/components/Icon.tsx` or `Icon.jsx` | Created the first time the selected path is missing. An existing file is preserved exactly. | Edit this file to customize props, JSX, styles, and exports. |
| `src/generated/icons/re-svg-icons.icon-data.ts` or `.js` | Refreshed on each successful run with the React option. | Add, rename, or remove SVGs in the input folder. |
| `src/generated/icons/re-svg-icons.css` and font files | Refreshed on each successful run. | Change generation options or SVG inputs. |

The generated component imports the CSS and icon data using paths relative to the component file. TypeScript source uses a `.js` import specifier for the generated `.ts` module. TypeScript and modern bundlers such as Vite resolve it to the source file. The CSS import loads the font via `@font-face`. Keep the generated CSS, font files, and icon data together so their mappings agree.

### Customize the component

The scaffold delegates rendering to `re-svg-pack/react` and supplies the generated font family and codepoint map. The wrapper forwards standard span props such as `className` and `style`. Icons are decorative by default. Give a standalone icon an `aria-label` or `aria-labelledby` when it conveys meaning.

For a custom wrapper, import `Icon` and the type `IIconProps` from `re-svg-pack/react`. The renderer requires `iconName`, `codepoints` and `fontFamily`. It accepts span props except `ref`, `children` and `dangerouslySetInnerHTML`. Import `IconName` from your generated wrapper for your project's names.

You can rename the component or its export. Update the app's imports to match. Keep the font data and stylesheet imports in your component, or update them if you move the component or the generated files.

### Regenerate after changing SVGs

Run `npx icon-gen` after adding, renaming, or removing SVGs. New SVGs appear in `IconName`. Renaming or removing an SVG removes its old name, so update any consumers that reference it. In plain JavaScript, an unknown icon name renders nothing.

- **Keep your edits.** The generator creates the selected component only if it is missing. If you want a fresh scaffold, move your edited file somewhere safe and rerun the command. You can also generate at a different component path to compare the two.
- **Resolve name collisions.** Different SVG IDs can produce the same property name, such as `arrow-left` and `arrow_left` both becoming `ArrowLeft`. Generation reports the conflicting IDs before replacing the React assets. Rename one SVG and retry.
- **Use multiple icon sets.** Give each set a distinct `--name` and its own component path. The font name controls the generated filenames and font family. If you change it later, update the existing component's imports to point to the new files. Do the same if you change the output folder.
- **Fix a missing glyph.** Check that the current SVG is in the input folder, the component imports the generated stylesheet, and the CSS font URL resolves to the latest font file. If you pass `--fonts-url`, serve the fonts at that URL.

## Local icon gallery

From the project in the quickstart, run `npx icon-gen dev` and open the URL printed in the terminal. Use `--config ./path/to/re-svg.config.json` to choose another config and Ctrl+C to stop the server.

The package includes the built gallery JavaScript, CSS, and React runtime. Running the gallery uses these assets directly.

Open **Config** to edit generation folders, font formats, React component settings, and copy behavior using labeled fields. Enter or paste relative or absolute folder paths. The input folder must exist. Generation creates missing output folders. **Save changes** validates and writes the file selected by `--config` (or `re-svg.config.json` by default). Paths in the JSON stay relative to that file. Return to **Gallery** to use the saved settings. Check the desired font formats and CSS. Uncheck all fonts to save an explicit empty list. **Use defaults** removes both format settings. A configured React wrapper always requires CSS and icon data. Saving updates the running gallery configuration. Font files are generated by an import or by running `npx icon-gen`.

Click or keyboard-activate an icon to copy it. In **Config**, select **Copy on click** and save. Use **+** or drop up to 100 SVG files totaling 4 MB on the grid. Edit each proposed filename in the review dialog, then confirm to copy the files into the configured SVG folder and regenerate once. The gallery refreshes on success and shows the newest batch first. It renders icons using the package's Icon component and generated codepoints.

The config setting is `gallery.copyOnClick`.

| Value | Clipboard example |
| --- | --- |
| `name` (default) | `arrow-left` |
| `constant` | `IconName.ArrowLeft` |
| `component` | `<Icon iconName={IconName.ArrowLeft} />` |

For the reference or snippet, import `IconName` and, for a snippet, the configured component from the generated React wrapper. The snippet uses your configured component name. Without a configured React component, clicking copies the raw name.

The gallery uses the first verified font available in WOFF2, WOFF, TTF order. It needs no HTML or public JSON output. The gallery checks the selected fonts against the latest successful generation. If no current font is available, select a format and run `npx icon-gen` before starting the gallery. Restart the gallery to load changes made with the CLI or edits made to the config outside the gallery.

See [Developing the gallery](CODE_GUIDELINES.md#developing-the-gallery) for the contributor workflow.

## Fix SVG validation errors

The CLI and Node API list failing files together, sorted by path relative to the SVG input folder. If validation fails, the generated files and saved codepoints stay unchanged.

```text
SVG validation failed:
arrow.svg: Malformed XML. Check closing tags, attribute quotes and escaped characters.
nested/star.svg: Expected an <svg> root. Export the complete SVG document.
```

For example, change `<svg><g></svg>` in `arrow.svg` to `<svg><g></g></svg>` with your artwork inside the group. If `nested/star.svg` contains only a `<path>`, export the full SVG with its `<svg>` wrapper and viewBox. Run `npx icon-gen` again or retry `generateIconFont(config)`.

**In the gallery**, each error appears beside its file. For a name collision, edit the proposed filename. For a content error, cancel the review, fix the source file and select the batch again. For example, remove the `<!DOCTYPE svg>` declaration before uploading a legacy icon. Local CLI and Node generation still accept legacy SVG doctypes.

**Import SVGs** stays disabled while any row has an error. You can also remove a problem file to import the rest. The server checks the submitted files again before writing anything. If validation fails, no file in that batch is imported.

## Upgrading from v0.8.0 to v1.0.0

Version 1.0.0 keeps the v0.8.0 CLI flags, JSON settings, Node exports and React imports. No config rewrite or wrapper replacement is required. Use Node.js 22 or newer. React projects need React 18 or 19.

1. Stop any running gallery. Keep your SVGs, config, edited component and the output folder's `.re-svg` directory together. If you set `codepointsFile`, keep that file too. See [Stable glyph mappings](#stable-glyph-mappings) before changing output paths.
2. Run `npm install --save-exact re-svg-pack@1.0.0` in a React app. For a build-only installation, use `npm install -D --save-exact re-svg-pack@1.0.0`. Check that `npx icon-gen --version` prints `1.0.0`.
3. Rerun your existing generation command or Node script. With the default config file, run `npx icon-gen`. Keep any existing `--config` argument. If you see a missing mapping warning, restore the original mapping and regenerate before shipping the new assets.
4. Check that existing icons still render and your component edits are intact. For a React project, run your usual build and type checks. Restart the gallery with `npx icon-gen dev` and the same config.

**Font-only projects** can keep `"assetTypes": []` to skip CSS. Omitting the option generates CSS by default. Configuring a React component always adds CSS, even with an empty list. Use `fontTypes` to choose the font files independently.

## Project configuration

For projects created before v0.6.0, follow the [migration notes](https://github.com/GarikHarutyunyan/re-svg/blob/master/RELEASE_NOTES.md#v060) before regenerating. Keep your [saved codepoints](#stable-glyph-mappings). If an old public JSON file is your only mapping, back it up and set `codepointsFile` to a writable copy.

**Stop distributing old EOT files.** They may contain bytes outside the font. Generation leaves these files on disk, so check your public assets before deploying.

### Config file

Create `re-svg.config.json` in the directory where you run `npx icon-gen`. This example sets a custom font and component name.

```json
{
  "inputDir": "./icons",
  "outputDir": "./src/generated/icons",
  "name": "app-icons",
  "fontTypes": ["woff2"],
  "react": {
    "componentPath": "./src/components/AppIcon/index.tsx",
    "componentName": "AppIcon"
  }
}
```

Run `npx icon-gen` to reuse these settings. Use `--config <path>` for another JSON file. Paths in the config are relative to that file. Paths passed as CLI flags are relative to the working directory. CLI flags take precedence for the current run. Use `react.componentPath` and `react.componentName` in JSON. The flat options `reactComponent` and `reactComponentName` belong to the Node API. Generate the configured component once before using a temporary output folder or font name. For a separate scaffold tied to the temporary output, pass an explicit component path with --react-component.

On the first interactive run without a config, the CLI asks for the SVG folder if you did not pass one. It offers `./icons` when that directory exists. The starter settings use WOFF2 and CSS and write to `./src/generated/icons`. After generation, the CLI writes a starter config. It omits the default format list and URL prefix unless you supply them. Pass both input and output flags to generate directly with the existing font defaults. In CI, provide the input through a config or flag.

Set the full component path and the named export independently. Both `./src/components/AppIcon/AppIcon.tsx` and `./src/components/AppIcon/index.tsx` work with `react.componentName` set to `AppIcon`. Use `.jsx` for JavaScript. The export defaults to `Icon`. Use `--react-component-name AppIcon` to set it for one CLI run.

Edit the component freely. The generator preserves the file at the configured path, including its export name. If you rename or move the file while keeping the old path in the config, the next run creates a new file at that old path. To keep a moved component, update the configured path and fix its relative imports. Rename the export directly in an existing component and update app imports to match.

## Font generation reference

For font generation in scripts or build tooling, install the package as a dev dependency.

```bash
npm install -D re-svg-pack
```

### CLI usage

```bash
npx icon-gen --input <path> --output <path> [options]
```

#### Input and output flags

Pass these flags for a one-off run. For repeat runs, you can set the directories in project config.

- `-i, --input <path>`: Input directory containing SVG files
- `-o, --output <path>`: Output directory for generated assets

#### Optional flags

- `-n, --name <name>`: Font family name. Default: `re-svg-icons`
- `-f, --formats <formats>` accepts `woff2`, `woff` and `ttf` separated by commas. The default is `woff2`.
- `--fonts-url <url>` sets the font URL prefix in CSS. It defaults to `.`.
- `--react-component <path>`: Create a React Icon component at a .tsx or .jsx path if that file is missing.
- `--react-component-name <name>` sets the named component export for a new wrapper. The default is `Icon`.
- `--codepoints-file <path>` selects the saved glyph mapping.
- `--config <path>` selects a project config for generation or `icon-gen dev`.

#### Examples

```bash
# Generate fonts with default settings
npx icon-gen --input ./icons --output ./dist

# Custom font family name
npx icon-gen --input ./icons --output ./dist --name app-icons

# Only generate selected formats
npx icon-gen --input ./icons --output ./dist --formats woff2,ttf

# Use a custom URL prefix for generated CSS
npx icon-gen --input ./icons --output ./dist --fonts-url /assets/fonts

# Show help
npx icon-gen --help
```

### Node API

The package root exports `generateIconFont` as both a named and default export, plus the TypeScript type `IIconFontConfig`. Pass the settings directly. The function returns `Promise<void>` and rejects on failure. It does not read the CLI config automatically.

```ts
import { generateIconFont } from 're-svg-pack';

await generateIconFont({
  inputDir: './icons',
  outputDir: './dist',
  name: 'app-icons',
  fontTypes: ['woff2', 'woff'],
  assetTypes: ['css'],
  fontsUrl: '/assets/fonts'
});
```

#### Configuration type

```ts
interface IIconFontConfig {
  inputDir: string;
  outputDir: string;
  name?: string;
  fontTypes?: string[];
  assetTypes?: string[];
  fontsUrl?: string;
  reactComponent?: string;
  reactComponentName?: string;
  codepointsFile?: string;
}
```

#### Defaults

- `name`: `re-svg-icons`
- `fontTypes`: `['woff2']`
- `assetTypes`: `['css']`
- `fontsUrl` defaults to `.` for relative font URLs across the CLI, Node API and gallery.

#### Generate a React component with the API

Pass the same component path as `reactComponent`.

```ts
import { generateIconFont } from 're-svg-pack';

await generateIconFont({
  inputDir: './icons',
  outputDir: './src/generated/icons',
  reactComponent: './src/components/Icon.tsx'
});
```

The React option always generates CSS because the component needs it to load the font. For font-only generation, leave out the React option. The CLI and Node API can generate fonts in projects without React.

## Stable glyph mappings

Each font keeps its saved codepoints and cleanup inventory under `<outputDir>/.re-svg/<font>/`, with a filesystem-safe directory name for the font. Keep the mapping between runs to preserve existing assignments, even when you change font formats or regenerate React data. Public assets keep their usual filenames, such as `<name>.css` and `<name>.woff2`.

- Only the saved mapping supplies prior assignments. If the mapping disappears or you switch to a missing `codepointsFile` for an existing font, the CLI and Node API warn and continue. The gallery warns in Config and during upload review. Restore or copy the mapping before generating to keep existing codepoints.
- Generation checks output files against the hashes in `assets.json` before publishing. It stops if an existing asset is unrecorded or edited. Keep the inventory with the generated files. If you lost it, choose a fresh output directory or move the conflicting files aside after backing them up. This check excludes the editable React wrapper.
- Adding an SVG uses an unused codepoint. Removing an SVG removes it from the font, CSS, active metadata, and React names. Its saved slot stays reserved, so restoring the same icon ID restores that slot.
- Renaming an SVG to a different icon ID gives it a new slot. Its previous ID keeps its reserved slot.
- Removing the last SVG keeps the saved mapping and the editable React component. Re Svg uses the per-font `assets.json` inventory to clear or remove its own files, even when you change output formats. CSS and React data modules keep their import paths with empty icon data. Recorded WOFF2, WOFF and TTF files are removed until an SVG is added again. A modified or unrecorded file is preserved.
- If you clean the output folder between builds, include a separate `"codepointsFile": "./icon-codepoints.json"` in project config and commit that file. You can also pass `--codepoints-file` or use `codepointsFile` in the Node API. Use a distinct mapping outside the reserved `.re-svg` directory for each icon set. A CLI `--name` override uses the default mapping for that font unless you also pass `--codepoints-file`.
- CLI and gallery writes share a lock in the config directory (the working directory without a config). Direct `generateIconFont` calls use the input directory. These directories must be writable. Add `.re-svg/.project.lock` to your Git ignore rules, keeping the mapping and inventory tracked. Shared outputs and mappings retain their own locks.
- If a write reports a lock, wait for the other process and retry. Each lock directory contains a marker unique to its owner. After an interruption, remove a reported lock only once you confirm its owner has stopped. Before replacing a file, Re Svg compares the staged bytes, briefly monitors that temporary file for edits and rechecks the destination and locks. If monitoring fails during a save or rollback, Re Svg stops that replacement and reports the destination and temporary file. Earlier changes may remain. Inspect both files before retrying. Missed filesystem events and external edits between the final checks and rename can still go undetected.

## Output

By default, generation writes a WOFF2 font and CSS alongside private state in `.re-svg`. Configuring a React component also generates icon data and creates the wrapper if missing.

Set `fontTypes` to any combination of `woff2`, `woff` and `ttf`. Set `assetTypes` to `["css"]` or `[]` for a font-only project. With React enabled, CSS is always generated. Private mapping, ownership and gallery files remain under `.re-svg` unless you configure a separate mapping path.

## License

MIT
