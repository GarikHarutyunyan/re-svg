# re-svg-pack

`re-svg-pack` is a CLI tool and library for generating icon fonts from SVG files.

It provides a small command-line interface and a TypeScript-friendly API so you can generate icon font assets from a folder of SVG icons.

## Features

- CLI command: `icon-gen`
- Library API: `generateIconFont(...)`
- Generates `woff2`, `woff`, `ttf`, and `eot`
- Generates companion assets such as CSS, JSON, and HTML by default
- Includes TypeScript declarations

## Installation

This package requires Node.js 22 or newer.

This package is usually used as project tooling, so installing it as a development dependency is the recommended setup.

```bash
npm install -D re-svg-pack
```

Then run it from your project:

```bash
npx icon-gen --input ./icons --output ./dist
```

If you want to use the API in scripts or build tooling, import it in your code:

```ts
import { generateIconFont } from 're-svg-pack';
```

## CLI Usage

```bash
npx icon-gen --input <path> --output <path> [options]
```

### Required options

- `-i, --input <path>`: Input directory containing SVG files
- `-o, --output <path>`: Output directory for generated assets

### Optional options

- `-n, --name <name>`: Font family name. Default: `re-svg-icons`
- `-f, --formats <formats>`: Comma-separated font formats. Default: `woff2,woff,ttf,eot`
- `--fonts-url <url>`: Base URL/path used inside generated CSS. Default: empty string
- `--react-component <path>`: Create a React Icon component at a .tsx or .jsx path if that file is missing.

### Examples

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

## Project configuration

Create `re-svg.config.json` in the directory where you run `npx icon-gen`. For example:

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

Run `npx icon-gen` to reuse these settings. Use `--config <path>` for another JSON file. Paths in the config are relative to that file. Paths passed as CLI flags are relative to the working directory. CLI flags take precedence for the current run. Existing flat JSON fields reactComponent and reactComponentName are accepted. Nested React fields take precedence over those aliases. Generate the configured component once before using a temporary output folder or font name. For a separate scaffold tied to the temporary output, pass an explicit component path with --react-component.

On the first interactive run without a config, the CLI asks for the SVG folder if you did not pass one. It offers `./icons` when that directory exists. The starter settings use WOFF2, WOFF, TTF, and EOT and write to `./src/generated/icons`. The CLI saves these settings after successful generation. Pass both input and output flags to generate directly with the existing font defaults. In CI, provide the input through a config or flag.

Set the full component path and the named export independently. Both `./src/components/AppIcon/AppIcon.tsx` and `./src/components/AppIcon/index.tsx` work with `react.componentName set to AppIcon`. Use `.jsx` for JavaScript. The export defaults to `Icon`. Use `--react-component-name AppIcon` to set it for one CLI run.

Edit the component freely. The generator preserves the file at the configured path, including its export name. If you rename or move the file while keeping the old path in the config, the next run creates a new file at that old path. To keep a moved component, update the configured path and fix its relative imports. Rename the export directly in an existing component and update app imports to match.

## Library Usage

```ts
import { generateIconFont } from 're-svg-pack';

await generateIconFont({
  inputDir: './icons',
  outputDir: './dist',
  name: 'app-icons',
  fontTypes: ['woff2', 'woff'],
  assetTypes: ['css', 'json', 'html'],
  fontsUrl: '/assets/fonts'
});
```

### API

```ts
interface IconFontConfig {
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

### Defaults

- `name`: `re-svg-icons`
- `fontTypes`: `['woff2', 'woff', 'ttf', 'eot']`
- `assetTypes`: `['css', 'json', 'html']`
- `fontsUrl`: `'./'` in the library API

## React usage

Use React 18 or 19 and a bundler that supports JSX and CSS imports. The examples use Node.js 22 or newer and assume the commands run from the app root. Install Re Svg as an app dependency because the component imports its shared renderer.

```bash
npm install re-svg-pack
npx icon-gen --input ./icons --output ./src/generated/icons --react-component ./src/components/Icon.tsx
```

Use `./src/components/Icon.jsx` in a JavaScript app. The extension you choose determines whether the generated icon data is TypeScript or JavaScript. For paths that contain spaces, wrap the path in quotes.

### What gets created

With the command above and the default font name, the files belong in two places.

| Path | When it changes | Where to make changes |
| --- | --- | --- |
| `src/components/Icon.tsx` or `Icon.jsx` | Created the first time the selected path is missing. An existing file is preserved exactly. | Edit this file to customize props, JSX, styles, and exports. |
| `src/generated/icons/re-svg-icons.icon-data.ts` or `.js` | Refreshed on each successful run with the React option. | Add, rename, or remove SVGs in the input folder. |
| `src/generated/icons/re-svg-icons.css` and font files | Refreshed on each successful run. | Change generation options or SVG inputs. |

The generated component imports the CSS and icon data using paths relative to the component file. TypeScript source uses a `.js` import specifier for the generated `.ts` module. TypeScript and modern bundlers such as Vite resolve it to the source file. The CSS import loads the font via `@font-face`. Keep the generated CSS, font files, and icon data together so their mappings agree.

### Use and customize the component

With an input file named `arrow-left.svg`, use the component from your app's own source directory.

```tsx
import { Icon, IconName } from './components/Icon';

