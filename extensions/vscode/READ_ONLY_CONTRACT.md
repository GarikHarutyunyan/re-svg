# Read-only asset contract · npm 1.0.0

This internal contract pins the desktop prototype to generated npm 1.0.0 assets.
It does not make private metadata a new public npm API. Extension builds bundle
readers from this repository; they never deep-import the consumer's package.

## Inputs

- One selected `re-svg.config.json`. Resolve JSON paths relative to that file.
  Apply the npm 1.0.0 defaults, format validation and copy settings. Support custom
  output directories, font names and React component names; JSX and TSX wrappers
  use the same metadata. Never import or evaluate the wrapper or generated JS/TS.
- `<outputDir>/.re-svg/<stateName>/gallery.json`, located by the shared `fontPaths`
  implementation, including its hashed directory for nonportable names. Read
  `codepoints` (ID to Unicode scalar), `batches` (ID to nonnegative batch index)
  and optional `fontHashes` (font format to lowercase SHA-256 hex digest).
- `<outputDir>/<name>.woff2`, `.woff` or `.ttf`, in that preference order, restricted
  to configured `fontTypes`. Accept bytes only if their hash matches metadata.
  Missing or mismatched fonts are never used for nonempty icon collections.

Every file is canonicalized and checked against its selected workspace before
reading. Output paths outside that boundary are unsupported in this prototype,
even though the CLI supports them. Missing/malformed metadata requires manual
regeneration. No writes, package installation, CLI invocation or project scripts
are allowed. Empty valid metadata can display an empty collection without a font.

## Host snapshot

Reuse `IGalleryData` with only active codepoints, saved batches, font name,
configured copy mode, optional generated constant names and React component name.
Sort newest batch first, then ID using the browser gallery's ordering. Search
trims whitespace and matches IDs case-insensitively, preserving that order.
Use the shared copy formatter for names, constants and JSX.

Pass verified font bytes as a data URL with a hash fragment for font identity.
This avoids serving bytes changed after validation. CSP permits only bundled
scripts/styles and data fonts, with no network connections or workspace resources.
Each copy request includes the icon ID and the displayed snapshot's revision.
If the host has loaded a newer snapshot while the Webview is decoding its font,
the host rejects the stale request without writing to the clipboard. This also
applies if decoding fails. For matching revisions the host checks the icon ID,
formats the value using project settings and returns it after a successful write.

## Verification and limits

Unit tests use real 1.0.0 generation for custom JSX/TSX configurations and compare
read-only results with the existing browser gallery builder. Test malformed and
missing state, font changes, format fallback, empty sets and workspace escapes.
Build both hosts and inspect the npm file list for extension files.

The Windows development-host rehearsal passed in Restricted Mode: seven custom
glyphs rendered, a padded uppercase query matched the original ID, copying produced
the configured JSX, and refresh retained the filter. Removing the font produced
regeneration guidance while retaining the last verified snapshot. Restoring it
and refreshing recovered the gallery. Broader packaged and multi-OS verification
remains part of the preview release. V2a compatibility is limited to 1.0.0;
future metadata changes require fixtures and an explicit compatibility decision.

The browser CLI gallery smoke check also rendered the same seven glyphs with
Gallery, Config and Add SVGs still available. The gallery server loaded from the extracted npm tarball, including the
shared snapshot builder. The extension host bundle imports only VS Code and
Node built-ins, with no generator runtime dependency.

## Development host

From the repository root, run:

```sh
npm ci --ignore-scripts
npm ci --prefix extensions/vscode --ignore-scripts
npm run build:vscode
code --extensionDevelopmentPath="$PWD/extensions/vscode" /path/to/consumer
```

Open **Re Svg: Open Icon Gallery** in the development window.
