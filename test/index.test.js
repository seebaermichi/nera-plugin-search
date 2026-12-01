import fs from 'node:fs'
import path from 'node:path'
import { beforeEach, describe, expect, it } from 'vitest'
import { captureConsole, useSiteCwd, writeFiles } from '@nera-static/test-utils'
import * as plugin from '../index.js'
import { SCRIPT } from './helpers.js'

const { getAppData, getMetaData, getAssets } = plugin

// The hooks as core calls them, in a temporary site: the plugin reads its
// config from the site root and writes the index into the site's assets folder.
let cwd

// Every fixture page carries a `layout`: core renders only those, and since
// 2.0.0 the index covers only pages that will exist.
const pagesData = [
    {
        meta: {
            title: 'Search Page',
            href: '/search',
            excerpt: 'Test description',
            layout: 'pages/default.pug',
        },
        content: '<p>This is the <em>main</em> content</p>',
    },
]

const readIndex = (file = 'search-index.json') =>
    JSON.parse(fs.readFileSync(path.join(cwd, 'assets', file), 'utf-8'))

const writeConfig = (yaml) => writeFiles(cwd, { 'config/search.yaml': yaml })

beforeEach(() => {
    cwd = useSiteCwd()
})

describe('plugin hooks', () => {
    it('exports the three hooks and nothing else', () => {
        expect(Object.keys(plugin).sort()).toEqual(['getAppData', 'getAssets', 'getMetaData'])
    })

    it('exports synchronous hooks', () => {
        for (const hook of Object.values(plugin)) expect(hook.constructor.name).toBe('Function')
    })
})

describe('the core guard', () => {
    const withCore = (version) => writeFiles(cwd, {
        'node_modules/@nera-static/core/package.json': JSON.stringify({ name: '@nera-static/core', version }),
    })

    it('fails the build on a core without the getAssets hook, before writing an index', () => {
        withCore('4.12.0')

        expect(() => getAppData({ app: {}, pagesData })).toThrow(
            'plugin-search: @nera-static/core 4.12.0 is too old; it needs >= 4.13.0 ' +
                '(the getAssets hook, which ships the search script).',
        )
        expect(fs.existsSync(path.join(cwd, 'assets'))).toBe(false)
    })

    it('passes on the first core with the hook', () => {
        withCore('4.13.0')

        expect(() => getAppData({ app: {}, pagesData })).not.toThrow()
    })
})

describe('getAssets', () => {
    it('ships the browser script to _nera/search.js, whatever the config says', () => {
        const expected = [{ from: SCRIPT, to: '_nera/search.js' }]

        expect(getAssets()).toEqual(expected)
        writeConfig('include_script: false\n')
        expect(getAssets({ app: {}, pagesData })).toEqual(expected)
    })
})

