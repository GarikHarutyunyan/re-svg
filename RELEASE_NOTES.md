# v0.2.0

- Fixed SVG discovery on Windows for both the CLI and the TypeScript API, including nested SVGs and input folders with spaces.
- Replaced the native WOFF2 converter, removing the vulnerable tar dependency chain. The installed package still has moderate glob and minimatch audit findings.
- Updated the published README with the correct npm package name and generator options.

Node.js 22 or newer is required. Upgrade Node.js before installing this version.