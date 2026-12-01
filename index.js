// @nera-static/plugin-search — a JSON search index for client-side search.
//
// `getAppData` reads config/search.yaml from the site, writes one index (or one
// per language) into the site's assets folder and tells the shipped view where
// it is. `getMetaData` adds each page its own language's index when the site
// groups by language. `getAssets` ships the browser script the view loads. All
// hooks are synchronous; the work lives in src/.
import { assertCoreVersion } from '@nera-static/plugin-utils/guard'
import { createLogger } from '@nera-static/plugin-utils/log'
import { pageLang, siteLang } from '@nera-static/plugin-utils/lang'
import { assetEntries } from './src/assets.js'
import { loadConfig } from './src/config.js'
import { buildIndexes, indexFilename } from './src/index-builder.js'
import { assetsFolder, writeIndexes } from './src/index-files.js'

const log = createLogger('plugin-search')

/**
 * Writes the search index and adds `app.searchIndexPath`,
 * `app.searchIndexPaths`, `app.searchShowTitle` and `app.searchIncludeScript`,
 * keeping every other `app` key. Fails the build on a core too old to call
 * `getAssets`: the page would render, but its script would never reach
 * `public/`.
 *
 * @param {{ app?: object, pagesData?: Array<{ meta: object, content: string }> }} [data]
 * @returns {object}
 */
export function getAppData({ app = {}, pagesData = [] } = {}) {
    assertCoreVersion({
        plugin: 'plugin-search',
        from: import.meta.url,
        why: 'the getAssets hook, which ships the search script',
    })
    const config = loadConfig({ app, warn: log.warn })
    const indexes = buildIndexes(pagesData, app, config)

    return {
        ...app,
        // Stays the string it has always been, pointing at the default
        // language's index, so a template that never learned about languages
        // keeps loading something coherent.
        searchIndexPath: `/${indexFilename(siteLang(app), siteLang(app), config)}`,
        // Present in both modes; with grouping off it holds the single index
        // under the default language's key.
        searchIndexPaths: writeIndexes(indexes, assetsFolder(app)),
        // Read by the shipped `search.pug` to leave out `h1.search__title` on
        // a page that brings its own `h1`.
        searchShowTitle: config.show_title,
        // Read by the shipped `search.pug` to leave out its `script` line when
        // the site loads the client itself.
        searchIncludeScript: config.include_script,
    }
}

/**
 * Adds `meta.searchIndexPath`, the index URL for each page's own language, so
 * the shipped view can emit `data-search-index` without looking the language
 * up itself. Only when grouping: otherwise it would be a per-page copy of
 * `app.searchIndexPath`, and the view falls back to that anyway.
 *
 * @param {{ app?: object, pagesData?: Array<{ meta: object, content: string }> }} [data]
 * @returns {Array<{ meta: object, content: string }>}
 */
export function getMetaData({ app = {}, pagesData = [] } = {}) {
    // `getAppData` has already warned about this file in the same build.
    const config = loadConfig({ app, warn: () => {} })

    if (!config.group_by_lang) return pagesData

    const defaultLang = siteLang(app)

    return pagesData.map(({ content, meta }) => ({
        content,
        meta: {
            ...meta,
            searchIndexPath: `/${indexFilename(pageLang(meta, app), defaultLang, config)}`,
        },
    }))
}

/**
 * Ships the browser script: `search.js` to `public/_nera/`.
 *
 * @returns {{ from: string, to: string }[]}
 */
export function getAssets() {
    return assetEntries()
}
