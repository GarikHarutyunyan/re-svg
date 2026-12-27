# Deferred work

All items Deferred. Activate independently against the current shipped baseline after confirming demand. Follow numbered sequences within each dependent experiment.

## Playground follow-up

Schedule these enhancements alongside relevant extension work.

- [ ] **DEV6 · Automate live updates and backend restarts.** Use Vite Fast Refresh for gallery React edits and CSS updates. Restart the owned backend on server changes and reconnect the gallery. Group sample SVG changes into one regeneration, ignore generated outputs and refresh the gallery after success. Test add, edit, delete and invalid SVG recovery. Show actionable diagnostics and retain the last working gallery on failure. Keep this watcher local to development, independent of W1–W10.
- [ ] **DEV7 · Simulate editor hosts.** During VS Code development, add a mock gallery host with read-only capabilities, light and dark themes, empty or missing project data and error states. Add JetBrains theme fixtures when its plugin work starts. Verify preview controls stay out of production builds. Test native behavior in the real IDEs separately.
- [ ] **DEV8 · Expand visual scenarios.** Add repeatable fixtures for empty and large collections, missing fonts, custom wrappers and renamed icons. Verify error recovery, keyboard use and rendering at multiple sizes without altering the default release fixture.

The sidebar already covers search and copy. Reuse the insertion picker if a keyboard-only copy command is requested. Evaluate completion, hover and navigation separately after users try insertion. Review after insertion feedback.

- [ ] **EXT05b · Quick Pick.** Search by name or ID and copy in the configured format. Escape cancels without changing the clipboard.
- [ ] **EXT18 · Complete and preview icons.** Offer project-aware icon name completions and hover glyphs using the local snapshot. Test unknown names and duplicate IDs across apps.
- [ ] **EXT19 · Navigate to source.** Resolve recognized icon references to their source SVG. Handle moved or missing files gracefully. Reuse [historical EXT12](archive/History.md) for batch imports.

- **V4** Verify independent gallery distribution when another host ships. Build each UI and confirm browser, embedded resources and scoped fonts work without another editor installed.

## Adoption

- **AD1** Test a README quickstart, screenshots, short demos and minimal font and standalone artwork examples in fresh apps as each ships. Verify npm and Marketplace keywords and links.
- **AD2** Rehearse IcoMoon migration on a sample collection and document mapping checks and unsupported cases before promising compatibility.
- **AD3** Check the two archived Marketplace documentation follow-ups against live listings before editing release copy.

### AI-assisted package setup

Use the published package and verify the current Marketplace listing. Ship through a subsequent npm release. Keep VS Code development moving independently of AI1–AI6.

- [ ] **AI1 · Write the consumer guide.** Create AI_SETUP.md for agents configuring React apps. Detect the target app, package manager, JS or TS and SVG sources. Reuse existing config and scripts, preserve custom components and ask before destructive or ambiguous changes.
- [ ] **AI2 · Add a copyable README prompt.** Place one code block near the manual quickstart. Ask the agent to install re-svg-pack as an app dependency, follow the installed guide, generate icons, verify the build and explain usage and the standalone gallery.
- [ ] **AI3 · Package the guide.** Include AI_SETUP.md in the npm archive and verify a clean consumer can locate the matching guide offline after installation.
- [ ] **AI4 · Test fresh projects.** Run the prompt in JS and TS apps with and without SVGs. Verify the first icon renders, regeneration works and no extension is required.
- [ ] **AI5 · Test repeat setup and recommendations.** Preserve edits and avoid duplicate scripts on reruns. After setup, suggest only published, compatible extensions with verified Marketplace links. Describe only verified commands for the published version and explain trust requirements. Add JetBrains when available. Skip recommendations in CI and require consent for installs or workspace changes.
- [ ] **AI6 · Maintain the instructions.** Add the prompt and guide to npm release documentation review. Recheck advertised capabilities and links when each editor integration ships.

## Future research · Evaluate an independent SVG-to-font package

Develop a standalone, framework-independent SVG-to-font generator under a working package name of svg-to-font. Its job is to turn SVGs into fonts and expose the resulting glyph mapping through a simple CLI and Node API. If evidence warrants migration Re Svg could consume that package and continue to own the React integration, gallery, and developer tooling.

Re Svg currently pins @denysvuika/fantasticon 1.1.5. The published v0.2.0 removed the native WOFF2 dependency chain. Its release audit still reported five moderate entries. Use the installed generator as the migration baseline and record upstream behavior separately.