describe('getAppData', () => {
    it('creates search-index.json with expected content', () => {
        const app = { folders: { assets: './assets' } }

        const resultApp = getAppData({ app, pagesData })

        const json = readIndex()
        expect(Array.isArray(json)).toBe(true)
        expect(json[0].title).toBe('Search Page')
        expect(json[0].content).toContain('This is the main content')

        expect(resultApp.searchIndexPath).toBe('/search-index.json')
    })

    // Regression: `nera dev` watches the assets folder, so rewriting an
    // unchanged index triggered a rebuild, which rewrote it again, forever.
    it('does not rewrite an unchanged index', () => {
        const app = { folders: { assets: './assets' } }
        const file = path.join(cwd, 'assets/search-index.json')

        getAppData({ app, pagesData })
        const past = new Date(Date.now() - 60_000)
        fs.utimesSync(file, past, past)
        const before = fs.statSync(file).mtimeMs

        getAppData({ app, pagesData })
        expect(fs.statSync(file).mtimeMs).toBe(before)

        getAppData({
            app,
            pagesData: [
                { ...pagesData[0], meta: { ...pagesData[0].meta, title: 'New' } },
            ],
        })
        expect(fs.statSync(file).mtimeMs).not.toBe(before)
        expect(readIndex()[0].title).toBe('New')
    })

    // Regression: the generator did not await plugin hooks before 4.3.0, and
    // that fix never reaches already-cloned sites. An async hook there returns
    // a Promise that replaces `app` wholesale, wiping every app.* value.
    it('is synchronous — returns a plain object, not a thenable', () => {
        const app = { lang: 'en', folders: { assets: './assets' } }

        const result = getAppData({ app, pagesData })

        expect(typeof result.then).not.toBe('function')
        expect(result.lang).toBe('en')
    })

    it('preserves existing app values for later plugins', () => {
        const app = {
            lang: 'en',
            translations: { en: { greeting: 'Hello' } },
            folders: { assets: './assets' },
        }

        const result = getAppData({ app, pagesData })

        expect({ ...result, added: true }).toMatchObject({
            lang: 'en',
            translations: { en: { greeting: 'Hello' } },
            added: true,
        })
    })

    it('falls back to ./assets when folders.assets is missing', () => {
        const app = { folders: { dist: './public' } }

        expect(() => getAppData({ app, pagesData })).not.toThrow()
        expect(readIndex()[0].title).toBe('Search Page')
    })

    it('falls back to ./assets when app has no folders at all', () => {
        expect(() => getAppData({ app: {}, pagesData })).not.toThrow()
        expect(readIndex()[0].title).toBe('Search Page')
    })

    it('reads config/search.yaml from the site root', () => {
        writeConfig('fields:\n  - title\n')

        getAppData({ app: { folders: { assets: './assets' } }, pagesData })

        const entry = readIndex()[0]
        expect(entry.title).toBe('Search Page')
        expect(entry).not.toHaveProperty('excerpt')
        expect(entry).not.toHaveProperty('content')
    })

    it('honours a custom output_filename', () => {
        writeConfig('output_filename: custom-index.json\n')

        const result = getAppData({
            app: { folders: { assets: './assets' } },
            pagesData,
        })

        expect(readIndex('custom-index.json')[0].title).toBe('Search Page')
        expect(result.searchIndexPath).toBe('/custom-index.json')
    })

    it('keeps raw HTML when strip_html is false', () => {
        writeConfig('strip_html: false\n')

        getAppData({ app: { folders: { assets: './assets' } }, pagesData })

        expect(readIndex()[0].content).toBe(
            '<p>This is the <em>main</em> content</p>',
        )
    })

    // A code block's bar ("terminal Copy") used to land in every excerpt.
    it('drops elements marked data-search-ignore, nested content included', () => {
        const content = [
            '<p>Before</p>',
            '<div class="nera-code">',
            '<div class="nera-code__bar" data-search-ignore><span>terminal</span>',
            '<button data-nera-code-copy hidden>Copy</button></div>',
            '<pre><code>npm install</code></pre>',
            '</div>',
            '<div data-search-ignore="">outer <div>inner</div> tail</div>',
            '<img src="x.png" data-search-ignore alt="Logo">',
            '<p data-search-ignored-not>kept</p>',
            '<p>After</p>',
        ].join('\n')

        getAppData({
            app: { folders: { assets: './assets' } },
            pagesData: [{ ...pagesData[0], content }],
        })

        expect(readIndex()[0].content).toBe('Before npm install kept After')
    })

    it('drops ignored elements when strip_html is false too', () => {
        writeConfig('strip_html: false\n')

        getAppData({
            app: { folders: { assets: './assets' } },
            pagesData: [{
                ...pagesData[0],
                content: '<p>Text</p><span data-search-ignore>Copy</span>',
            }],
        })

        expect(readIndex()[0].content).toBe('<p>Text</p>')
    })

    it('drops an unclosed ignored element to the end', () => {
        getAppData({
            app: { folders: { assets: './assets' } },
            pagesData: [{
                ...pagesData[0],
                content: '<p>Text</p><div data-search-ignore>Copy <p>more</p>',
            }],
        })

        expect(readIndex()[0].content).toBe('Text')
    })

    it('exposes the single index under the default language too', () => {
        const result = getAppData({
            app: { lang: 'en', folders: { assets: './assets' } },
            pagesData,
        })

        expect(result.searchIndexPaths).toEqual({ en: '/search-index.json' })
    })
})

describe('config warnings', () => {
    const app = { lang: 'en' }

    it('warns through the shared logger and keeps the default', () => {
        const warnings = captureConsole('warn')
        writeConfig('group_by_lang: yes please\nindex: x.json\n')

        const result = getAppData({ app, pagesData })

        expect(warnings()).toEqual([
            '⚠️ plugin-search: config/search.yaml: invalid group_by_lang "yes please", using false',
            '⚠️ plugin-search: config/search.yaml: ignoring unknown key "index"',
        ])
        expect(result.searchIndexPaths).toEqual({ en: '/search-index.json' })
    })

    it('does not repeat them from getMetaData', () => {
        const warnings = captureConsole('warn')
        writeConfig('group_by_lang: yes please\n')

        expect(getMetaData({ app, pagesData })).toBe(pagesData)
        expect(warnings()).toEqual([])
    })

    it('stays silent for a valid file and for none', () => {
        const warnings = captureConsole('warn')

        getAppData({ app, pagesData })
        writeConfig('group_by_lang: true\nshow_title: false\n')
        getAppData({ app, pagesData })
        getMetaData({ app, pagesData })

        expect(warnings()).toEqual([])
    })
})

