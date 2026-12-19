# v1.0 public API review

The baseline is v0.8.0. The candidate keeps the existing public contracts. No breaking changes are proposed. The [upgrade guide](../README.md#upgrading-from-v080-to-the-v10-release-candidate) describes the steps for consumers. Clean installs and upgrades from a real v0.8.0 project still need to be rehearsed against the packed candidate.

## Compatibility decisions

| Surface | Contract to preserve |
| --- | --- |
| CLI | Keep `icon-gen`, `icon-gen dev` and the [documented flags](../README.md#cli-usage). CLI flags override saved options for one run. Resolve flag paths from the working directory and JSON paths from the config file. |
| Project config | Keep `re-svg.config.json`, nested `react.componentPath` and `react.componentName`, and `gallery.copyOnClick`. Preserve explicit format lists and the default WOFF2 and CSS output. |
| Node | Keep named and default `generateIconFont` and the `IIconFontConfig` type at `re-svg-pack`. The caller passes both directories and flat React options. Generation returns `Promise<void>` and rejects on failure. |
| React | Keep `Icon` and `IIconProps` at `re-svg-pack/react`. The project wrapper supplies font data and exports `IconName`. Preserve existing wrappers, including customized exports. |
| Glyphs | Retain assignments for unchanged IDs and reserve removed IDs in the saved mapping. Preserve support for an explicit `codepointsFile`. Keep internal inventory and gallery formats private. |

**Retain `assetTypes` in JSON and Node.** Removing it would take away the existing way to generate fonts without a stylesheet. An omitted value defaults to CSS. An empty array suppresses CSS for font-only generation. A configured React wrapper requires CSS. The CLI's `--formats` flag selects font formats only.

## Reuse outside the HTTP server

Only generation is currently exposed to package consumers. The other functions below are internal implementation details. Keep editor implementation and new exports outside this release.

| Operation | Existing implementation | Remaining work for editor integration |
| --- | --- | --- |
| Read and save config | `readProjectConfig` and `parseProjectConfig` work on files and strings. | Extract gallery setup and saving from `startGallery`. Preserve conflict checks, mapping warnings and validation before writes. |
| Read gallery data | `buildGallery` returns display data and verified font bytes. | Separate the browser's `/api/fonts/` URL from the font identity and let each host provide its own resource URL. |
| Review SVGs | `reviewUploads` checks SVGs, names and collisions without HTTP. | Share request shape and batch limits across hosts. Bind the review to the config version so a stale approval cannot import into a new destination. |
| Import a batch | `importUploads` revalidates under generation locks and accepts refresh and freshness callbacks. | Share the queue, version checks and refresh behavior. Return conflicts and per-file errors independently of HTTP status codes. |
| Generate assets | `generateIconFont` already works without a server. | Reuse it from the editor worker. Coordinate runs with imports and verify mapping preservation and recovery using the same fixtures across hosts. |

For V1–V7, test the browser and editor against the same project before committing to a public integration API. Include a rejected batch with unchanged files, a config edit between review and import, and a successful retry. Verify the proposed entry point from a packed consumer without deep imports.