export function BackButton() {
  return (
    <button type="button">
      <Icon iconName={IconName.ArrowLeft} />
      Back
    </button>
  );
}
```

The same JSX works with the JavaScript scaffold. In TypeScript, `IconName.` offers the names from the current SVG set, and the `iconName` prop accepts only values from that set. The wrapper forwards standard span props such as `className` and `style`. Icons are decorative by default. Give a standalone icon an `aria-label` or `aria-labelledby` when it conveys meaning.

The scaffold delegates rendering to `re-svg-pack/react` and supplies the generated font family and codepoint map. You can rename the component or its export. Update the app's imports to match. Keep the font data and stylesheet imports in your component, or update them if you move the component or the generated files.

### Regenerate after changing SVGs

Rerun the same command with the same output and component paths. New SVGs appear in `IconName`. Renaming or removing an SVG removes its old name, so update any consumers that reference it. In plain JavaScript, an unknown icon name renders nothing.

- **Keep your edits.** The generator creates the selected component only if it is missing. If you want a fresh scaffold, move your edited file somewhere safe and rerun the command. You can also generate at a different component path to compare the two.
- **Resolve name collisions.** Different SVG IDs can produce the same property name, such as `arrow-left` and `arrow_left` both becoming `ArrowLeft`. Generation reports the conflicting IDs before replacing the React assets. Rename one SVG and retry.
- **Use multiple icon sets.** Give each set a distinct `--name` and its own component path. The font name controls the generated filenames and font family. If you change it later, update the existing component's imports to point to the new files. Do the same if you change the output folder.
- **Fix a missing glyph.** Check that the current SVG is in the input folder, the component imports the generated stylesheet, and the CSS font URL resolves to the latest font file. If you pass `--fonts-url`, serve the fonts at that URL.

### Use the Node API

Pass the same component path as `reactComponent`.

```ts
await generateIconFont({
  inputDir: './icons',
  outputDir: './src/generated/icons',
  reactComponent: './src/components/Icon.tsx'
});
```

The React option always generates CSS because the component needs it to load the font. For font-only generation, leave out the React option. The CLI and Node API can generate fonts in projects without React.

## Local icon gallery

Install `react` and `react-dom`, set `inputDir` in `re-svg.config.json`, and run `npx icon-gen dev`. Open the printed loopback URL. Use `--config ./path/to/re-svg.config.json` to choose another config and Ctrl+C to stop the server.

Open **Config** to edit the project JSON. **Save changes** validates and writes the file selected by `--config` (or `re-svg.config.json` by default). Paths in the JSON stay relative to that file. Return to **Gallery** to use the saved settings. Saving updates the running gallery configuration. Font files are generated by an import or by running `npx icon-gen`.

Click or keyboard-activate an icon to copy it. In **Config**, select **Copy on click** and save. Use **+** or drop up to 100 SVG files totaling 4 MB on the grid. Edit each proposed filename in the review dialog, then confirm to copy the files into the configured SVG folder and regenerate once. The gallery refreshes on success and shows the newest batch first. It uses the configured React wrapper when available.

The config setting is `gallery.copyOnClick`.

| Value | Clipboard example |
| --- | --- |
| `name` (default) | `arrow-left` |
| `constant` | `IconName.ArrowLeft` |
| `component` | `<Icon iconName={IconName.ArrowLeft} />` |

For the reference or snippet, import `IconName` and, for a snippet, the configured component from the generated React wrapper. The snippet uses your configured component name. If the required exports are unavailable, clicking copies the raw name.

Use `"assetTypes": ["css", "json"]` when the gallery is your preview. Add `"html"` to also generate a static preview. If you upgraded a project that omits JSON metadata, run `npx icon-gen` once to populate the gallery. Restart the gallery to load changes made with the CLI or edits made to the config outside the gallery.

## Stable glyph mappings

Each font keeps its saved codepoints and cleanup inventory under `<outputDir>/.re-svg/<font>/`, with a filesystem-safe directory name for the font. Keep the mapping between runs to preserve existing assignments, even when you change font formats or regenerate React data. Public assets keep their usual filenames, such as `<name>.json` and `<name>.woff2`.

- When upgrading an existing project, the first run can import existing assignments from `<name>.json`. Keep JSON selected for that run if the older build has no asset inventory. With JSON disabled, Re Svg reads the metadata only when it matches an entry in the inventory.
- Adding an SVG uses an unused codepoint. Removing an SVG removes it from the font, CSS, active metadata, and React names. Its saved slot stays reserved, so restoring the same icon ID restores that slot.
- Renaming an SVG to a different icon ID gives it a new slot. Its previous ID keeps its reserved slot.
- Removing the last SVG keeps the saved mapping and the editable React component. Re Svg uses the per-font `assets.json` inventory to clear or remove its own files, even when you change output formats. Stylesheets, JSON, and TypeScript modules keep their import paths with empty icon data. Recorded font and preview files are removed until an SVG is added again. A modified or unrecorded file is preserved. For older builds, regenerate once with SVGs present to record the assets before relying on cleanup. Existing icon data marked as generated by Re Svg is cleared even if React settings are removed.
- If you clean the output folder between builds, include a separate `"codepointsFile": "./icon-codepoints.json"` in project config and commit that file. You can also pass `--codepoints-file` or use `codepointsFile` in the Node API. Use a distinct mapping outside the reserved `.re-svg` directory for each icon set. A CLI `--name` override uses the default mapping for that font unless you also pass `--codepoints-file`.
- If generation reports a locked mapping, wait for the other process. After a process is interrupted, remove the reported `.lock` file only once you confirm the other process has stopped.

## Output

By default, the package generates:

- Font files in the selected formats
- A CSS file
- A JSON metadata file
- An HTML preview file

The exact output depends on the selected `fontTypes` and `assetTypes`.

## Notes

- The published package name is `re-svg-pack`
- The CLI command is `icon-gen`
- The shared React renderer is available from re-svg-pack/react. The generated module supplies the font family and icon names.

## License

MIT
