import { parser } from 'sax';

const malformed = 'Malformed XML. Check closing tags, attribute quotes and escaped characters.';
const wrongRoot = 'Expected an <svg> root. Export the complete SVG document.';

export function svgProblem(source: string, context: 'upload' | 'generation'): string | undefined {
    const xml = parser(true, { xmlns: true });
    let hasRoot = false;
    let depth = 0;
    let problem: string | undefined;

    // SAX in namespace mode emits repeated attributes without reporting an XML error.
    const attributes = new Set<string>();
    xml.onopentagstart = () => { attributes.clear(); };
    xml.onattribute = attribute => {
        if (attributes.has(attribute.name)) {
            problem ??= 'Duplicate XML attribute. Keep each attribute only once per element.';
        }

        attributes.add(attribute.name);
    };
    xml.onerror = () => { problem ??= malformed; };
    xml.ondoctype = () => {
        // Local files with legacy SVG declarations already work in v0.7.0.
        if (context === 'upload') {
            problem ??= 'DOCTYPE is unsupported for uploads. Remove the DOCTYPE declaration.';
        }
    };
    xml.onopentag = tag => {
        if (!('local' in tag)) {
            problem ??= malformed;
            return;
        }

        if (depth === 0) {
            if (hasRoot) {
                problem ??= 'Multiple root elements. Wrap the artwork in one <svg> element.';
            } else if (tag.local !== 'svg') {
                problem ??= wrongRoot;
            }

            hasRoot = true;
        }

        depth++;

        if (tag.local === 'svg' && tag.uri && tag.uri !== 'http://www.w3.org/2000/svg') {
            problem ??= 'Unexpected SVG namespace. Set xmlns="http://www.w3.org/2000/svg".';
        }
    };
    xml.onclosetag = () => { depth--; };

    try {
        xml.write(source).close();
    } catch {
        return problem ?? malformed;
    }

    return problem ?? (hasRoot ? undefined : wrongRoot);
}
