import fs from 'node:fs'
import path from 'node:path'
import { Window } from 'happy-dom'
import { beforeAll, describe, expect, it } from 'vitest'
import { $, buildSite, makeSite, readPublic } from '@nera-static/test-utils'
import { clientSource, ROOT, TEMPLATE } from './helpers.js'

// End to end through core's real pipeline: a throwaway site loads this
// repo's index.js as a local plugin, carries the shipped view under
// views/vendor/plugin-search/ as `npx nera-search` puts it there, includes it
// in its search layout, and `run()` builds it.

const ENTRY = path.join(ROOT, 'index.js')

const SEARCH_LAYOUT = [
    'doctype html',
    'html',
    '  body',
    '    main!= content',
    '    include vendor/plugin-search/search',
].join('\n')

const APP = [
    'name: Demo',
    'lang: en',
    'origin: https://example.com/',
    'translations:',
    '    de: { search_title: Suche, search_no_results: Keine Treffer }',
].join('\n')

const markdown = (frontmatter, body) => `---\n${frontmatter}\n---\n${body}\n`

/**
 * A bilingual site with a search page per language on top of `makeSite`'s
 * defaults. `files` adds or overrides site files.
 *
 * @param {Record<string, string | null>} [files]
 * @returns {string} the site root
 */
function makeSearchSite(files = {}) {
    return makeSite({
        plugins: { search: ENTRY },
        files: {
            'views/search.pug': SEARCH_LAYOUT,
            'views/vendor/plugin-search/search.pug': fs.readFileSync(TEMPLATE, 'utf-8'),
            'config/app.yaml': APP,
            'pages/index.md': markdown('layout: layout.pug\ntitle: Home', 'Install Nera & enjoy.'),
            'pages/guide.md': markdown(
                'layout: layout.pug\ntitle: Guide',
                'Read the guide.\n\n<div data-search-ignore>Copy button</div>',
            ),
            'pages/draft.md': markdown('title: Draft', 'Confidential until launch.'),
            'pages/search.md': markdown('layout: search.pug\ntitle: Search', ''),
            'pages/de/index.md': markdown('layout: layout.pug\ntitle: Start\nlang: de', 'Nera einrichten.'),
            'pages/de/suche.md': markdown('layout: search.pug\ntitle: Suche\nlang: de', ''),
            ...files,
        },
    })
}

const scripts = (html) => $(html)('script[src]').map((_, el) => $(html)(el).attr('src')).get()

const input = (html) => $(html)('input[data-search-input]')

/**
 * The shipped script run on a built page, its `fetch` answered from the
 * site's `public/` (below `basePath` and without the query, as a server
 * would).
 *
 * @param {string} root the site root
 * @param {string} file the built page, relative to `public/`
 * @param {string} [basePath]
 * @returns {Promise<{ document: Document, type: (query: string) => void }>}
 */
async function openPage(root, file, basePath = '') {
    const window = new Window()
    const { document } = window
    document.write(readPublic(root, file))

    const fetchStub = (url) => {
        expect(url.startsWith(`${basePath}/`)).toBe(true)

        return Promise.resolve({ json: () => Promise.resolve(JSON.parse(readPublic(root, url.slice(basePath.length + 1).split('?')[0]))) })
    }

    new Function('document', 'fetch', 'DOMParser', clientSource)(document, fetchStub, window.DOMParser)
    document.dispatchEvent(new window.Event('DOMContentLoaded'))
    await new Promise((resolve) => setTimeout(resolve, 0))

    const type = (query) => {
        const field = document.querySelector('[data-search-input]')
        field.value = query
        field.dispatchEvent(new window.Event('input'))
    }

    return { document, type }
}

const resultLinks = (document) =>
    [...document.querySelectorAll('.search__results .search__link')].map((link) => link.getAttribute('href'))

