import { readFileSync, writeFileSync } from 'node:fs';

const [tag, output] = process.argv.slice(2);

if (!tag || !output || !/^v(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(tag)) {
  throw new Error('Usage: node dist/test-runtime/.github/scripts/release-notes.js vX.Y.Z <output>');
}

const { name, version } = JSON.parse(readFileSync('package.json', 'utf8'));

if (name !== 're-svg-pack' || tag !== `v${version}`) {
  throw new Error(`Tag ${tag} does not match re-svg-pack@${version} in package.json.`);
}

const lines = readFileSync('RELEASE_NOTES.md', 'utf8').split(/\r?\n/);
const start = lines.findIndex(line => line.trim() === `# ${tag}`);

if (start === -1) {
  throw new Error(`Missing # ${tag} section in RELEASE_NOTES.md.`);
}

const next = lines.findIndex((line, index) => index > start && /^# v\d+\.\d+\.\d+\s*$/.test(line));
const notes = lines.slice(start + 1, next === -1 ? undefined : next).join('\n').trim();

if (!notes) {
  throw new Error(`Release notes for ${tag} are empty.`);
}

writeFileSync(output, `${notes}\n\n[npm package](https://www.npmjs.com/package/${name}/v/${version})\n`);