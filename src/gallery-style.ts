export const galleryStyle = `
:root { color-scheme: light; font: 15px/1.5 system-ui, sans-serif; color: #1c2933; background: #f6f8fa; }
* { box-sizing: border-box; }
body { margin: 0; }
main { max-width: 68rem; margin: 0 auto; padding: 3rem clamp(1rem, 5vw, 4rem); }
h1 { font-size: 2rem; letter-spacing: -.035em; margin: 0; }
h2 { font-size: 1.2rem; margin: 0; }
.gallery-nav { display: flex; gap: .4rem; margin: 1.25rem 0; border-bottom: 1px solid #cbd5df; }
.gallery-nav a { color: #475569; text-decoration: none; padding: .5rem .85rem; border-bottom: 2px solid transparent; }
.gallery-nav a:hover { color: #125951; }
.gallery-nav a[aria-current="page"] { color: #125951; border-bottom-color: #197269; font-weight: 600; }
.gallery-nav a:focus-visible, .config-editor select:focus-visible, .config-editor textarea:focus-visible { outline: 2px solid #197269; outline-offset: 2px; }
.config-path { margin: .4rem 0 1.25rem; color: #475569; overflow-wrap: anywhere; }
.config-editor label { display: block; margin: 1rem 0 .4rem; font-weight: 600; }
.config-editor select { font: inherit; max-width: 100%; padding: .4rem .6rem; border: 1px solid #cbd5df; border-radius: .4rem; color: inherit; background: #fff; }
.config-editor textarea { display: block; width: 100%; min-height: 21rem; resize: vertical; padding: .85rem; border: 1px solid #cbd5df; border-radius: .5rem; color: inherit; background: #fff; font: 14px/1.55 ui-monospace, monospace; }
.config-actions { display: flex; flex-wrap: wrap; gap: .65rem; }
.config-status { min-height: 1.5em; margin: .5rem 0; color: #125951; }
.project { display: grid; grid-template-columns: max-content 1fr; gap: .25rem 1rem; margin: 1rem 0 2rem; }
.project dt { color: #475569; }
.project dd { margin: 0; overflow-wrap: anywhere; }
.gallery { outline: 2px solid transparent; outline-offset: .55rem; border-radius: .35rem; }
.gallery.is-dragging { outline-color: #197269; }
.gallery-toolbar { display: flex; align-items: baseline; justify-content: space-between; gap: 1rem; margin: 0 0 .85rem; }
.gallery-toolbar p { margin: 0; color: #475569; }
.icon-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(8rem, 1fr)); gap: .7rem; }
button, input { font: inherit; }
button { color: inherit; border: 1px solid #cbd5df; background: #fff; border-radius: .5rem; padding: .5rem .85rem; cursor: pointer; }
button:hover { border-color: #197269; }
button:focus-visible, input:focus-visible { outline: 2px solid #197269; outline-offset: 2px; }
button:disabled { cursor: default; opacity: .55; }
.icon-tile { display: flex; align-items: center; justify-content: center; flex-direction: column; min-height: 6rem; gap: .45rem; overflow-wrap: anywhere; }
.add-tile { border: 1px dashed #36877d; color: #125951; background: #eaf6f3; }
.glyph { font-size: 1.5rem; line-height: 1; }
.import-dialog { color: inherit; width: min(46rem, calc(100vw - 2rem)); max-height: calc(100dvh - 2rem); border: 1px solid #d7e0e7; border-radius: .75rem; padding: 1.5rem; }
.import-dialog::backdrop { background: rgb(20 35 46 / .44); }
.import-rows { display: flex; flex-direction: column; gap: .75rem; margin-top: 1rem; }
.import-row { display: grid; grid-template-columns: minmax(6rem, 1fr) minmax(9rem, 2fr) auto; align-items: center; gap: .35rem .75rem; }
.import-row label { overflow-wrap: anywhere; }
.filename-control { display: flex; align-items: center; gap: .3rem; }
.filename-control input { min-width: 0; width: 100%; padding: .35rem; border: 1px solid #cbd5df; border-radius: .25rem; }
.row-status { grid-row: 2; grid-column: 2 / -1; min-height: 1.3em; }
.row-status [role=alert], .form-error { color: #a22c33; }
.import-dialog footer { display: flex; justify-content: flex-end; gap: .5rem; margin-top: 1.5rem; }
.confirm { background: #125951; color: #fff; border-color: #125951; }
@media (max-width: 34rem) {
  .import-row { grid-template-columns: minmax(8rem, 1fr) auto; }
  .import-row label { grid-column: 1 / -1; }
  .row-status { grid-row: 3; grid-column: 1 / -1; }
}
`;
