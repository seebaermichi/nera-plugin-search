// Builds the search index: which pages go in, under which language, into which
// file, and what one entry holds. Pure: nothing here reads or writes a file.
import path from 'node:path'
import { pageLang, siteLang } from '@nera-static/plugin-utils/lang'
import { isRenderedPage } from '@nera-static/plugin-utils/pages'
import { byString } from '@nera-static/plugin-utils/sort'

const VOID_ELEMENTS = new Set([
    'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta',
    'source', 'track', 'wbr',
])
const IGNORED_OPEN_TAG = /<([a-zA-Z][\w-]*)\b[^>]*?\sdata-search-ignore\b[^>]*>/g

/**
 * `html` without its tags, whitespace collapsed to single spaces. Entities
 * stay encoded: the browser script decodes them when it reads the index.
 *
 * @param {string} html
 * @returns {string}
 */
export function stripHtml(html) {
    return html.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim()
}

/**
 * `html` without every element marked `data-search-ignore`, its content
 * included.
 *
 * Plugins that add UI text to `content` — a code block's file name and "Copy"
 * button — mark it so the words stay out of the index and its excerpts. The
 * scan counts nested tags of the same name to find the matching close tag;
 * that is enough for the generated HTML it runs on and avoids pulling a full
 * HTML parser into a plugin that otherwise only strips tags.
 *
 * @param {string} html
 * @returns {string}
 */
export function dropIgnoredElements(html) {
    let result = ''
    let rest = html
    let match

    IGNORED_OPEN_TAG.lastIndex = 0

    while ((match = IGNORED_OPEN_TAG.exec(rest))) {
        const tag = match[1].toLowerCase()
        const start = match.index
        let end = start + match[0].length

        if (!VOID_ELEMENTS.has(tag) && !match[0].endsWith('/>')) {
            const tags = new RegExp(`<(/?)${tag}\\b[^>]*>`, 'gi')
            let depth = 1

            tags.lastIndex = end

            let next
            while (depth > 0 && (next = tags.exec(rest))) {
                if (next[1]) depth -= 1
                else if (!next[0].endsWith('/>')) depth += 1
                end = next.index + next[0].length
            }

            // Unclosed: drop to the end rather than index half an element.
            if (depth > 0) end = rest.length
        }

        result += rest.slice(0, start)
        rest = rest.slice(end)
        IGNORED_OPEN_TAG.lastIndex = 0
    }

    return result + rest
}

/**
 * The index filename for one language, which is also its URL below the site
 * root.
 *
 * The language code is inserted before the final extension, and appended when
 * there is none — `search-index.json` → `search-index.de.json`, `searchdata` →
 * `searchdata.de`. The default language keeps the configured filename
 * untouched: that is what lets a site whose templates still point at
 * `/search-index.json` degrade to "search works, in the default language"
 * instead of 404ing its index.
 *
 * @param {string} lang
 * @param {string} defaultLang the site's language (`siteLang(app)`)
 * @param {{ output_filename: string, group_by_lang: boolean }} config
 * @returns {string} a POSIX path relative to the assets folder
 */
export function indexFilename(lang, defaultLang, config) {
    if (!config.group_by_lang || lang === defaultLang) return config.output_filename

    // posix throughout: the filename doubles as the public URL, so a backslash
    // separator on Windows would produce an unfetchable path.
    const { dir, name, ext } = path.posix.parse(config.output_filename)

    return path.posix.join(dir, `${name}.${lang}${ext}`)
}

/**
 * The pages core will render, grouped by the language their content is
 * indexed under.
 *
 * Core writes HTML only for pages whose frontmatter names a `layout`, and
 * plugins run before it — so an unfiltered index lists pages that never
 * exist. Two consequences, both silent: every result for such a page 404s, and
 * the full body text of a layout-less page (the usual idiom for a draft) is
 * published verbatim in a JSON file that *is* copied into `public/`.
 *
 * A page without `meta.lang` falls into the site's language. With grouping
 * off every page lands there, so the single index is this same code with one
 * group.
 *
 * @param {Array<{ meta: object, content: string }>} pagesData
 * @param {object} app
 * @param {{ group_by_lang: boolean }} config
 * @returns {Map<string, Array>} language → its pages, the languages in code
 *   unit order so output does not depend on the order pages were read in
 */
export function pagesByLang(pagesData, app, config) {
    const byLang = new Map()

    for (const page of pagesData) {
        if (!isRenderedPage(page?.meta)) continue

        const lang = config.group_by_lang ? pageLang(page.meta, app) : siteLang(app)

        if (!byLang.has(lang)) byLang.set(lang, [])
        byLang.get(lang).push(page)
    }

    return new Map([...byLang.entries()].sort(([a], [b]) => byString(a, b)))
}

/**
 * The index entries of one language's pages: per page the configured `fields`
 * that the page sets, `content` without ignored elements (and without tags
 * unless `strip_html` is off), and its `lang` when grouping.
 *
 * @param {Array<{ meta: object, content: string }>} pages
 * @param {string} lang
 * @param {{ fields: string[], strip_html: boolean, group_by_lang: boolean }} config
 * @returns {object[]}
 */
export function buildIndex(pages, lang, config) {
    return pages.map(({ meta, content }) => {
        const item = {}

        for (const field of config.fields) {
            if (field === 'content') {
                const indexed = dropIgnoredElements(content)

                item.content = config.strip_html ? stripHtml(indexed) : indexed
            } else if (meta[field]) {
                item[field] = meta[field]
            }
        }

        // Only when grouping: with one index this would be the same value on
        // every entry, and it would change output that is otherwise byte for
        // byte what it has always been. Set last so the resolved language wins
        // over a `lang` listed in `fields`.
        if (config.group_by_lang) item.lang = lang

        return item
    })
}

/**
 * Every index of the site: one per language when grouping, else one under the
 * site's language.
 *
 * @param {Array<{ meta: object, content: string }>} pagesData
 * @param {object} app
 * @param {ReturnType<typeof import('./config.js').normalizeConfig>} config
 * @returns {Array<{ lang: string, filename: string, entries: object[] }>}
 */
export function buildIndexes(pagesData, app, config) {
    const defaultLang = siteLang(app)

    return [...pagesByLang(pagesData, app, config)].map(([lang, pages]) => ({
        lang,
        filename: indexFilename(lang, defaultLang, config),
        entries: buildIndex(pages, lang, config),
    }))
}