describe('site folders', () => {
    it('reads the config from app.folders.config in both hooks', () => {
        writeFiles(cwd, { 'settings/search.yaml': 'group_by_lang: true\noutput_filename: pages.json\n' })
        const app = { lang: 'en', folders: { config: 'settings' } }
        const pages = [...pagesData, { meta: { href: '/de/a', lang: 'de', layout: 'l.pug' }, content: '' }]

        expect(getAppData({ app, pagesData: pages }).searchIndexPaths).toEqual({
            de: '/pages.de.json',
            en: '/pages.json',
        })
        expect(getMetaData({ app, pagesData: pages })[1].meta.searchIndexPath).toBe('/pages.de.json')
    })

    it('writes into an absolute app.folders.assets, as core passes it', () => {
        const assets = path.join(cwd, 'theme/assets')

        getAppData({ app: { folders: { assets } }, pagesData })

        expect(fs.existsSync(path.join(assets, 'search-index.json'))).toBe(true)
        expect(fs.existsSync(path.join(cwd, 'assets'))).toBe(false)
    })

    it('writes no file and still returns the paths for a site without pages', () => {
        const result = getAppData()

        expect(result).toEqual({
            searchIndexPath: '/search-index.json',
            searchIndexPaths: {},
            searchShowTitle: true,
            searchIncludeScript: true,
        })
        expect(fs.existsSync(path.join(cwd, 'assets'))).toBe(false)
        expect(getMetaData()).toEqual([])
    })
})

// The shipped template keeps its own `h1` unless the site opts out, so a site
// without the key renders exactly what it did before 2.3.0.
describe('show_title', () => {
    const app = { folders: { assets: './assets' } }

    it('sets searchShowTitle to true without a config file', () => {
        expect(getAppData({ app, pagesData }).searchShowTitle).toBe(true)
    })

    it('sets searchShowTitle to true when show_title is absent', () => {
        writeConfig('fields:\n  - title\n')

        expect(getAppData({ app, pagesData }).searchShowTitle).toBe(true)
    })

    it('sets searchShowTitle to false with show_title: false', () => {
        writeConfig('show_title: false\n')

        expect(getAppData({ app, pagesData }).searchShowTitle).toBe(false)
    })

    it('leaves the index unchanged', () => {
        getAppData({ app, pagesData })
        const before = fs.readFileSync(
            path.join(cwd, 'assets/search-index.json'),
            'utf-8',
        )

        writeConfig('show_title: false\n')
        getAppData({ app, pagesData })

        expect(
            fs.readFileSync(path.join(cwd, 'assets/search-index.json'), 'utf-8'),
        ).toBe(before)
    })
})

// The shipped template loads its client unless the site opts out, so a site
// without the key renders exactly what it did before 2.4.0.
describe('include_script', () => {
    const app = { folders: { assets: './assets' } }

    it('sets searchIncludeScript to true without a config file', () => {
        expect(getAppData({ app, pagesData }).searchIncludeScript).toBe(true)
    })

    it('sets searchIncludeScript to true when include_script is absent', () => {
        writeConfig('fields:\n  - title\n')

        expect(getAppData({ app, pagesData }).searchIncludeScript).toBe(true)
    })

    it('sets searchIncludeScript to true with include_script: true', () => {
        writeConfig('include_script: true\n')

        expect(getAppData({ app, pagesData }).searchIncludeScript).toBe(true)
    })

    it('sets searchIncludeScript to false with include_script: false', () => {
        writeConfig('include_script: false\n')

        expect(getAppData({ app, pagesData }).searchIncludeScript).toBe(false)
    })

    it('leaves the index unchanged', () => {
        getAppData({ app, pagesData })
        const before = fs.readFileSync(
            path.join(cwd, 'assets/search-index.json'),
            'utf-8',
        )

        writeConfig('include_script: false\n')
        getAppData({ app, pagesData })

        expect(
            fs.readFileSync(path.join(cwd, 'assets/search-index.json'), 'utf-8'),
        ).toBe(before)
    })
})

