# Historical planning record

Frozen before roadmap refinement. All proposals, IDs, checkboxes and links below are historical, including rejected APIs and release dependencies. An unchecked item is not evidence of missing functionality or a completed check. Consult release notes and tagged code for shipped behavior. Historical R1–R5 refer to font wrappers, D1–D3 also appeared in Storybook. Use release-qualified references here.

# Re Svg roadmap

Updated December 25, 2026

## Product direction

The first workflow is local icon-font generation for a React project. A developer keeps the source SVGs in a folder they choose and runs one command to generate fonts directly into the project's chosen asset folder. This replaces the manual IcoMoon export and the step of copying generated files back into the app. The next phase lets React apps render the generated font through a shared Icon component with project-specific icon names.

Example from the project root: `npx icon-gen --input ./assets/svg --output ./src/generated/icons`.

## Proposed release map

v1.0.0 is released on npm `latest` and GitHub as of December 20, 2026. No RC was published. VS Code v0.2.0 is published as a pre-release. The next planned preview is VS Code v0.3.0, focused on React icon insertion. Release labels track publication independently of historical ticket checkboxes.

| Target | Deliverable | Tickets |
| --- | --- | --- |
| v0.1.0 (released) | Initial npm package | See H1 baseline |
| v0.2.0 (released) | Repair font generation and replace the native WOFF2 dependency | H1–H6 |
| v0.3.0 (released) | Use generated fonts in React with Icon and typed names | R1–R5 |
| v0.4.0 (released) | Configure generation and preserve existing glyph mappings | C1–C6, B1–B3, A1 |
| v0.5.0 (released) | Browse, copy, and bulk import SVGs in a local gallery | G1–G15, A2 |
| v0.6.0 (released) | Simplified generation and gallery internals | D1–D18 |
| v0.7.0 (released) | File structure refactor, demo removal, coding standards and bug fixes | FS1–FS8, HF1–HF4 |
| v0.8.0 (released) | SVG diagnostics, recovery and README npm badge | U1–U4, U7a |
| v1.0.0 (released) | Publish the stable React icon-font workflow, upgrade guide and gallery fixes | CL1–CL4, DEV1–DEV3, GA1–GA5 |
| VS Code v0.1.0 (released as a pre-release) | Read-only Webview preview for npm v1.0.0 projects | U5–U6, U7b, V1, V2a, V4, EXT01–EXT05, EXT04a, EXT06 |
| VS Code v0.2.0 (released as a pre-release) | Interactive sidebar, settings, SVG import, generation and setup | #35–#38, V3, V6, EXT06a–EXT15 |
| VS Code v0.3.0 | Insert React icons with safe imports | EXT16–EXT17 |
| VS Code v0.4.0 | Reserved for follow-up work after preview feedback | Scope open |
| v1.1.0 | Publish browser search and add watch mode and write coordination | W1–W10 |
| v1.2.0 | Shared API, CLI improvements and synchronization | V2, V5, V7–V10 |
| v1.3.0 | Inline SVG React components | S1–S4 |
| v1.4.0 | Faster repeat generation | P1–P3 |
| Research | Independent generator if benchmarks justify it | F1–F4 |

Ship VS Code v0.1.0 through v0.4.0 in order after npm v1.0.0 stable and before npm v1.1.0. AI1–AI6 can start after EXT06 without delaying the extension. JetBrains can start after VS Code v0.4.0 independently of npm v1.2.0. Complete X1–X6 before either stable Marketplace release. These checks do not gate npm releases.

## v0.1.0 (released) · Initial npm package

The H1 audit below records the published re-svg-pack@0.1.0 baseline. The proposed v0.1.1 was superseded by v0.2.0.

## v0.2.0 (released) · Review and repair v0.1.0

Approved minimum: Node.js 22. The maintenance release moves to v0.2.0 because it raises the Node minimum. This supersedes the proposed v0.1.1 release and includes a Windows discovery fix through the new generator.

- [x] **H1 · Audit a fresh dependency resolution.** On December 5, 2026, a clean consumer lockfile for the published re-svg-pack@0.1.0, resolved with lifecycle scripts disabled, produced 11 flagged package entries in npm audit --omit=dev. One was critical (tar), two high (cacache and node-gyp), and eight moderate. Counts include inherited findings and depend on the resolution date.
- [ ] **H2 · Triage advisories.** Trace the critical and high entries first, then the moderate entries. Record advisory IDs, affected versions, install-time or generation-time exposure, available fixes, and any residual risk. Group entries that share a root cause.
- [ ] **H3 · Check the installed CLI.** Install the published package in a clean sample project using the documented workflow. Choose a non-default SVG input folder and an output folder that does not exist yet. Run the example command, load the generated CSS from that output in a React sample, and display an input icon. Add a second SVG, rerun the same command, and check that both icons render. Check the HTML preview and font URLs in the chosen output folder.
- [ ] **H4 · Check the published API and docs.** Compile and run a TypeScript consumer of `generateIconFont` with explicit `inputDir` and `outputDir`. Verify the fonts appear in that output folder. Compare actual output, declarations, and option names with the README shipped on npm.
- [ ] **H5 · Fix confirmed issues.** Add a small bugfix ticket for each actionable root cause from H2–H4. Give each ticket a failing check or affected dependency path, the smallest compatible repair, and a pass condition. Prioritize security exposure and broken installation or output. Include a small convenience fix only if it fits the same release.
- [ ] **H6 · Verify the candidate.** Install its packed tarball in a fresh consumer, repeat the audit and CLI/API checks, and compare with the baseline. Record resolved and remaining findings, and prepare release notes. Confirm the GitHub destination before shipping under the repository release rules.

### Iteration 1 · Establish the release baseline

**Goal.** Produce a verified list of fixes for the first maintenance release. H1 is the starting evidence. This iteration covers H2–H4 and defines the individual H5 fix tickets.

1. **Triage the audit (H2).** Refresh the runtime audit in a clean consumer of the exact published version. Group findings by dependency chain and record the advisory, affected range, where the dependency is used, and compatible remediation options. Review critical and high findings first.
2. **Verify the published CLI (H3).** Install the public package normally in a clean Windows consumer. Record Node and npm versions and any installation failure. Run the installed CLI with explicit input and output folders. Verify the font, CSS, metadata, and preview, then add a second SVG and check that both glyphs render in a small React sample.
3. **Verify the published API and README (H4).** Compile and run a TypeScript consumer with explicit input and output paths. Compare the installed declarations and actual output with the README shipped on npm.
4. **Propose the patch scope (H5).** Create one roadmap ticket per actionable root cause with evidence, a suggested fix, and a verification check. List unresolved findings and explain what prevents a decision.

**Done when** each check has a recorded pass, failure, or blocker, and every proposed patch fix has a verification check. The approved Node minimum sets the release target to v0.2.0.

#### Iteration 1 results

- **H2 · Dependency triage.** A normal npm install on Windows reproduced all 11 audit entries. The critical and high entries trace to the build-tool chain from `fantasticon@2.0.0` through `ttf2woff2@4.0.5` and `node-gyp@9.4.1` to `tar@6.2.1` and `cacache`. The separate moderate glob advisory appears in the generator and several inherited dependencies. npm proposed no automatic fix for the package. Exposure and compatible remediation still need verification.
- **H3 · Published CLI.** On Windows with Node 24.18.0 and npm 10.5.2, a normal install succeeded and the installed CLI reported 0.1.0. Generation failed before writing assets, both with one SVG and after adding a second. The upstream Windows glob pattern returned no matches, while a glob relative to the input directory found both files. The React render check is blocked by generation.
- **H4 · Published API and README.** Strict TypeScript compilation succeeded against the installed declarations. Running the compiled consumer hit the same Windows file-discovery failure. The shipped README uses the old package name and stale API option names. The current source README already addresses those differences.

- [x] **H5a · Repair SVG discovery on Windows.** Verify a packed consumer can generate from a folder containing spaces through both CLI and API, then add a second SVG and load both glyphs. Test a compatible fix before choosing an upstream major update. Fantasticon 3 and 4 still construct the pattern with the native path join in the inspected tarballs, and 4 requires Node 22 or newer.
  - Implemented and verified from a clean Windows tarball install. CLI and strict TypeScript smoke tests passed with relative and absolute paths containing spaces and a nested SVG. PR #1 merged into release/v0.1.1.
