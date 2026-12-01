// Writes the indexes into the site's assets folder, from where core copies them
// into `public/` with every other asset.
import fs from 'node:fs'
import path from 'node:path'
import { textOr } from '@nera-static/plugin-utils/values'

/** The assets folder when `app.folders.assets` is not set: core's own default. */
export const DEFAULT_ASSETS_FOLDER = 'assets'

/**
 * The site's assets folder as an absolute path: `app.folders.assets`, else
 * `assets`, resolved against the site root.
 *
 * @param {object} app
 * @param {string} [cwd] the site root
 * @returns {string}
 */
export function assetsFolder(app, cwd = process.cwd()) {
    return path.resolve(cwd, textOr(app?.folders?.assets, DEFAULT_ASSETS_FOLDER))
}

// The index lives inside the assets folder, which `nera dev` watches. Rewriting
// an unchanged file still fires a change event, which starts another build,
// which rewrites the file again — an endless rebuild loop. Leaving the file
// alone when nothing changed lets the loop settle after one extra build.
function writeIfChanged(file, content) {
    try {
        if (fs.readFileSync(file, 'utf-8') === content) return
    } catch {
        // Missing or unreadable — fall through and write it.
    }

    fs.mkdirSync(path.dirname(file), { recursive: true })
    fs.writeFileSync(file, content, 'utf-8')
}

/**
 * Writes each index as pretty-printed JSON below `folder` and returns its URL
 * per language. A file whose content did not change is not touched.
 *
 * @param {Array<{ lang: string, filename: string, entries: object[] }>} indexes
 * @param {string} folder the absolute assets folder
 * @returns {Record<string, string>} language → `/<filename>`
 */
export function writeIndexes(indexes, folder) {
    const paths = {}

    for (const { lang, filename, entries } of indexes) {
        writeIfChanged(path.join(folder, filename), JSON.stringify(entries, null, 2))
        paths[lang] = `/${filename}`
    }

    return paths
}