describe('a site with a search page', () => {
    let root
    let warnings

    beforeAll(async () => {
        root = makeSearchSite()
        warnings = (await buildSite(root)).warnings
    }, 60_000)

    it('builds without warnings', () => {
        expect(warnings).toEqual([])
    })

    it('copies the browser script to public/_nera/search.js, byte for byte', () => {
        expect(readPublic(root, '_nera/search.js')).toBe(clientSource)
    })

    it('renders the search block with a script tag for that file', () => {
        const html = readPublic(root, 'search.html')

        expect(input(html)).toHaveLength(1)
        expect(input(html).attr('data-search-index')).toBe('/search-index.json')
        expect(scripts(html)).toEqual(['/_nera/search.js'])
        expect(scripts(readPublic(root, 'index.html'))).toEqual([])
    })

    it('publishes one index of the rendered pages, without ignored elements', () => {
        const index = JSON.parse(readPublic(root, 'search-index.json'))

        expect(index.map((entry) => entry.href)).toEqual([
            '/de/index.html',
            '/de/suche.html',
            '/guide.html',
            '/index.html',
            '/search.html',
        ])
        expect(index.find((entry) => entry.href === '/guide.html')).toEqual({
            title: 'Guide',
            content: 'Read the guide.',
            href: '/guide.html',
        })
        expect(readPublic(root, 'search-index.json')).not.toContain('Confidential')
    })

    it('translates the block for each page language', () => {
        const de = $(readPublic(root, 'de/suche.html'))

        expect(de('h1.search__title').text()).toBe('Suche')
        expect(de('input[data-search-input]').attr('data-search-empty')).toBe('Keine Treffer')
    })

    it('finds a page through the built index, decoding its entities', async () => {
        const { document, type } = await openPage(root, 'search.html')

        type('nera & enjoy')

        expect(resultLinks(document)).toEqual(['/index.html'])
        expect(document.querySelector('.search__highlight').textContent).toBe('Nera & enjoy')

        type('copy button')

        expect(resultLinks(document)).toEqual([])
        expect(document.querySelector('.search__empty').textContent).toBe('No results')
    })
})

describe('a site that groups the index by language', () => {
    let root

    beforeAll(async () => {
        root = makeSearchSite({ 'config/search.yaml': 'group_by_lang: true\n' })
        await buildSite(root)
    }, 60_000)

    it('publishes one index per language and points each page at its own', () => {
        const hrefs = (file) => JSON.parse(readPublic(root, file)).map((entry) => entry.href)

        expect(hrefs('search-index.json')).toEqual(['/guide.html', '/index.html', '/search.html'])
        expect(hrefs('search-index.de.json')).toEqual(['/de/index.html', '/de/suche.html'])
        expect(input(readPublic(root, 'search.html')).attr('data-search-index')).toBe('/search-index.json')
        expect(input(readPublic(root, 'de/suche.html')).attr('data-search-index')).toBe('/search-index.de.json')
    })

    it('searches the page language only', async () => {
        const { document, type } = await openPage(root, 'de/suche.html')

        type('nera')

        expect(resultLinks(document)).toEqual(['/de/index.html'])
    })
})

describe('a site that loads the script itself', () => {
    let root

    beforeAll(async () => {
        root = makeSearchSite({ 'config/search.yaml': 'include_script: false\nshow_title: false\n' })
        await buildSite(root)
    }, 60_000)

    it('renders no script tag and no title, and still ships the script', () => {
        const html = readPublic(root, 'search.html')

        expect(scripts(html)).toEqual([])
        expect($(html)('h1')).toHaveLength(0)
        expect(input(html)).toHaveLength(1)
        expect(readPublic(root, '_nera/search.js')).toBe(clientSource)
    })
})

describe('a site under base_path with asset hashing', () => {
    let root

    beforeAll(async () => {
        root = makeSearchSite({ 'config/app.yaml': `${APP}\nbase_path: /sub\nasset_hashing: true\n` })
        await buildSite(root)
    }, 60_000)

    it('loads the script and the index from under the base path, each with its hash', () => {
        const html = readPublic(root, 'search.html')

        expect(scripts(html)).toEqual([expect.stringMatching(/^\/sub\/_nera\/search\.js\?v=[0-9a-f]+$/)])
        expect(input(html).attr('data-search-index')).toMatch(/^\/sub\/search-index\.json\?v=[0-9a-f]+$/)
        expect(readPublic(root, '_nera/search.js')).toBe(clientSource)
    })

    it('links its results under the base path', async () => {
        const { document, type } = await openPage(root, 'search.html', '/sub')

        type('guide')

        expect(resultLinks(document)).toEqual(['/sub/guide.html'])
    })
})