- [ ] **H5b · Address the inherited dependency findings.** Prioritize the tar chain and then the glob advisory. Evaluate candidates in a packed consumer because repository overrides are not inherited from a dependency. Record the dependency delta and rerun generation on the supported Node versions before picking a patch or minor.
  - Packed Windows fix: npm flags 12 package entries, including 1 critical and 2 high. The Windows fork shares the existing native converter dependency chain and contributes one additional inherited moderate entry.
  - Candidate Webfont 11.2.26: four moderate entries and zero critical or high entries. This version is deprecated. A Windows sample generated all four font formats, but default nested glyph names and codepoints differ from the release branch.
  - Candidate @denysvuika/fantasticon 1.4.0: four moderate entries and zero critical or high entries in a clean lockfile audit. Requires Node 24.14 or later. Evaluate as a minor-release option if we choose to raise the Node minimum.
  - Earlier fork 1.1.5 also reduces the audit to four moderate entries and requires Node 22 or newer. It generated all requested assets on Windows but leaked the absolute input path into glyph names. It needs a naming compatibility fix before adoption.
  - Implementation in PR #2 replaces the native converter. On Node 22.0.0, a clean Windows tarball install passed CLI and strict TypeScript checks, including matching sample glyph names and codepoints. Audit reported four moderate entries and zero critical or high entries. Review remaining advisories before shipping.
- [x] **H5c · Verify the corrected README ships.** Unpack the candidate and follow its CLI and TypeScript examples using the public package name and actual config keys.

Release status: v0.2.0 is published on npm and GitHub. npm latest points to the verified artifact, and the GitHub Release uses the annotated tag on master commit 092d1e0.

## v0.3.0 (released) · Use the generated font in React

Proposed design: the package exports a shared renderer, and each project gets a generated Icon wrapper bound to its own icon names and CSS prefix.

Proposed consumer API, assuming the generated stylesheet has been imported once at the app entry point:

```jsx
import { Icon, IconName } from './generated/icons';

<Icon iconName={IconName.ArrowLeft} />
```

- [ ] **R1 · Generate the names module.** During font generation, emit a JavaScript object and matching TypeScript declarations from the same icon list used for the font and stylesheet. For example, `arrow-left.svg` yields `IconName.ArrowLeft`. Define stable keys and report colliding filenames before writing ambiguous output.
- [ ] **R2 · Export the React component.** Expose a browser-safe React entry point with a required `iconName` prop. Render the glyph using the generated stylesheet's actual class mapping, including for a custom font family. Verify two distinct icons in a React app. Preserve the existing generator entry point for Node consumers.
- [ ] **R3 · Generate a typed project wrapper.** Emit a JavaScript Icon wrapper with declarations and export Icon and IconName from one generated entry point. Delegate rendering to the package component and supply the generated CSS prefix. Derive the wrapper props from the shared public props, bind the prefix internally, and narrow iconName to (typeof IconName)[keyof typeof IconName]. Preserve literal values in the generated declarations. Verify valid names and forwarded props work, unknown names fail type-checking, and distinct generated sets keep independent types.
- [ ] **R4 · Exercise regeneration in TypeScript.** Add an SVG, run the same command, and confirm its key appears in autocomplete and renders its glyph. Remove an SVG, regenerate, and verify references to its old key fail type-checking.
- [ ] **R5 · Verify plain JavaScript usage.** Run the same JSX example in a JS-only project using the packed package and generated JavaScript. It must render with no TypeScript installation or compilation step. Document package installation, the stylesheet import, and the generated module path for both JS and TS consumers.

### Iteration 1 · Render one generated icon end to end

**Goal.** A clean React TypeScript app installs a packed candidate, generates a font from one SVG, imports the generated stylesheet and module, and renders the correct glyph using IconName.ArrowLeft.

1. **R1 · Generate names from the returned codepoint map.** Take icon IDs from the same generator result that produces CSS and font files. Define a stable key convention, such as arrow-left to ArrowLeft, and detect two IDs that normalize to the same key. Keep actual IDs as the runtime values.
2. **R2 · Add the package renderer.** Provide a browser-safe re-svg-pack/react entry point. The renderer uses the generated CSS class convention, forwards standard span props, and supports decorative or labeled usage. Treat React as a peer and verify that a CLI-only install still runs without React.
3. **R3 · Emit the project wrapper and declarations.** Export Icon and IconName from one generated module. The wrapper binds the CSS prefix and narrows iconName to the generated object's values. Prototype an ESM JavaScript file with matching declarations so app code can use it without compiling generated TypeScript. Keep stylesheet import explicit at the app entry point.

**Done when** a packed consumer renders ArrowLeft with its generated font, the editor offers the generated name, and strict TypeScript rejects a made-up name. Confirm the existing Node API and CLI still load from the same package. Test that a naming collision reports the conflicting IDs and yields no ambiguous module.

### Iteration 2 · Verify the release workflow

Exercise additions and removals in the TypeScript sample (R4). Run the same workflow in a plain JavaScript app (R5), and verify relative imports, the custom font name, and two separate generated icon sets. Document the generation command, stylesheet and component imports, and how to regenerate. Open the release PR once those checks pass against a packed candidate.

**Review status.** The editable React scaffold is implemented on feature/react-font-icons. PR #4 merged into release/v0.3.0. Release PR #5 merged into master. The application imports its own Icon component. TypeScript and JavaScript projects use separate, generated font data files.

A packed install passed browser rendering and strict TypeScript checks with React 18 on Node 22.0.0 and React 19 on Node 24. Both verified two loaded font families, label handling, added and removed names, and collision rejection. A separate CLI-only install verified generation without React.

### Review revision · Editable React source

The first preview used .icons.mjs and .icons.d.mts. The revised local preview uses its own Icon.tsx and regenerates only the data and font assets. Chrome rendered the new Plus icon after regeneration, and the edited component was byte-for-byte identical. A JavaScript-only React 18 fixture rendered the JSX scaffold without TypeScript.

- [x] **R3a · Scaffold the app component once.** Propose a React component path option such as --react-component ./src/components/Icon.tsx. Use .tsx for TypeScript or .jsx for JavaScript. Create a normal JSX component that delegates rendering to the shared package Icon, imports the generated stylesheet and metadata, and re-exports IconName. Applications import from their chosen component path. Keep the CLI and API option consistent.
- [x] **R3b · Regenerate icon data.** Write project-local icon names and codepoints alongside the font assets. Emit TypeScript with literal values for a .tsx component and JavaScript for a .jsx component. TypeScript narrows the wrapper prop from those names. When React output is requested, document the stylesheet and metadata paths.
- [x] **R3c · Preserve edits on rerun.** Create the component only when its chosen file does not exist, using exclusive file creation. Regenerate the font, stylesheet, and icon data each run. Verify that changing the wrapper's JSX, props, or styling survives byte-for-byte when a new SVG is added. Verify the new name still appears in the rendered set and TypeScript suggestions.
- [x] **R5a · Exercise both source modes.** Update the Vite preview to import from its local Icon component. Verify TypeScript and JavaScript projects, custom font names, and output in a folder different from the component directory. The revised preview was reviewed before the feature branch was pushed.

Proposed usage in a Vite React app:

```tsx
import { Icon, IconName } from './components/Icon';

<Icon iconName={IconName.ArrowLeft} />
```

Release status: v0.3.0 is published on npm and GitHub. npm latest matches the verified tarball and the GitHub Release uses the annotated tag on master commit eebae2b. The final audit found five moderate entries and zero high or critical entries.

## v0.4.0 (released) · Configure generation per project

Ship configuration and predictable regeneration together.

- [x] **C1 · Read a project config file.** Support the existing input, output, and font format options. Document precedence and test that an explicit CLI flag overrides the file.
- [ ] **C2 · Offer enum output.** Keep the JS object with declarations as the default. Prototype opt-in enum output and verify both JS and TS apps can import its runtime values.
- [ ] **C3 · Configure project wrapper generation.** Propose enabling the local wrapper by default and allowing font-only projects to disable it. Verify both settings with the same SVG folder.
- [ ] **C4 · Select font formats.** Verify the config emits exactly the requested formats and that CSS references only those assets. The notebook raises a possible three-format preset. Choose the formats and compatibility policy during B3.
- [ ] **C5 · Configure a CSS class prefix.** Test two icon sets with overlapping names in one app. Confirm whether the prefix should also apply to exported constants.

- [ ] **C6 · Stage npm releases from GitHub Actions.** Build from the annotated tag, stage the tested package for maintainer approval, and verify the npm archive before publishing the GitHub Release. PR #6 merged into release/v0.4.0. The first hosted staging run failed npm authentication. Verify the Trusted Publisher connection before the next release.

Release status: v0.4.0 is published on npm and GitHub. PR #10 shipped stable glyph mappings, and PR #11 merged the release into master. GitHub Actions built the archive. The archive was staged using local npm authentication and the maintainer approved publication. Verify the Trusted Publisher setup before the next release. Unchecked scope items remain in the backlog.

### Predictable builds

- [x] **B1 · Preserve glyph mappings.** Test additions, deletions, and renames against an existing font and document how saved mappings behave.
- [ ] **B2 · Improve input errors.** Pick a reported configuration or SVG error and make its cause and remedy clear through the CLI and API.
- [ ] **B3 · Review output defaults.** Check font formats against supported consumers and document the existing JSON fields before promising a stable metadata format.

