import { fileURLToPath } from 'node:url'

/** The browser script, and where it lands below `public/`. */
export const SCRIPT = Object.freeze({ file: 'search.js', to: '_nera/search.js' })

/**
 * What core copies into `public/` on every build: the browser script, to
 * `_nera/search.js`, so the view's script tag never points at a missing or
 * outdated file.
 *
 * @returns {{ from: string, to: string }[]}
 */
export function assetEntries() {
    return [{ from: fileURLToPath(new URL(`../assets/${SCRIPT.file}`, import.meta.url)), to: SCRIPT.to }]
}
