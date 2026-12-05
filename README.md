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
}
```

### Defaults

- `name`: `re-svg-icons`
- `fontTypes`: `['woff2', 'woff', 'ttf', 'eot']`
- `assetTypes`: `['css', 'json', 'html']`
- `fontsUrl`: `'./'` in the library API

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
- The library currently exports a font-generation API, not React components

## License

MIT