// `render.js` writes HTML only for pages whose frontmatter defines `layout`,
// and plugins run before it. Indexing a page the generator will not render
// gives results that 404, and publishes the body text of a layout-less draft
// in a JSON file that *is* copied into public/.
describe('pages core will not render', () => {
    const draft = {
        meta: { title: 'Unpublished draft', href: '/draft' },
        content: '<p>Confidential until launch</p>',
    }

    it('omits a page without layout from the index', () => {
        getAppData({
            app: { folders: { assets: './assets' } },
            pagesData: [...pagesData, draft],
        })

        const json = readIndex()
        expect(json).toHaveLength(1)
        expect(json[0].title).toBe('Search Page')
    })

    it('does not publish the body text of a layout-less page', () => {
        getAppData({
            app: { folders: { assets: './assets' } },
            pagesData: [...pagesData, draft],
        })

        expect(fs.readFileSync(
            path.join(cwd, 'assets/search-index.json'), 'utf-8',
        )).not.toContain('Confidential')
    })

    it('treats an empty or non-string layout as unrenderable', () => {
        getAppData({
            app: { folders: { assets: './assets' } },
            pagesData: [
                ...pagesData,
                { meta: { title: 'Empty', href: '/e', layout: '' }, content: '' },
            ],
        })

        expect(readIndex()).toHaveLength(1)
    })

    it('writes no index for a language whose only pages lack a layout', () => {
        writeConfig('group_by_lang: true\n')

        const result = getAppData({
            app: { lang: 'en', folders: { assets: './assets' } },
            pagesData: [
                ...pagesData,
                { meta: { title: 'Entwurf', href: '/de/e', lang: 'de' }, content: '' },
            ],
        })

        expect(fs.readdirSync(path.join(cwd, 'assets'))).toEqual([
            'search-index.json',
        ])
        expect(result.searchIndexPaths).toEqual({ en: '/search-index.json' })
    })

    it('leaves getMetaData untouched — it adds a path, it does not index', () => {
        writeConfig('group_by_lang: true\n')

        const result = getMetaData({
            app: { lang: 'en', folders: { assets: './assets' } },
            pagesData: [...pagesData, draft],
        })

        expect(result).toHaveLength(2)
        expect(result[1].meta.searchIndexPath).toBe('/search-index.json')
    })
})

const app = { lang: 'en', folders: { assets: './assets' } }

const layout = 'pages/default.pug'

const multilingualPages = [
    {
        meta: { title: 'Getting started', href: '/start', lang: 'en', layout },
        content: '<p>Install Nera</p>',
    },
    {
        meta: { title: 'Erste Schritte', href: '/de/start', lang: 'de', layout },
        content: '<p>Nera einrichten</p>',
    },
    {
        meta: { title: 'Primeros pasos', href: '/es/start', lang: 'es', layout },
        content: '<p>Instalar Nera</p>',
    },
    {
        // No `lang` — belongs to the site's default language.
        meta: { title: 'Imprint', href: '/imprint', layout },
        content: '<p>Legal notice</p>',
    },
]

const listIndexes = () =>
    fs.readdirSync(path.join(cwd, 'assets')).sort()

