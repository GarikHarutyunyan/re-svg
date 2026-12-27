# Standalone conversion releases

All items Planned. Each row requires tests demonstrating the stated outcome under the [architecture](../ARCHITECTURE.md) and [verification rules](../TESTING.md). Record decisions in the relevant policy section when approved.

## npm 1.3.0

| ID | Needs | Scope and acceptance |
| --- | --- | --- |
| CV1 | npm 1.2 baseline | Prototype minimal SVGR with validation first in isolated fixtures. Compare validation libraries, limits, CSS and ID rewriting, visuals, React matrix and dependency costs. Record supported subset, limitations and alternatives. Require review before CV2–CV6. |
| CV2 | Reviewed CV1 | Resolve configuration, defaults, naming and paths. Test Unicode, numeric and reserved names, case collisions, invalid and escaping paths, config-free and mixed projects. Verify font JSON round trips. |
| CV3 | CV2 and initial validator | Transform validated inputs in memory. Compile both languages and runtimes, compare geometry and colors, inspect prop order and DOM, exercise repeated IDs and formatting fallback. Resolve gradient stops and safe formatter subset. |
| CV4 | CV1, integrate with CV3 before exposure | Complete structured validation and diagnostics. Run hostile fixtures through parser and transform. Require rejection before unsafe processing and zero outbound requests. Verify supported references survive. |
| CV5 | CV3 and CV4 | Publish one file without replacement. Inject target creation, changed source, symlink escape, invalid output, write and unlink failures. Verify contents and outcome at each boundary. |
| CV6 | CV5 | Bind shared operation to CLI. Resolve selection roots, bin spelling, diagnostics and exit statuses. Test all input modes, relative trees, preflight collisions, dry runs and mixed results in packed consumers. |
| CV7 | CV6 | Run full conversion matrix, benchmark and font regressions. Resolve visual differences, hydration warnings and startup regressions before sign-off. |
| CV8 | CV7 | Verify clean no-config and mixed quickstarts, examples, configuration reference, subset, security, deletion consequences and troubleshooting against the packed candidate. Complete npm release checks. |

S1 and S2 are Superseded by CV3. S3 registry comparisons are Superseded. S4 accessibility checks move to CV7 and typed collections stay with fonts.

## VS Code 1.1.0

- **RCV1** After CV8 and stable font integration, invoke the installed capability from trusted Explorer actions for Convert to React Component and custom destination. Test multi-selection, folder, explicit recursion, cancellation, remote paths, unsupported versions and partial results in a packaged host.
- **RCV2** After RCV1 expose optional conversion settings and structure and naming selects backed by one pattern. Preview paths through the package. Test custom pattern round trips, deletion notice, diagnostics and identical CLI results without a font project.

## npm 1.4.0

- **PERF1** After CV8 use the CV7 baseline to compare startup, memory, lazy loading and installed dependencies. Accept changes only with repeatable gains and equivalent output for font and conversion commands.
- **INIT1** After CV8 implement the following evidence rules. Test conflicting JS and TS apps, excluded trees, bounded reads and inert configuration offline.
- **INIT2** After INIT1 show a CLI diff with evidence. Test refusal, stale configuration and confirmed merge preserving unrelated fields.

## Project-aware configuration initialization

Introduce this as a subsequent improvement after the initial conversion capability.

The purpose is to suggest an initial Re Svg configuration based on the developer's existing coding conventions.

It must be optional and explicitly initiated.

Do not analyze the entire repository during every conversion.

Evaluate:
- TypeScript configuration.
- JSX runtime configuration.
- Existing linting rules.
- Existing component declarations.
- Existing export conventions.
- Component filenames and directory structures.
- Naming conventions.
- Prettier configuration.
- EditorConfig.

Use bounded sampling of relevant source files.

Exclude generated output, dependencies, build directories and unrelated files.

Suggested configuration priority:

1. Explicit existing Re Svg configuration.

2. Explicit project coding rules.

3. Observed source conventions.

4. Re Svg defaults.

Report conflicting or ambiguous evidence.

Show suggested values and their supporting evidence before saving.

Require developer confirmation before persisting inferred settings.

Do not silently overwrite existing configuration.

Do not infer destructive or semantic choices such as removeSource or generateColorProps from unrelated source conventions.

Do not require AI, external services or network access.

Avoid executing arbitrary project configuration code.

Evaluate monorepo-specific configuration only when justified by actual project requirements.

## VS Code 1.2.0

- **INIT3** After INIT2 and RCV2 request analysis explicitly through the local package. Show suggested conventions, conflicts, evidence and output preview. Test dismissal, stale saves, selected changes and confirmation in a multi-root workspace.