## v0.5.0 (released) · Local development gallery

Add a local gallery with `icon-gen dev`. Use the same project config and package Icon renderer as the app.

### 1. Browse and copy

- [x] **G1 · Start `icon-gen dev`.** Read the existing config, bind the server to loopback, and print a URL that opens locally. Implementation is in [PR #12](https://github.com/GarikHarutyunyan/re-svg/pull/12).
- [x] **G2 · Render the icon grid.** Show the generated glyphs and their names using the package Icon and generated font. Keep the + button in the first cell even when there are zero icons.
- [x] **G3 · Copy an icon name.** Click or keyboard-activate one tile and verify the clipboard contains its exact `iconName` string. Show copied feedback.

### 2. Prepare a batch

- [x] **G4 · Select multiple SVGs.** The + button opens a picker that accepts multiple files and filters it to SVGs.
- [x] **G5 · Drop multiple files onto the grid.** A drop opens the same filename review dialog as the picker.
- [x] **G6 · Edit filenames row by row.** In the dialog show the source filename, an editable name, and the resulting icon ID. Keep the `.svg` extension. Let the user remove individual rows or cancel the entire batch.
- [x] **G7 · Validate SVG contents.** Check extension and SVG contents on the server. Show a row-level error for invalid or unsupported files and disable confirmation until they are removed or replaced.
- [x] **G8 · Validate the final names.** Use the generator's icon ID rules to flag names that collide with existing icons or another row. Reject names that escape the input folder.

### 3. Import and refresh

- [x] **G9 · Copy files on confirmation.** Recheck names against the current input folder, then save the files under the approved names. Verify that existing SVGs and canceled batches are untouched. Restrict the import endpoint to the local gallery origin.
- [x] **G10 · Regenerate once per batch.** Serialize overlapping imports. Verify an approved two-file batch invokes the generator once. On failure, preserve the last working grid and make retry safe from partial imports.
- [x] **G11 · Refresh the gallery automatically.** After successful generation, reload the names, stylesheet, and font together. Verify the two new glyphs render and can be copied without reloading the page.
- [x] **G12 · Save newest-first order.** Persist the batch in which each icon ID first appeared, including CLI builds. Keep existing icons without history in a baseline batch. Verify restart and regeneration preserve the order, with the + tile always first.

### 4. Verify the release

- [x] **G13 · Test the full flow in the React preview.** Drop two SVGs, rename both, confirm, and verify the filenames, actual glyphs, newest-first order, and copied names. Also try canceling and submitting a batch with a conflict.
- [x] **G14 · Document setup without generated HTML.** Show `"assetTypes": ["css", "json"]` in the gallery example. Verify the gallery opens with those settings and HTML can still be requested explicitly. Keep the current default for existing projects.
- [x] **G15 · Verify npm staging.** Check the Trusted Publisher setup and the staging workflow before shipping. Keep the maintainer approval step.

## v0.6.0 (released) · Simplify generation and gallery internals

### Iteration 1 · Share configuration and remove obsolete compatibility paths

**Goal.** Use the same defaults across the CLI, API and gallery. Keep current project settings, editable wrappers and saved glyph mappings intact. Drop legacy aliases and file migration logic.

**Scope.** D1 and D2 on `feature/shared-config` targeting `release/v0.6.0`.

#### D1 · Verify current behavior

- [x] **D1.1 · Check outputs.** Compare CLI and API font formats, relative CSS URLs, assets and glyphs.
- [x] **D1.2 · Check config.** Test nested React settings, paths and CLI overrides. Reject flat React config aliases.
- [x] **D1.3 · Check gallery imports.** Verify empty format selections, required CSS, edited wrappers and stable saved mappings.

#### D2 · Share settings and simplify file handling

- [x] **D2.1 · Centralize defaults.** Share browser-safe defaults and isolate format arrays between runs.
- [x] **D2.2 · Resolve generation options.** Keep path and format handling independent of file access.
- [x] **D2.3 · Update the API.** Use current type names. Read assignments only from saved mappings and clean only recorded assets.
- [x] **D2.4 · Update the CLI.** Use the shared URL prefix and omit implicit formats and prefix from starter config.
- [x] **D2.5 · Update the gallery.** Use the current gallery state and shared defaults. Validate React paths without generating component source.

**Local implementation, December 15, 2026.** D1–D11 are implemented on `feature/shared-config`. No commit, push, PR or release yet. Mapping reserves deleted slots and supports external storage. Inventory records ownership for safe cleanup. Gallery state records active glyphs, order and hashes from the latest successful run. Keep these separate. The browser receives only display data and a font URL.

**Verification.** Windows Node 24 passed 82 tests with one symlink test skipped due to permissions. Verified clean offline npm ci and package build. Tested the same demo, two imports and config saves using the packed CLI and Vite proxy on the release baseline and the current changes. Temporary archive comparisons went from 114,892 to 97,588 bytes. The built browser gallery displayed new icons first and restored focus. Simulated failures confirmed editable uploads survive rejection, a failed refresh retries without submitting again, and a config conflict preserves edits until reload. All three copy formats have unit coverage.

**Upgrade checks.** For v0.6.0, remove retired formats and update the editable wrapper import to IIconProps. The original preview remains on v0.4.0. See iteration 7 for current results.

**Before release.** Verify the hosted Node 22 and 24 matrix on Windows and Ubuntu, including symlink coverage. Check clipboard behavior in a focused browser. Review Fantasticon's transitive glob 11.1.0 and 13.0.7 deprecation warnings, then bump the package and lockfile together. Keep npm staging and manual approval.

### v0.6.0 cleanup scope and delivery order

Gallery simplification **ships in v0.6.0**. Keep the existing ticket IDs. Implement D5 and D6 together, then D7, D3, D4 and finally D8 and D9. Start each feature from `release/v0.6.0` after its prerequisites merge. The branch names below are suggestions for future work.

### Iteration 1B · Remove redundant output in v0.6.0

- [x] **D10.1** Default both CLI and API to WOFF2 and CSS. Use shared defaults for the form and demo. Keep React files when requested.
- [x] **D10.2** Superseded by D12. Keep explicit WOFF and TTF alongside WOFF2.
- [x] **D10.3** Document how to request previous formats. Check reruns preserve user files and mapping history.
- [x] **D11.1** Review the three internal state files. Keep independently configured mappings, ownership checks and gallery ordering wherever merging would compromise recovery. Remove redundant reads and data transfers.
- [x] **D11.2** Audit dependencies, obsolete entry points and package contents after D5–D7. Keep Vite development-only and verify demo and dev from the archive.

Deliver D10 first, then D5–D6 together, D7 and the final D11 audit. Do not add compatibility routes or duplicate build pipelines.

### Iteration 2 · One React gallery for Vite, dev and demo

**Outcome.** A developer approves a batch of SVGs and sees the new icons in the same gallery, with the correct glyphs, scroll position and keyboard focus. Vite and the installed CLI use the same React entry point and data flow. Suggested branch `feature/simplify-gallery`.

**Removed in this iteration.** Separate startup modules, per-revision scripts and stylesheets, Base64 fonts, four retained builds and full React remounts.

**Current flow.** Mount once. The React app calls `host.loadGallery(signal)` on first use and after successful mutations. The browser host fetches `GET /api/gallery`. The response describes the icons and the current preview font. The browser loads the verified font separately. React updates its data in place. Vite keeps Fast Refresh and its loopback API proxy. The installed package serves prebuilt assets without a runtime bundler.

#### D5 · Separate the application, gallery data and preview font

- [x] **D5.1 · Establish the baseline.** Run the same small project through Vite and the packed CLI. Capture the routes and requests for initial load, a two-file import and a config save. Check `icon-gen demo` too. Use the same fixture for the final comparison.
- [x] **D5.2 · Define one typed response.** Update `src/gallery/gallery-host.ts`, `src/gallery/browser-host.ts` and the gallery data types. Add `loadGallery(signal?)` to `IGalleryHost`. Return the font family, active codepoints, batch order, optional React names, copy mode, warnings and an optional preview font descriptor. Keep filesystem paths, the asset inventory and Node dependencies out of the gallery response. Test a fake host and cancellation.
- [x] **D5.3 · Select a verified font.** In `src/gallery-build.ts`, intersect the configured formats with the latest successful generation's recorded font hashes. Prefer WOFF2, then WOFF, then another supported web format. Skip missing, changed and stale files. Return a useful regeneration message if icons exist without a usable font. Keep the user's generation formats and older files on disk unchanged.
- [x] **D5.4 · Serve the font separately.** Add a loopback route such as `GET /api/fonts/<hash>.woff2` to `src/gallery-server.ts`. Match the current descriptor exactly and serve only its verified bytes. Use the proper MIME type, support HEAD, reject unknown hashes and arbitrary paths, and never serve new bytes under an old URL. Reuse Vite's existing `/api` proxy. Test changed bytes, invalid routes, stale URLs and untrusted hosts.
- [x] **D5.5 · Build one static app.** Consolidate `src/gallery/index.html`, `src/gallery/dev-entry.ts`, `src/gallery-client.tsx` and the inline HTML in `src/gallery-server.ts`. Have Vite emit the HTML, JS and CSS into `lib/gallery-assets`. Serve the same shell at `/` and `/config` with working deep links. Restrict static serving to packaged assets. Confirm the npm archive includes every referenced file and works without Vite installed.
- [x] **D5.6 · Remove the obsolete delivery code after D6 works.** Delete runtime-generated gallery JS, per-revision stylesheets, Base64 font strings, the four-build map and `/build/<revision>/gallery.*` handlers. Remove the old response fields once both entry points have switched. Keep only current gallery data and the selected font. Confirm that repeated imports create no new application scripts or stylesheet links.

#### D6 · Update React state without remounting

- [x] **D6.1 · Mount once.** Create one React root at startup. Move gallery loading, retry and cancellation into a small React hook or the page component. Keep the shared host injectable for VS Code. Remove the DOM `unmountGallery` property and the Vite-only reload override. Test loading, empty data and an initial load failure.
- [x] **D6.2 · Coordinate font and data changes.** Load the next preview font with the browser FontFace API or one managed font rule. Use a distinct family per font hash so the previous face cannot win. Keep the package Icon renderer and the project's actual font name for generated code. Release superseded faces. Ignore late requests. Test a slow old response arriving after a new one.
- [x] **D6.3 · Refresh once per successful import.** In `GalleryApp.tsx`, keep review and upload as separate actions. On success close the dialog, clear the submitted batch and request fresh gallery data once. Remove `refreshGallery(revision)`, dynamic imports and revision-only response handling. Preserve the add tile, newest-first order, all copy modes, current section, scroll position and focus on the initiating control.
- [x] **D6.4 · Separate import errors from refresh errors.** A failed import keeps the editable rows and the last working grid. If files were already saved but refresh fails, say so and offer a data-only retry. Never submit the SVGs twice. Test both failures plus cancellation, overlapping requests and a stale font URL during another import.
- [x] **D6.5 · Keep config and gallery synchronized.** A successful save updates the server's active settings without generating files. Reload gallery data when returning to Gallery. Verify copy behavior changes immediately, changed paths apply on the next import, and the missing-mapping warning appears before confirmation. Preserve conflict detection for external config edits.

**Iteration 2 acceptance checks**

- [x] Update `test/gallery-build.test.ts`, `test/gallery-server.test.ts` and `test/gallery-host.test.ts` to check the data and font contracts. Replace assertions about generated scripts and Base64 with assertions about returned data, verified bytes and old route removal.
- [ ] Exercise Vite with its API proxy, a packed `icon-gen dev` and `icon-gen demo`. Open both tabs directly. Import two SVGs, rename one, copy each supported representation and repeat the import workflow with another batch. Confirm one generation per approved batch, correct rendered glyphs, no document reload and no React root replacement.
- [x] Regenerate WOFF2, add an SVG and generate WOFF only, then restore default formats. Verify the old WOFF2 never wins. Remove or modify the current font and check the recovery message. Preserve the existing mapping, edited project wrapper and unrelated files.
- [x] Check that loopback binding, Host and Origin validation, upload limits, duplicate checks, serialized mutations, rollback and config version checks still work. Update README and contributor instructions for any changed setup or routes.

### Iteration 3 · Simplify the Config tab

Suggested branch `feature/typed-gallery-config`. Build on the shared defaults from D2 and host contract from D6.

- [x] **D7.1 · Define the draft.** Put component-specific types in `ConfigEditor.types.ts`. Represent nested React options, copy mode and format choices explicitly. Preserve relative paths, `fontsUrl: ""`, absent values and empty arrays. Never write resolved absolute paths or implicit defaults into the project file.
- [x] **D7.2 · Parse once per load.** In `ConfigEditor.config.ts`, convert the file to a typed draft on load and serialize on save. Unit-test round trips for omitted, custom and empty format lists, a custom component path and clearing optional fields. Keep final validation on the server.
- [x] **D7.3 · Reduce component responsibilities.** Move load, save, dirty state, cancellation and conflict handling into `useProjectConfig`. Keep fields and handlers in the component. Remove JSON parsing and stringifying during typing. Keep text paths in the browser and the optional `pickDirectory` capability for another host.
- [x] **D7.4 · Check real edits.** Save, reload and compare the file. Verify failed saves preserve edits, external changes cannot be overwritten silently, warnings clear when resolved and saving alone creates no fonts. Test through a fake host and the running gallery.

### Iteration 4 · Isolate Fantasticon

Suggested branch `feature/font-generator-adapter`.

- [x] **D3.1 · Centralize generator-specific code.** Locate direct Fantasticon imports, format conversions and generator-specific errors in generation and gallery validation. Move them into one internal adapter. Keep discovery, rendering and supported-format checks available to their callers.
- [x] **D3.2 · Verify output parity.** Compare D1 fixtures for Windows paths, nested SVGs, mixed viewBox sizes, empty inputs and reruns. Preserve normalization, glyph IDs, codepoints and generated React files. Keep mapping policy, locks and file publishing outside the adapter. Defer replacing the generator to the research milestone.

### Iteration 5 · Share safe file publishing

Suggested branch `feature/shared-publishing`. Reuse D3 and the ownership checks from iteration 1.

- [x] **D4.1 · Describe one generation result.** List the actual outputs, mapping, inventory and gallery state for the batch. Let the gallery add approved source SVGs. Replace the gallery's duplicate extension list and staged inventory scan with this result.
- [x] **D4.2 · Validate before writing.** Share destination checks across CLI, API and gallery. Check live ownership before publication, preserve edited wrappers and use exclusive creation for new files. Test a collision at the last destination and an existing `package.json`.
- [x] **D4.3 · Share commit and rollback.** Reuse lock ordering and temporary file handling. Simulate failures midway through source, asset and state writes. Restore the previous usable generation, remove only files created by the failed batch, release locks and report any restoration failures.
- [x] **D4.4 · Verify both entry points.** Run CLI generation followed by gallery import and the reverse order. Check custom mappings, two fonts sharing an output folder, removal of the final SVG, failed refresh and retry. Remove duplicate publishing code only after these checks pass.

### Iteration 6 · Make development checks repeatable

- [x] **D8.1 · Track a verified npm lockfile.** Review the ignore rule and generate the lockfile from the intended dependencies. Validate a clean install and package build.
- [x] **D8.2 · Use `npm ci` in CI.** Check the test and release workflows on supported Node versions. Keep the packed consumer smoke test and maintainer approval step.
- [x] **D9.1 · Evaluate lint and formatting rules.** Compare ESLint and Prettier with `CODE_GUIDELINES.md`, especially TSX handlers, interfaces and spacing. Document rules that still require review. Avoid a repository-wide formatting diff in functional PRs.
- [x] **D9.2 · Automate agreed checks.** Run the same checks locally and in CI. Confirm violations fail with actionable messages and generated assets stay excluded.

### Iteration 7 · Reduce the product surface before v0.6.0

This pass supersedes D10.2 and the earlier EOT workaround. Measure all source including new files against the previous 2,600 lines including Vite. Keep the React workflow, font-only CLI and API, stable slots and editable scaffolds.

- [x] **D12.1** Support WOFF2, WOFF and TTF only. Reject removed EOT and SVG font targets before writing. Keep SVG inputs. Remove the EOT workaround and direct converter dependency.
- [x] **D12.2** Keep CSS and project-specific JS/TS icon data. Retire HTML preview, public JSON, generator TS enums, SCSS and Sass. Preserve private state and user files. Reject obsolete options with actionable errors.
- [x] **D13** Simplify the editor with explicit supported choices. Preserve omitted and empty selections, paths, copy modes, optional picker and conflict recovery. Share format definitions with validation.
- [x] **D14** Simplify routing, request validation and import handling. Keep the shared host, verified font delivery, loopback checks, request limits, serialized writes and rollback. Reuse project configuration for the demo.
- [x] **D15** Review state consolidation against recovery and tamper protection. Remove the custom lint implementation while keeping documented guidelines, typechecking and unit tests.
- [x] **D16** Update migration docs, release notes and fixtures. Verify clean installation, tests, packed JS and TS usage and browser workflows. Recount production source and record remaining release checks. Leave changes uncommitted.

**Iteration 7 results, December 16, 2026.** Source including Vite dropped from 2,600 to 2,388 lines, counting untracked source. The npm dry run produced 29 files and 96.3 kB. Tests passed on Windows Node 24 with 77 passes and one skipped symlink test. Verified a clean offline install, a JS build and a migrated copy of the React preview. The browser saved empty and multiple font selections, enforced React CSS and restored implicit defaults. Older outputs are left on disk. Do not distribute previous EOT assets. Fantasticon still brings ttf2eot transitively.

Keep codepoints, gallery state and asset inventory separate. The mapping can be external, inventory preserves ownership across format switches, and gallery hashes identify just the latest generation. Combining the latter two requires a migration and couples preview recovery to write safety. No commit or release yet.

### v0.6.0 review follow-up

- [x] **D17** Share the missing mapping warning across generation, Config and upload review. Test recovery when only the asset inventory survives.
- [x] **D18** Allow explicit codepointsFile at the retired public JSON path. Keep default discovery disabled, reject non-JSON and reserved state paths, and test migration.

Review follow-up verified on Windows with Node 24. The build succeeded and 79 tests passed, with one Windows symlink test skipped. The local npm script selected Node 18 for Vite, so the build and test steps were run directly with Node 24.

### v0.6.0 release checks

Run `npm test`, cover every changed utility and review the full diff against the target branch before each PR. Repeat the review after fixes. Verify Windows and Ubuntu on Node 22 and 24. Test the packed package in the React preview and a JS consumer. Include the iteration 1 breaking changes in release notes. Follow `AGENTS.md` and `RELEASING.md` for the version bump, merge, tag and publication. Recheck npm Trusted Publisher staging from C6 and retain maintainer approval.

The first VS Code preview follows npm v1.0.0 stable. Keep the shared interface usable without adding extension code, a new server framework or a state management dependency to this release.

## v0.7.0 (released) · Project organization and bug fixes

Published on [npm](https://www.npmjs.com/package/re-svg-pack/v/0.7.0) and [GitHub](https://github.com/GarikHarutyunyan/re-svg/releases/tag/v0.7.0) from master merge `2c1a5f0` (PR #20). The release workflow verified the npm archive against the staged package.

### Iteration 1 · File structure

Keep the public entry points in `src/`. All folders below are relative to `src/`.

- [x] **FS1** Group project and generation configuration under `config/`.
- [x] **FS2** Group font generation, glyph IDs, codepoints, font state and generated assets under `generator/`.
- [x] **FS3** Move file publishing and atomic writes into `filesystem/`.
- [x] **FS4** Move React component generation into `react/` alongside the existing renderer.
- [x] **FS5** Move the gallery server, build and import modules into `gallery/server/`. Move shared copy logic into `gallery/`.
- [x] **FS6** Update imports, npm packaging rules, gallery asset resolution and test references. Verify the packed package includes the nested runtime modules and required declarations.
- [x] **FS7 · Remove the demo command.** Remove `icon-gen demo`, its registration, the demo module and demo-only fixtures and tests. Remove unused demo assets only after checking for other consumers. Replace demo onboarding in the README with the configured-project quickstart and `icon-gen dev`, and document the removal in v0.7.0 release notes. Verify packed CLI help omits demo, invoking it reports an unknown command, and configured generation and gallery startup still work.

- [x] **FS8 · Apply coding standards.** Review existing components, hooks and React scaffold templates against `CODE_GUIDELINES.md`. Move logic out of JSX, group consecutive state declarations and separate final returns. Apply predicate names to boolean variables throughout the project. Preserve public contracts and existing user wrappers. Move component styles out of the shared gallery stylesheet into each component’s own `ComponentName.module.css`. Use PascalCase classes and custom properties, access classes through `styles.Button` syntax and check the gallery, Config and upload dialog for visual regressions. Add `clsx` and use it outside JSX wherever multiple class names are combined. Run the full suite and verify upload confirmation stays disabled while busy, closed, incomplete or invalid and enables for a complete valid review when open and idle.

### Iteration 2 · Bug fixes

These issues also exist in v0.5.0.

- [x] **HF1 · Guard upload approvals.** Bind review to the active config version in the shared host. Inside the queued import, reject changed settings or disk drift before writing. Show a conflict and require another review. Test two tabs, external edits and unchanged approval. A rejected batch must leave both folders untouched.
- [x] **HF2 · Keep JS and TS icon data consistent.** On language switches, reconcile the old sibling data module in the same rollback-safe publication. Preserve modified or untracked files and report conflicts. Test both directions, empty input and repeated switches with a real Vite build. Runtime names must match autocomplete.
- [x] **HF3 · Explain component renames.** Warn when changing the configured name for an existing wrapper. Explain that copied JSX uses the configured name and the developer must align the export. Preserve custom code. Test unchanged paths and fresh scaffolds.

### Iteration 3 · Release verification

- [x] **HF4 · Verify and ship.** Run the full suite and verify font generation and React rendering in JS and TS consumers of the packed package. Test gallery startup, config changes, uploads and copying. Review dependency warnings, update the package and lockfile to v0.7.0, prepare release notes, tag the master merge and stage npm for maintainer approval.

## v0.8.0 (released) · SVG diagnostics and recovery

Released as `v0.8.0` at `ea7463b`.

- [x] Add a linked npm version badge to the README (e0856f4).

### PR 1 · Explain SVG failures before generation

- [x] **U1 · Share SVG checks.** Test valid files, malformed XML, wrong roots, unexpected namespaces and doctypes. Explain each failure and suggest a fix. Check which files v0.7.0 accepts before applying gallery restrictions to CLI and Node users.
- [x] **U2 · Check the entire batch.** Report failing relative paths in stable order before writing output. Test that failed CLI and Node runs preserve generated files and glyph mappings.

### PR 2 · Explain failures in the gallery

- [x] **U3 · Show errors beside each upload.** Preserve rename and collision feedback. Block invalid batches and recheck files on import.
- [x] **U4 · Verify recovery.** Test mixed batches, corrected retries and direct import requests. Check for partial writes and verify existing glyph IDs stay stable.

- [x] **U7a · Verify and document diagnostics.** Update the README and release notes with examples of failures and corrected retries. Run `npm test` and `npm run test:pack`.

## v1.0.0 (released) · Stable release

Release status: v1.0.0 is published on npm and GitHub. PR #30 merged into master at `1db76a4fd33d53399677e239ad3b324f50658fe4`, and the annotated `v1.0.0` tag points to that merge commit. npm `latest` resolves to `1.0.0`; the regular GitHub Release was published on December 20, 2026. DEV1–DEV3 are internal verification tooling only. These checks absorb T1–T7. Shared search starts with the VS Code preview after stable. Browser search and watch mode ship in npm v1.1.0.

### PR 1 · Support release candidates (GA3)

- [x] Align AGENTS.md, RELEASING.md, release-note extraction and both workflow jobs on stable and `vX.Y.Z-rc.N` tags. Reject malformed tags and manifest mismatches. Test adjacent stable and RC headings so each release gets only its own notes.
- [x] Stage candidates under npm `next` and mark GitHub releases as prereleases. Keep stable releases on `latest`. Test both paths without publishing. Preserve annotated-tag verification, draft archive checks, maintainer approval and npm integrity verification.

### PR 2 · Review compatibility and draft the upgrade guide (GA2 preparation)

- [x] Review CLI, config, Node and React contracts. Decide on `assetTypes` before cutting the candidate. Retain it for existing font-only projects. Record breaking decisions and draft upgrade steps from v0.8.0.
- [x] Record gaps in reusing config, gallery data, SVG review, imports and generation independently of HTTP for the read-only preview and CLI-based integrations. Defer editor implementation.

#### v1.0 public API review

v1.0.0 preserves the v0.8.0 public contracts. See the [upgrade guide](../../README.md#upgrading-from-v080-to-v100).

##### Compatibility decisions

| Surface | Contract to preserve |
| --- | --- |
| CLI | Keep `icon-gen`, `icon-gen dev` and the [documented flags](../../README.md#cli-usage). CLI flags override saved options for one run. Resolve flag paths from the working directory and JSON paths from the config file. |
| Project config | Keep `re-svg.config.json`, nested `react.componentPath` and `react.componentName`, and `gallery.copyOnClick`. Preserve explicit format lists and the default WOFF2 and CSS output. |
| Node | Keep named and default `generateIconFont` and the `IIconFontConfig` type at `re-svg-pack`. The caller passes both directories and flat React options. Generation returns `Promise<void>` and rejects on failure. |
| React | Keep `Icon` and `IIconProps` at `re-svg-pack/react`. The project wrapper supplies font data and exports `IconName`. Preserve existing wrappers, including customized exports. |
| Glyphs | Retain assignments for unchanged IDs and reserve removed IDs in the saved mapping. Preserve support for an explicit `codepointsFile`. Keep internal inventory and gallery formats private. |

**Retain `assetTypes` in JSON and Node.** Removing it would take away the existing way to generate fonts without a stylesheet. An omitted value defaults to CSS. An empty array suppresses CSS for font-only generation. A configured React wrapper requires CSS. The CLI's `--formats` flag selects font formats only.

##### Reuse outside the HTTP server

Of the operations below, only generation is currently exposed through the public Node API. The other functions below are internal implementation details. Keep editor implementation and new exports outside this release.

| Operation | Existing implementation | Remaining work for editor integration |
| --- | --- | --- |
| Read and save config | `readProjectConfig` and `parseProjectConfig` work on files and strings. | Extract gallery setup and saving from `startGallery`. Preserve conflict checks, mapping warnings and validation before writes. |
| Read gallery data | `buildGallery` returns display data and verified font bytes. | Separate the browser's `/api/fonts/` URL from the font identity and let each host provide its own resource URL. |
| Review SVGs | `reviewUploads` checks SVGs, names and collisions without HTTP. | Share request shape and batch limits across hosts. Bind the review to the config version so a stale approval cannot import into a new destination. |
| Import a batch | `importUploads` revalidates under generation locks and accepts refresh and freshness callbacks. | Share the queue, version checks and refresh behavior. Return conflicts and per-file errors independently of HTTP status codes. |
| Generate assets | `generateIconFont` already works without a server. | Invoke it through the existing project CLI. Coordinate runs with imports and verify mapping preservation and recovery using the same fixtures across hosts. |

For V1–V7, test the browser and editor against the same project before committing to a public integration API. Include a rejected batch with unchanged files, a config edit between review and import, and a successful retry. Verify the proposed entry point from a packed consumer without deep imports.

### Pre-v1.0 cleanup · CL1–CL4

- [x] **CL1 · Remove unused production code.** Move the test-only mapping reader into tests and drop the unused return property from `fontPaths`.
- [x] **CL2 · Simplify historical tests.** Check unknown commands, unsupported formats, user-owned files and explicit mappings through current behavior.
- [x] **CL3 · Shorten the README.** Link to the v0.6.0 migration notes and retain warnings about EOT files and saved mappings.
- [x] **CL4 · Review old gallery state.** Verify that missing font hashes prevent serving an unverified font and that regeneration restores the preview without losing icon history.

Local verification on `feature/pre-v1-cleanup` passed with 86 tests, one Windows symlink skip and a 30-file package dry run. Retain optional `fontHashes` so the gallery can recover saved icon history without serving unverified fonts. PR #28 merged into `release/v1.0.0-rc.1` after all four CI checks passed.

### Minimal development playground and release verification · DEV1–DEV3

Use the repository playground for local Gallery and Config development. Use isolated copies of the standalone `react-preview` project for React release rehearsals. Keep checkout-only links and aliases out of the packed consumer. No separate release is required.

- [x] **DEV1 · Reuse the user-facing gallery.** Run the same Gallery and Config entry point as `icon-gen dev` without a sibling checkout, global link, published package install or embedded React preview.
- [x] **DEV2 · Create a repeatable sample project.** Commit a small set of original SVGs and a `re-svg.config.json` template. Create an isolated, ignored working copy on first use. Run the actual generator there and verify displayed names and glyphs match the generated mappings. Keep edits across restarts, document how to reset only the sample data and verify other projects remain untouched.
- [x] **DEV3 · Development mode from the repository root.** After dependency installation, `npm start` loads source directly without building the package, generates sample icons when needed, starts the loopback gallery backend and Vite, and connects them through the existing backend setting. Wait for readiness, print the URL and open it once with a headless opt-out. Test occupied ports, failed startup, Ctrl+C and immediate restart. Stop only processes owned by this run.

#### Manual playground checklist · DEV1–DEV3

Repeat these checks when changing the playground. Record the checkout, environment and any failures. Use a disposable sample for destructive cases.

- [ ] From a clean checkout, run `npm ci --ignore-scripts` and `npm run playground:prepare`. Confirm the wrapper, CSS, WOFF2 and mapping are generated under ignored `playground/sample/` without a global link or sibling app.
- [ ] Run `npm start`. Verify the URL responds before the browser opens once. Restart with `npm start -- --headless` and confirm no tab opens.
- [ ] Verify `npm start` shows only Gallery and Config. Compare glyphs, copied values and font loading with `icon-gen dev` and the saved mapping.
- [ ] Import an SVG through Gallery. Check the new icon in Gallery and confirm existing codepoints stay fixed. Try one icon and an empty set, then regenerate.
- [ ] Edit the wrapper, an SVG and a supported format setting. Restart and verify edits and deletions persist. Check the template and unrelated projects remain unchanged.
- [ ] Try a busy port, a malformed SVG and an output path outside the sample. Check failures leave other servers and files intact. Restore valid inputs, stop with Ctrl+C and immediately restart.
- [ ] With servers stopped, move only `playground/sample/` to a backup outside the checkout. Prepare again and verify the starter icons return.
- [ ] Run `npm test` and `npm run test:pack`. Check the package file list for playground code, templates and sample data.

Local verification on `feature/playground-foundation` covered sample isolation, imported glyphs in Chrome, empty and single-icon sets, `npm start`, `npm start -- --headless`, port conflicts, Ctrl+C and restart. The browser launch probe recorded one request. PR #29 merged into `release/v1.0.0-rc.1`.

Use the existing `react-preview` app for GA1, GA4, GA2 examples and GA3 archive checks. Keep GA5 separate so a clean installation cannot hide lost mappings or wrapper edits.

### Release rehearsal · react-preview (GA1, GA4)

Run `npm pack` once from the release checkout. If the release archive already exists, reuse it unchanged. Record the tarball version and SHA-256 checksum. Use the same archive for every check below.

PR #27 was closed without merging. Keep this checklist in the roadmap. No separate browser test framework, package dependency or additional CI job is required.

- [x] Rehearse the current branch in isolated TSX and JSX copies of the workspace `react-preview`. Start with its app, styles and scripts, a single `arrow-left.svg` and fresh wrappers. Exclude dependencies, old generated files and links. Replace the old package pin with the packed archive. Omit the legacy format list (including EOT) and URL override. For JSX, use a JSX entry and wrapper and remove TS-only syntax.
- [x] Run the installed CLI with the preview config. Verify default WOFF2 and CSS, build both previews and check actual custom font rendering in Chrome. Import `check.svg` through the packaged gallery, rebuild and confirm both names render with distinct glyphs. Verify the original codepoint stays fixed and TypeScript rejects an unknown name.
- [x] Repeat both checks manually on the stable v1.0.0 archive. In each isolated copy run `npm install --ignore-scripts <absolute-path-to-tarball>`. Verify the installed version and resolved package path under the local `node_modules`. Run `npx --no-install icon-gen` and `npx --no-install icon-gen dev`. Check gallery names and copying, then verify both glyphs in React after import and regeneration. Record results, stop the servers and remove only the temporary copies. Do not use `link:local` for this check.

Initial rehearsal at `d9b8428` passed on Node 24 with the current `0.8.0` manifest. Archive SHA-256 `971d5ceed3cbe7608ff6c328997c470e8d9f10620354671c1af0864bb896c19c`. Both previews retained ArrowLeft U+F101 and added Check U+F102. TypeScript rejected `removed-icon` with TS2322.

### Release rehearsal · Upgrade from v0.8.0 (GA5)

- [x] In separate JSX and TSX copies of `react-preview`, install published `re-svg-pack@0.8.0`. Generate ArrowLeft and Check with explicit WOFF2, WOFF, TTF and CSS, a relative font URL and a separate `saved.json` mapping. Add a visible-in-DOM `data-preview="custom"` attribute to the generated wrapper.
- [x] Install the branch archive in place. Verify the installed archive integrity and CLI version. Add `add.svg` so it sorts first. Regenerate twice. After each run compare config and wrapper bytes, codepoints and generated formats. Build both previews and check Chrome uses the custom font and retains the wrapper attribute.
- [x] Repeat the upgrade from published v0.8.0 with the exact stable v1.0.0 archive and record its checksum before release.

At `d9b8428`, both previews passed on Node 24 with the branch archive listed above and separately with a temporary copy whose manifest version was set to `1.0.0-rc.1`. The latter simulated the version transition only. ArrowLeft and Check kept U+F101 and U+F102. Add received U+F103 and all three mappings survived the second generation. npm reported deprecation warnings for glob 11.1.0 and 13.0.7 for GA3 review.

### Release PR · Verify the stable archive (GA3)

- [x] **GA2 · Document the stable API.** The README covers CLI flags, config, Node exports, React props, generated names, mappings and the upgrade from v0.8.0.
- [x] Set both manifests to `1.0.0` and verify release notes select npm `latest` and a regular GitHub release.
- [x] Run the clean install, tests, packaging checks and CLI, JSX and TSX rehearsals on the same stable archive. The earlier playground check used a temporary port because 5173 was occupied. Reset restored six sample icons.
- [x] Merge PR #30 into master with a merge commit after review. Tag that commit with annotated `v1.0.0`. Check the staged archive and approve publication on npm.
- [x] Verify npm integrity, confirm `latest` resolves to 1.0.0 and finalize the regular GitHub release. Verified the published archive against registry SHA-512 integrity on December 20, 2026. Repeat the visual rehearsals for future releases.

Stable v1.0.0 local archive SHA-256 `d352a972f4468f8b7b2dbce32f02c21a25b52d6ea202dcadbcd116d687ca3d21`. Node 24 on Windows passed 86 tests with one skip. The 30-file archive excluded playground files. The installed CLI generated WOFF2 and CSS. Both clean JSX and TSX previews rendered custom glyphs in Chrome before and after import. TypeScript rejected an unknown name. Both upgrades from published v0.8.0 preserved config, wrapper edits and glyph mappings through two regenerations.

The production audit still reports four moderate dependency entries through glob and minimatch. The suggested generator update would require Node 24.14+, so retain Node 22 support and track upstream fixes.

## VS Code v0.1.0 · Read-only Marketplace preview · Released December 21, 2026 (UTC)

Start after npm v1.0.0 stable. DEV6–DEV8 can proceed independently. Use the playground sample project for local testing. Build in `extensions/vscode/` using shared gallery source. Browse existing generated assets without installing dependencies, running a CLI, starting a worker or server, or writing project files. Hide setup, import, generation and config editing. No dependency on npm v1.1.0 or v1.2.0.

**Release policy.** Publish the extension to the VS Code Marketplace through a separate workflow with its own version, changelog and tags such as `vscode-v0.1.0`. Keep npm tags such as `v1.2.0` separate. Document the tested npm range and minimum VS Code and Node versions per extension release. Ship extension-only fixes without republishing npm. Document Node requirements only for features that need an external runtime.

### Marketplace publication plan

The v0.2.0 preview followed v0.1.0 directly and kept the Command Palette entry alongside the Activity Bar.

| Extension version | Marketplace channel | Publish when |
| --- | --- | --- |
| v0.1.0 | Pre-release | Published on the [Marketplace](https://marketplace.visualstudio.com/items?itemName=GarikHarutyunyan.re-svg) and [GitHub](https://github.com/GarikHarutyunyan/re-svg/releases/tag/vscode-v0.1.0). |
| v0.2.0 | Pre-release | Published on the [Marketplace](https://marketplace.visualstudio.com/items?itemName=garikharutyunyan.re-svg) and [GitHub](https://github.com/GarikHarutyunyan/re-svg/releases/tag/vscode-v0.2.0). |
| v0.3.0 | Pre-release | Insert a React icon and its required import in one undoable edit. |
| v0.4.0 | Pre-release | Reassess scope after the earlier previews. |
| v1.0.0 | Stable | EXT20–EXT24 and cross-editor checks X1–X6 pass, including clean install, upgrade and uninstall. |

- [x] **Isolate release tags.** [PR #32](https://github.com/GarikHarutyunyan/re-svg/pull/32) squash-merged into `release/vscode-v0.1.0` at `e9b5dc9`. The npm workflow accepts numeric stable and RC tags. AGENTS.md and RELEASING.md document independent product versions and annotated merge tags. All four CI checks passed.
- [x] **Package the first preview.** [PR #33](https://github.com/GarikHarutyunyan/re-svg/pull/33) squash-merged into `release/vscode-v0.1.0` at `b3b49f3` after all four CI checks passed. The extension uses `garikharutyunyan.re-svg`. Keep the Bézier R SVG as the source and include only its 512×512 PNG in the VSIX.
  - [x] Document the gallery and filtered copy with two development-host screenshots. The Marketplace display name is Re Svg. Use `npm run package:vscode` locally and in CI.
  - [x] Install the local VSIX on VS Code 1.95.3 and 1.135.0. In an isolated 1.95.3 window, verify seven icons, padded uppercase search, keyboard refresh and copy, JSX paste, no matches, clearing the filter, and dark, light and high-contrast themes. The repository suite passed 97 tests with one Windows skip.
- [x] **Release VS Code v0.1.0.** [PR #34](https://github.com/GarikHarutyunyan/re-svg/pull/34) merged into `master` at `32bbc72`. The annotated tag `vscode-v0.1.0` triggered [preview staging](https://github.com/GarikHarutyunyan/re-svg/actions/runs/50669074738). Master tests passed and no npm release ran.
  - [x] Verified the staged VSIX checksum and installed it on VS Code 1.95.3 and 1.135.0. The npm 1.0.0 sample rendered seven icons. Search, refresh and JSX copy and paste passed on 1.95.3.
  - [x] Uploaded the tested VSIX manually. Marketplace validated the public pre-release. A clean profile installed `garikharutyunyan.re-svg@0.1.0` from Marketplace. Published the GitHub prerelease and confirmed `v1.0.0` remains Latest.

### Shared search and read-only access

- [ ] **U5 · Filter IDs.** Test case-insensitive substring matches, trimmed whitespace, original order and blank queries that restore all results.
- [ ] **U6 · Add accessible search.** Label the field, provide a clear action, report the result count and explain empty results. Keep Add SVGs available only in write-capable hosts and copy the original ID.
- [ ] **U7b · Verify and document search.** Test keyboard navigation, copying and filter retention on refresh. Document the preview in the extension README. Run shared tests and check the browser gallery still handles imports with an active filter.
- [x] **V1 · Prototype the shared gallery.** Render a real generated font and the project’s icon names in a VS Code Webview. Test search, copy, refresh and error reporting without starting an HTTP server. Confirm the browser gallery still works. Resolve any blockers before committing to the integration API.
- [x] **V2a · Define the read-only contract.** Document the config, gallery.json metadata and generated font subset consumed by the preview. Test real npm v1.0.0 JS and TS outputs with custom paths, names and copy settings. Bundle shared readers without importing private modules from the installed package.
- [ ] **V4 · Verify independent distribution.** Build the gallery UI for each host from shared source. Inspect the npm archive for accidental extension files and the VSIX for accidental generator dependencies. Test the preview against the published npm v1.0.0 package and rerun CLI and browser smoke tests without VS Code.

### V1 / V2a prototype status · December 20, 2026

[PR #31](https://github.com/GarikHarutyunyan/re-svg/pull/31) squash-merged into `release/vscode-v0.1.0` at `533ca5f` after PR #32. V1 and V2a are complete.

- Reused the shared icon grid, font loader and copy formatter in a read-only Webview with ID search, manual refresh and one tab per selected app. The reader bundles repository helpers, validates workspace boundaries and font hashes, and never loads consumer JavaScript or starts a CLI/server.
- Documented the npm 1.0.0 metadata and font contract in `extensions/vscode/READ_ONLY_CONTRACT.md`. Unit checks cover JSX/TSX generation with custom paths, names and copy settings, browser snapshot parity, stale/missing fonts, malformed metadata, empty sets, workspace/junction escapes and bridge cancellation/timeouts.
- Local review passed with 97 tests passing and one Windows skip. Both extension bundles built and the gallery server loaded from the extracted npm tarball. The host rejects stale copy requests while a refreshed font loads or after decoding fails. Simulated recovery passed.
- The rebuilt VS Code development host opened all seven playground icons. Searching for ` CHECK ` matched one icon, refresh preserved the filter, copy confirmed `<Icon iconName={IconName.Check} />`, and clearing search restored all seven.
- All four CI checks passed after integrating PR #32 into PR #31. The matrix builds the extension on Node 22 and 24 on Windows and Linux. Linux on Node 22 also loads the gallery server from the npm tarball.
- [ ] **0.1.0 documentation follow-up.** Link the [Marketplace preview](https://marketplace.visualstudio.com/items?itemName=GarikHarutyunyan.re-svg) from the root README. Mention the pre-release channel, generated assets and `Re Svg: Open Icon Gallery`. Add installation steps to the extension README. Keep npm versions and release notes unchanged.
- [ ] **Existing GitHub prerelease.** Add the Marketplace link, supported versions, gallery command and manual refresh instructions to the published 0.1.0 description. Keep the tag and VSIX unchanged.

### VS Code implementation and release

- [ ] **EXT01 · Open Icon Gallery.** Discover the selected app and its re-svg.config.json. Open one on-demand WebviewPanel per app in the active editor column. Reuse it until disposal. Show manual setup or regeneration instructions when prerequisites are missing.
- [ ] **EXT02 · Enforce read-only boundaries.** Allow only browsing, refresh and clipboard messages. Validate config paths and resolved resources against the selected workspace, including symlinks. Restrict Webview scripts and resources. Reject malformed messages, path escapes and cross-app access. Never execute workspace code.
- [ ] **EXT03 · Read generated assets locally.** Use the existing workspace-scoped reader. Resolve config, read gallery metadata and validate font bytes against the recorded hash. Pass verified font bytes to the Webview. Test missing, malformed, incompatible and partially written data without showing mismatched glyphs.
- [ ] **EXT04 · Browse and search.** Match the browser gallery’s newest-first order, ID filtering and glyph rendering. Test keyboard navigation, empty and error states, light and dark themes, and manual refresh after external CLI generation.
- [ ] **EXT04a · Match VS Code themes.** Bind gallery styles to VS Code Webview CSS variables. Switch between light, dark and high-contrast themes while filtering. Verify readable controls, visible focus, correct glyphs and retained state. Test tab reuse, switching to source, closing and reopening.
- [ ] **EXT05 · Copy from the gallery.** Respect configured copy formats. Verify both a name and JSX copied from filtered results paste correctly into another editor, including projects with a renamed Icon component.
- [x] **EXT06 · Publish the preview.** Released the read-only gallery for npm 1.0.0 projects. The [extension README](../../extensions/vscode/README.md) documents compatibility and scope. See the publication checklist above for verification results.

## Re Svg for VS Code · Releases after the preview

Keep the manifest, README, changelog, resources, tests and build in `extensions/vscode/`. Verify each VSIX against npm v1.0.0 projects. Publish each release independently.

### Extension v0.2.0 · Interactive VS Code preview · Released December 25, 2026 (UTC)

Published on the [Marketplace](https://marketplace.visualstudio.com/items?itemName=garikharutyunyan.re-svg) and [GitHub](https://github.com/GarikHarutyunyan/re-svg/releases/tag/vscode-v0.2.0). The npm package stays at 1.0.0. See the [approved design and interactive preview](https://chatgpt.com/space/page_d16dc70996e08191b19d8b7694478d0f).

- [x] **Clipboard reliability and project controller ([merged #35](https://github.com/GarikHarutyunyan/re-svg/pull/35)).** Show a refresh instruction only for stale copies. Test slow and failed font decoding with a mocked clipboard, then recover with the new copy settings. Share one verified snapshot and revision between views. Remember the manually selected config per workspace. Switching files never retargets writes. Reject late messages, removed projects and stale copies. Detect setup state independently of generated data.
- [x] **Sidebar and editor ([merged #36](https://github.com/GarikHarutyunyan/re-svg/pull/36)).** Include the clipboard ordering and removed-project fixes from review. Open a compact searchable React grid from the Activity Bar. Preserve search and collapse the grid while the full gallery is visible. Use one Re Svg tab with internal navigation. Verified activation, tab reuse and split views in VS Code 1.95.3.

**[Set up projects, edit settings, and import icons for the next extension preview](https://github.com/GarikHarutyunyan/re-svg/pull/37)** · Merged at `de4b780` after the sidebar. Local tests, packaging, upgrade, offline npm setup and React build passed. Live keyboard, theme, Explorer and drag-and-drop checks and package managers beyond npm remain follow-ups.

- [x] **Configuration.** Save sidebar copy changes immediately to `gallery.copyOnClick` in the selected config. Reuse the browser editor for advanced settings. Guard unsaved drafts and external edits. Check trust, project identity and real paths before writes or running tools. Keep restricted browsing read-only.
- [x] **Regeneration.** Run the compatible local CLI with an explicit config. Refresh both views on success and prevent overlapping writes.
- [x] **SVG import.** Review even one SVG in a dialog. Allow renaming and removal. Revalidate on approval and never overwrite. Run generation once. On failure roll back only verified unchanged additions from this batch. Preserve edits and report remaining files. Retry refresh alone if generation succeeded.
- [x] **Setup wizard.** Offer editable React TypeScript, React JavaScript and font-only presets. Preview the command and affected files. Install only with approval. Skip completed steps, preserve existing wrappers and offer Add SVGs for empty projects.
- [x] **Prepare the preview.** Updated both guides, screenshots, extension changelog, manifest and lockfile. Verified local setup, upgrade from 0.1.0, a React build and synchronized settings. All three feature pull requests passed four checks each.
- [x] **[Release Re Svg for Visual Studio Code 0.2.0 preview](https://github.com/GarikHarutyunyan/re-svg/pull/38).** Merged into `master` at [`f9bbcff`](https://github.com/GarikHarutyunyan/re-svg/commit/f9bbcffd15b31a3aa9fa6270eeca4803cf69b75c). The annotated tag `vscode-v0.2.0` triggered [extension staging](https://github.com/GarikHarutyunyan/re-svg/actions/runs/51807635993). The generated VSIX passed checksum and installation checks. Marketplace validation passed and the publisher confirmed the listing. GitHub published the prerelease on December 25, 2026 at 15:50 UTC. [v1.0.0](https://github.com/GarikHarutyunyan/re-svg/releases/tag/v1.0.0) remains Latest.

**Known limitation.** Simultaneous writes from another process between the final version check and replacement can overwrite a configuration edit. Avoid saving the same file from multiple editors at once.

#### Generation and setup checks

Use the existing npm v1.0.0 CLI for first generation and manual regeneration. The wizard creates missing configuration explicitly because the interactive CLI prompt is unavailable in this flow.

- [ ] **V6 · Share gallery operations.** Reuse IGalleryHost, IconGrid, ConfigEditor and UploadDialog. Keep setup and CLI actions in the extension host. Test setup without installed tools or generated data.
- [ ] **EXT06a · Run the installed CLI.** Use the workspace extension host to spawn the resolved Node executable with the local CLI and explicit config. Verify generation with spaces in paths, custom config and both JS and TS wrappers.
- [ ] **EXT06b · Test command ownership.** Cover untrusted workspaces, a missing binary, double clicks, lock contention, failed exits, folder removal and deactivation. Verify no idle child remains and a separate browser server keeps running.
- [ ] **EXT06c · Refresh after generation.** Refresh the sidebar and open gallery from verified outputs. Preserve filters and keep closed views closed. Support manual refresh after external generation.
- [ ] **EXT07 · Detect project state.** Distinguish an empty project, missing dependency, missing config, incompatible package and ready project. Skip completed steps. Offer upgrade guidance for incompatible versions and open ready projects without prompts. Load the shared setup UI even when the local CLI is unavailable.
- [ ] **EXT08 · Review setup.** Let users select the app, SVG and output folders, optional React wrapper path and JS or TS. Preview files to create, flag collisions and verify cancellation leaves the project unchanged. Connect V6 to VS Code folder pickers and native confirmation dialogs.
- [ ] **EXT09 · Install with approval.** Detect npm, pnpm, Yarn or Bun from project metadata and lockfiles. Ask when ambiguous. Show the target directory, package version, command and expected manifest and lockfile changes. Run only after explicit approval and verify local resolution afterward.
- [ ] **EXT10 · Complete first generation.** Create only missing settings and directories. Generate from existing SVGs or show the Add SVGs review dialog. Verify a fresh React app builds after closing VS Code.
- [ ] **EXT11 · Resume interrupted setup.** Simulate a missing tool, failed installation and invalid SVG. Report what changed and retry from the failed step without reinstalling unnecessarily or replacing user edits.
- [ ] **EXT14 · Regenerate on demand.** Add a manual command alongside first generation. Run the same provider and refresh views on success. Report failures and allow corrected retries.

#### SVG import and configuration checks

- [ ] **V3 · Reuse the import engine.** Extract the existing browser validation, review and collision rules into shared source. Test matching decisions and IDs. The CLI has no batch review command. Recheck destination files before applying approved additions, never overwrite conflicts and recover only unchanged files created by the failed batch.
- [ ] **EXT12 · Add SVGs.** Accept file selection, Explorer actions and drag and drop. Bundle shared review logic from V3. Preview names and IDs, support renaming and removal, and verify cancellation writes nothing.
- [ ] **EXT13 · Review and approve.** Display validation and collision errors per file. Block invalid batches and repeat validation on approval. Change config between review and approval and verify that a new review is required. On approval run the local CLI once and refresh via EXT06c. Test failure recovery without losing user edits.
- [ ] **EXT15 · Edit configuration.** Share the browser Config view and mapping warnings. Detect conflicting external edits before saving. Verify CLI generation reads the saved settings and the editable wrapper survives.

## v1.3.0 · Generate inline SVG React components

Separate minor-release candidate for consumers who need the original SVG artwork in React.

- [ ] **S1 · Generate a component from a template and an SVG.** Render a representative icon in JS and TS samples and check the viewBox and artwork against the source.
- [ ] **S2 · Support optional color props.** Agree on behavior for fills and strokes. Check a monochrome icon with a color override and a multicolor icon with its original colors.

- [ ] **S3** Compare individual imports and a dynamic registry in a production bundle.
- [ ] **S4** Verify accessible labels and typed names across renderers.
