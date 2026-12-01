import { describe, expect, it } from 'vitest'
import { defaults } from '../src/config.js'
import {
    buildIndex,
    buildIndexes,
    dropIgnoredElements,
    indexFilename,
    pagesByLang,
    stripHtml,
} from '../src/index-builder.js'

const layout = 'pages/default.pug'

const rendered = (meta, content = '') => ({ meta: { layout, ...meta }, content })

const grouped = { ...defaults(), group_by_lang: true }

describe('stripHtml', () => {
    it('removes the tags and collapses whitespace', () => {
        expect(stripHtml('<p>This is the\n <em>main</em>   content</p>\n')).toBe('This is the main content')
    })

    it('leaves entities encoded', () => {
        expect(stripHtml('<p>a &amp; b &lt;c&gt;</p>')).toBe('a &amp; b &lt;c&gt;')
    })
})

describe('dropIgnoredElements', () => {
    it('drops a marked element with everything inside it', () => {
        expect(dropIgnoredElements('<p>a</p><div data-search-ignore>x <div>y</div> z</div><p>b</p>')).toBe('<p>a</p><p>b</p>')
    })

    it('drops a marked void element alone', () => {
        expect(dropIgnoredElements('a<img src="x.png" data-search-ignore alt="Logo">b<br data-search-ignore/>c')).toBe('abc')
    })

    it('reads the attribute with a value and in any case of the tag', () => {
        expect(dropIgnoredElements('a<SPAN data-search-ignore="">x</span>b')).toBe('ab')
    })

    it('keeps an element whose attribute only starts like the marker', () => {
        const html = '<p data-search-ignored-not>kept</p>'

        expect(dropIgnoredElements(html)).toBe(html)
    })

    it('drops an unclosed marked element to the end', () => {
        expect(dropIgnoredElements('<p>Text</p><div data-search-ignore>Copy <p>more</p>')).toBe('<p>Text</p>')
    })

    it('gives the same result on a second call', () => {
        const html = 'a<b data-search-ignore>x</b>c<i data-search-ignore>y</i>d'

        expect(dropIgnoredElements(html)).toBe('acd')
        expect(dropIgnoredElements(html)).toBe('acd')
    })
})

describe('indexFilename', () => {
    it('is the configured filename when the site does not group by language', () => {
        expect(indexFilename('de', 'en', defaults())).toBe('search-index.json')
    })

    it('keeps the configured filename for the default language', () => {
        expect(indexFilename('en', 'en', grouped)).toBe('search-index.json')
    })

    it('inserts another language before the extension', () => {
        expect(indexFilename('de', 'en', grouped)).toBe('search-index.de.json')
        expect(indexFilename('de', 'en', { ...grouped, output_filename: 'data/pages.json' })).toBe('data/pages.de.json')
    })

    it('appends the language when the filename has no extension', () => {
        expect(indexFilename('de', 'en', { ...grouped, output_filename: 'searchdata' })).toBe('searchdata.de')
    })
})

describe('pagesByLang', () => {
    const pages = [
        rendered({ title: 'Primeros pasos', href: '/es/start', lang: 'es' }),
        rendered({ title: 'Getting started', href: '/start', lang: 'en' }),
        rendered({ title: 'Erste Schritte', href: '/de/start', lang: ' de ' }),
        rendered({ title: 'Imprint', href: '/imprint' }),
        rendered({ title: 'Blank', href: '/blank', lang: '  ' }),
    ]

    const hrefs = (map) => [...map].map(([lang, list]) => [lang, list.map((entry) => entry.meta.href)])

    it('puts every page under the site language when not grouping', () => {
        expect(hrefs(pagesByLang(pages, { lang: 'en' }, defaults()))).toEqual([
            ['en', ['/es/start', '/start', '/de/start', '/imprint', '/blank']],
        ])
    })

    it('groups by the trimmed page language, the languages in code unit order', () => {
        expect(hrefs(pagesByLang(pages, { lang: 'en' }, grouped))).toEqual([
            ['de', ['/de/start']],
            ['en', ['/start', '/imprint', '/blank']],
            ['es', ['/es/start']],
        ])
    })

    it('falls back to en when the site sets no language', () => {
        expect([...pagesByLang(pages, {}, defaults()).keys()]).toEqual(['en'])
        expect([...pagesByLang(pages, { lang: ' ' }, grouped).keys()]).toEqual(['de', 'en', 'es'])
    })

    it('leaves out a page core will not render', () => {
        const drafts = [
            { meta: { title: 'No layout', href: '/a' }, content: '' },
            { meta: { title: 'Empty layout', href: '/b', layout: '' }, content: '' },
            { meta: { title: 'No href', layout }, content: '' },
            { content: 'no meta' },
            null,
        ]

        expect(pagesByLang(drafts, { lang: 'en' }, defaults()).size).toBe(0)
    })
})

describe('buildIndex', () => {
    const pages = [rendered({ title: 'Search Page', href: '/search', excerpt: 'Test description' }, '<p>The <em>main</em> content</p>')]

    it('writes the configured fields a page sets, content without tags', () => {
        expect(buildIndex(pages, 'en', defaults())).toEqual([
            { title: 'Search Page', excerpt: 'Test description', content: 'The main content', href: '/search' },
        ])
    })

    it('follows the order and choice of fields', () => {
        const entry = buildIndex(pages, 'en', { ...defaults(), fields: ['href', 'title', 'description'] })[0]

        expect(Object.keys(entry)).toEqual(['href', 'title'])
    })

    it('keeps the raw HTML when strip_html is off, ignored elements still dropped', () => {
        const raw = [rendered({ href: '/a' }, '<p>Text</p><span data-search-ignore>Copy</span>')]

        expect(buildIndex(raw, 'en', { ...defaults(), strip_html: false })[0].content).toBe('<p>Text</p>')
    })

    it('adds the language only when grouping, over a lang listed in fields', () => {
        const german = [rendered({ title: 'Seite', href: '/de/a', lang: 'de-DE' })]
        const fields = ['title', 'lang']

        expect(buildIndex(german, 'de', { ...defaults(), fields })[0]).toEqual({ title: 'Seite', lang: 'de-DE' })
        expect(buildIndex(german, 'de', { ...grouped, fields })[0]).toEqual({ title: 'Seite', lang: 'de' })
    })
})

describe('buildIndexes', () => {
    const pages = [
        rendered({ title: 'Getting started', href: '/start', lang: 'en' }, '<p>Install</p>'),
        rendered({ title: 'Erste Schritte', href: '/de/start', lang: 'de' }, '<p>Einrichten</p>'),
    ]

    it('builds one index under the site language when not grouping', () => {
        expect(buildIndexes(pages, { lang: 'de' }, { ...defaults(), fields: ['href'] })).toEqual([
            { lang: 'de', filename: 'search-index.json', entries: [{ href: '/start' }, { href: '/de/start' }] },
        ])
    })

    it('builds one index per language when grouping', () => {
        expect(buildIndexes(pages, { lang: 'en' }, { ...grouped, fields: ['href'] })).toEqual([
            { lang: 'de', filename: 'search-index.de.json', entries: [{ href: '/de/start', lang: 'de' }] },
            { lang: 'en', filename: 'search-index.json', entries: [{ href: '/start', lang: 'en' }] },
        ])
    })

    it('builds none for a site without rendered pages', () => {
        expect(buildIndexes([], {}, defaults())).toEqual([])
    })
})
