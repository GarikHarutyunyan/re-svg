# Changelog

## 0.3.0 (pre-release)

- Browse the latest 35 icons in the sidebar at any width. Search the full project and keep your search when switching to the editor gallery.
- Add SVGs from the first tile in either view or drop files to review their names and destination before importing.
- Find the gallery, refresh and project settings in the sidebar toolbar. Use **Switch Project** to change the active project.
- Copy icons with a short confirmation that leaves the grid in place. Changing the sidebar copy format saves it immediately for the project.
- Review grouped settings and choose whether to regenerate after changing generation options. Copy-only changes skip this prompt.
- **Upgrade note** — Trusted projects now require a local `re-svg-pack@1.0.0` installation even to browse existing icons. Use **Install and Set Up** or restore dependencies and refresh. Restricted Mode still supports browsing and copying existing icons.

## 0.2.0 (pre-release)

- Browse and search icons in the Activity Bar and switch to one full gallery without losing your search.
- Remember a chosen project per workspace and prevent stale or out-of-order clipboard writes.
- Save copy preferences from the sidebar and edit generation settings in the editor.
- Set up a React or font-only project and generate icons with the installed re-svg-pack 1.0.0.
- Review SVG imports, resolve naming conflicts and recover unchanged additions after failed generation.
- Keep browsing available in Restricted Mode. Project changes require workspace trust.

## 0.1.0 (pre-release)

- Open a read-only icon gallery for local projects generated with re-svg-pack 1.0.0.
- Filter icon IDs, copy names, constants or JSX, and refresh without losing the filter.
- Verify generated fonts against project metadata and reject stale clipboard requests.