describe('group_by_lang', () => {
    beforeEach(() => {
        writeConfig('group_by_lang: true\n')
    })

    it('writes one index per language, default language unsuffixed', () => {
        getAppData({ app, pagesData: multilingualPages })

        expect(listIndexes()).toEqual([
            'search-index.de.json',
            'search-index.es.json',
            'search-index.json',
        ])
    })

    // The actual bug: a German page's text showing up in English results.
    it('keeps each language out of the other languages indexes', () => {
        getAppData({ app, pagesData: multilingualPages })

        const hrefs = (file) => readIndex(file).map((entry) => entry.href)

        expect(hrefs()).toEqual(['/start', '/imprint'])
        expect(hrefs('search-index.de.json')).toEqual(['/de/start'])
        expect(hrefs('search-index.es.json')).toEqual(['/es/start'])
        expect(JSON.stringify(readIndex())).not.toContain('einrichten')
    })

    it('indexes pages without meta.lang under the default language', () => {
        getAppData({ app, pagesData: multilingualPages })

        expect(readIndex().map((entry) => entry.title)).toContain('Imprint')
    })

    it('tags every entry with its language', () => {
        getAppData({ app, pagesData: multilingualPages })

        expect(readIndex().map((entry) => entry.lang)).toEqual(['en', 'en'])
        expect(readIndex('search-index.de.json')[0].lang).toBe('de')
    })

    it('exposes a path per language and keeps searchIndexPath a string', () => {
        const result = getAppData({ app, pagesData: multilingualPages })

        expect(result.searchIndexPath).toBe('/search-index.json')
        expect(result.searchIndexPaths).toEqual({
            en: '/search-index.json',
            de: '/search-index.de.json',
            es: '/search-index.es.json',
        })
    })

    it('follows app.lang when the default language is not English', () => {
        const result = getAppData({
            app: { lang: 'de', folders: { assets: './assets' } },
            pagesData: multilingualPages,
        })

        expect(result.searchIndexPaths).toEqual({
            de: '/search-index.json',
            en: '/search-index.en.json',
            es: '/search-index.es.json',
        })
        // The page without a `lang` follows the default language, whichever
        // one that is.
        expect(readIndex().map((entry) => entry.href)).toEqual([
            '/de/start',
            '/imprint',
        ])
        expect(readIndex('search-index.en.json').map((e) => e.href)).toEqual([
            '/start',
        ])
    })

    it('inserts the language before the extension of a custom filename', () => {
        writeConfig('group_by_lang: true\noutput_filename: data/pages.json\n')

        const result = getAppData({ app, pagesData: multilingualPages })

        expect(result.searchIndexPaths.de).toBe('/data/pages.de.json')
        expect(
            fs.existsSync(path.join(cwd, 'assets/data/pages.de.json')),
        ).toBe(true)
    })

    it('appends the language when the filename has no extension', () => {
        writeConfig('group_by_lang: true\noutput_filename: searchdata\n')

        const result = getAppData({ app, pagesData: multilingualPages })

        expect(result.searchIndexPaths).toMatchObject({
            en: '/searchdata',
            de: '/searchdata.de',
        })
        expect(listIndexes()).toEqual([
            'searchdata',
            'searchdata.de',
            'searchdata.es',
        ])
    })

    it('writes a single index when no page has a lang', () => {
        getAppData({ app, pagesData })

        expect(listIndexes()).toEqual(['search-index.json'])
    })

    // A site that upgrades the package but keeps its vendored templates and
    // client still requests the hardcoded `/search-index.json`. That URL must
    // stay populated, so such a site degrades to "search works, in the default
    // language" rather than 404ing its index for everyone.
    it('leaves the default language where a stale client looks for it', () => {
        getAppData({ app, pagesData: multilingualPages })

        expect(fs.existsSync(path.join(cwd, 'assets/search-index.json'))).toBe(
            true,
        )
        expect(readIndex().map((entry) => entry.href)).toEqual([
            '/start',
            '/imprint',
        ])
    })

    it('stays synchronous', () => {
        const result = getAppData({ app, pagesData: multilingualPages })

        expect(typeof result.then).not.toBe('function')
    })
})

// Opting out must be indistinguishable from the version before the feature.
describe('group_by_lang disabled', () => {
    it('builds one index from every language, without a lang field', () => {
        getAppData({ app, pagesData: multilingualPages })

        expect(listIndexes()).toEqual(['search-index.json'])
        expect(readIndex().map((entry) => entry.href)).toEqual([
            '/start',
            '/de/start',
            '/es/start',
            '/imprint',
        ])
        readIndex().forEach((entry) =>
            expect(entry).not.toHaveProperty('lang'),
        )
    })

    it('produces the same file with group_by_lang: false written out', () => {
        getAppData({ app, pagesData: multilingualPages })
        const implicit = fs.readFileSync(
            path.join(cwd, 'assets/search-index.json'),
            'utf-8',
        )

        writeConfig('group_by_lang: false\n')
        getAppData({ app, pagesData: multilingualPages })

        expect(
            fs.readFileSync(path.join(cwd, 'assets/search-index.json'), 'utf-8'),
        ).toBe(implicit)
    })
})

describe('getMetaData', () => {
    it('returns pagesData untouched when grouping is off', () => {
        const result = getMetaData({ app, pagesData: multilingualPages })

        expect(result).toBe(multilingualPages)
    })

    it('adds each page its own language index path', () => {
        writeConfig('group_by_lang: true\n')

        const result = getMetaData({ app, pagesData: multilingualPages })

        expect(result.map((page) => page.meta.searchIndexPath)).toEqual([
            '/search-index.json',
            '/search-index.de.json',
            '/search-index.es.json',
            '/search-index.json',
        ])
        expect(Array.isArray(result)).toBe(true)
        expect(result[0].meta.title).toBe('Getting started')
        expect(result[0].content).toBe('<p>Install Nera</p>')
    })

    it('does not mutate the pages it was given', () => {
        writeConfig('group_by_lang: true\n')

        getMetaData({ app, pagesData: multilingualPages })

        expect(multilingualPages[1].meta).not.toHaveProperty('searchIndexPath')
    })
})