- [ ] **F1 · Establish a compatibility and performance baseline.** Collect representative SVG sets and regression fixtures for Windows discovery, nested paths, path spaces, and icon naming. Record font formats, glyph IDs, mappings, and rendering. Reuse v1.4.0 measurements to compare cold builds and single-SVG changes across small, medium, and large sets.
- [ ] **F2 · Compare a TypeScript prototype and a Rust prototype.** Measure end-to-end elapsed time, startup time, and memory on representative sets. Include npm install experience and artifact size when comparing Rust native binaries or WebAssembly. Require a demonstrated material gain and compatibility review before F3 or F4. Set a measurable speed target against the existing generator before choosing an implementation.
- [ ] **F3 · Ship a standalone preview.** Provide a small CLI and Node API with stable error messages and current dependency checks. Validate WOFF2, WOFF and TTF fixtures needed by Re Svg. Verify installation on Windows, macOS, and Linux. Version the standalone package independently.
- [ ] **F4 · Migrate Re Svg.** Run both generators against the same fixtures and verify existing icon names, codepoints, stylesheet behavior, and rendered glyphs. Confirm no Fantasticon dependency remains in the packed consumer and rerun the audit. Target a compatible Re Svg minor release if these checks pass. Plan a major release and migration guide if the public behavior needs to change.

## Medium article series

Use past versions as historical examples. Verify all commands against their stated versions before publication. Use the same sample icon throughout and demonstrate features from a published package version. Article timing is independent of whether the software release is ready.

- [ ] **A1 · v0.4.0 · How SVG vectors work.** Explain the viewBox, paths, fills and strokes, transforms, and how vector art scales. Show how to put the sample SVG into the v0.4.0 configured input folder.
- [ ] **A2 · v0.5.0 · How font glyph outlines work.** Follow the same icon as a glyph. Explain outlines, units per em, the baseline, advance width, and codepoint mapping. Distinguish glyph outlines from font containers such as TTF, WOFF, and WOFF2. Use the v0.5.0 gallery to show the rendered glyph and copy its icon name.
- [ ] **A3 · v1.0.0 example · From SVG icons to an icon font.** Explain when bundling icons as a font is useful and when inline SVG suits the design. Compare existing manual and CLI workflows with reproducible examples, then show the released Re Svg workflow. Demonstrate the v1.0.0 workflow from config to React rendering and gallery regeneration. Add the standalone generator example when public, and revisit the article at the generator adoption milestone.
- [ ] **A4 · Link the series and packages.** Add the published Medium links to the relevant package READMEs, where they also appear on npm. Link back to the relevant npm and GitHub pages from each article and cross-link the series. Verify the links after each publication. If an article URL becomes available after the npm package ships, add it to the repository README and include it in the next npm release.

## Post-v1.0 cleanup

- **CLEAN1** Revisit ESLint and Prettier using the D9 findings. Trial the JSX, boolean naming and spacing rules on representative files, identify checks that still need manual review and assess formatting churn before adopting either tool.

- **CLEAN2** Reduce repeated upload payloads during renames while preserving final server validation.
- **CLEAN3** Share icon-name conversion with the browser and remove the reverse lookup table.
- **CLEAN4** Simplify Config request and feedback state.

## Longer-term ideas

Revisit custom templates, aliases, SCSS or LESS output, richer metadata, and multiple font variants when a concrete project needs them.

### Optional Storybook gallery

Low-priority backlog item for React projects that already use Storybook. Revisit on demonstrated demand. Assign a release version when the work is prioritized. Opt in by registering one gallery story in the project's existing Storybook. Keep Storybook dependencies and setup optional for users of the CLI and React component.

- [ ] **SB1 · Provide a gallery story.** Supply a small example story that imports the project's generated Icon, IconName, and stylesheet. Render each icon beside its name. Derive the list from IconName so adding an SVG and regenerating updates the gallery.
- [ ] **SB2 · Verify adoption in an existing project.** Document the imports and story registration. Check the gallery in development and in a static Storybook build. Verify a separate app can install and use Re Svg without Storybook.
- [ ] **SB3 · Evaluate an addon only for a concrete use case.** Gather feedback on the story. If developers need SVG import and generation inside Storybook, scope that as a follow-up using the local dev server.

Storybook SB1–SB3 retain the former story D1–D3 scope. Consider optimization, usage search, safe rename, duplicate detection, multiple collections, other frameworks and advanced IDE actions only after concrete requests.
