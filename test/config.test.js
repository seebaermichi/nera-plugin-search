import { describe, expect, it } from 'vitest'
import { useSiteCwd } from '@nera-static/test-utils'
import { CONFIG_FILE, defaults, loadConfig, normalizeConfig } from '../src/config.js'

/** `raw` normalized, plus the warnings it gave. */
function read(raw) {
    const warnings = []
    return { config: normalizeConfig(raw, { warn: (message) => warnings.push(message) }), warnings }
}

describe('defaults', () => {
    it('is the config of a site without config/search.yaml', () => {
        expect(defaults()).toEqual({
            fields: ['title', 'excerpt', 'content', 'href'],
            strip_html: true,
            output_filename: 'search-index.json',
            group_by_lang: false,
            show_title: true,
            include_script: true,
        })
        expect(read({})).toEqual({ config: defaults(), warnings: [] })
    })

    it('hands out a fresh copy on every call', () => {
        defaults().fields.push('lang')

        expect(defaults().fields).toEqual(['title', 'excerpt', 'content', 'href'])
    })
})

describe('normalizeConfig', () => {
    it('takes every valid key over its default', () => {
        const raw = {
            fields: ['title', 'tags'],
            strip_html: false,
            output_filename: 'data/pages.json',
            group_by_lang: true,
            show_title: false,
            include_script: false,
        }

        expect(read(raw)).toEqual({ config: raw, warnings: [] })
    })

    it('keeps the default of a key left empty', () => {
        expect(read({ fields: null, show_title: null })).toEqual({ config: defaults(), warnings: [] })
    })

    it('warns about an unknown key and ignores it', () => {
        expect(read({ output: 'x.json' })).toEqual({
            config: defaults(),
            warnings: [`${CONFIG_FILE}: ignoring unknown key "output"`],
        })
    })

    it('warns when the file is no mapping and uses the defaults', () => {
        expect(read(['title'])).toEqual({
            config: defaults(),
            warnings: [`${CONFIG_FILE}: expected a mapping at the top level, using defaults`],
        })
    })

    it('trims the fields and drops entries that are no text, with one warning', () => {
        expect(read({ fields: [' title ', '', 3, null, 'href'] })).toEqual({
            config: { ...defaults(), fields: ['title', 'href'] },
            warnings: [`${CONFIG_FILE}: ignoring fields entries that are not non-empty strings`],
        })
    })

    it('reads a field written with spaces around it as the field itself', () => {
        expect(read({ fields: [' title ', 'content'] })).toEqual({
            config: { ...defaults(), fields: ['title', 'content'] },
            warnings: [],
        })
    })

    it('takes an empty fields list as written', () => {
        expect(read({ fields: [] })).toEqual({ config: { ...defaults(), fields: [] }, warnings: [] })
    })

    it('warns about fields that are no list and keeps the default', () => {
        expect(read({ fields: 'title' })).toEqual({
            config: defaults(),
            warnings: [`${CONFIG_FILE}: invalid fields "title", using ["title","excerpt","content","href"]`],
        })
    })

    it.each([
        ['strip_html', 'no', true],
        ['strip_html', 0, true],
        ['group_by_lang', 'true', false],
        ['show_title', 'false', true],
        ['include_script', 0, true],
    ])('warns about %s: %j and keeps the default', (key, value, fallback) => {
        expect(read({ [key]: value })).toEqual({
            config: defaults(),
            warnings: [`${CONFIG_FILE}: invalid ${key} ${JSON.stringify(value)}, using ${fallback}`],
        })
    })

    it.each([
        ['custom-index.json', 'custom-index.json'],
        [' data/pages.json ', 'data/pages.json'],
        [' x.json ', 'x.json'],
        ['./a.json', 'a.json'],
        ['a//b.json', 'a/b.json'],
        ['./data/../pages.json', 'pages.json'],
        ['searchdata', 'searchdata'],
        ['..index.json', '..index.json'],
    ])('reads output_filename %j as %j', (value, expected) => {
        expect(read({ output_filename: value })).toEqual({
            config: { ...defaults(), output_filename: expected },
            warnings: [],
        })
    })

    it.each([
        ['/search-index.json'],
        ['../search-index.json'],
        ['data/../../x.json'],
        ['..\\x.json'],
        ['data\\pages.json'],
        ['C:\\site\\x.json'],
        ['data/'],
        ['.'],
        ['   '],
        [42],
        [['a.json']],
    ])('warns about output_filename %j and keeps the default', (value) => {
        expect(read({ output_filename: value })).toEqual({
            config: defaults(),
            warnings: [`${CONFIG_FILE}: invalid output_filename ${JSON.stringify(value)}, using "search-index.json"`],
        })
    })
})

describe('loadConfig', () => {
    it('gives the defaults for a site without the file', () => {
        useSiteCwd()

        expect(loadConfig()).toEqual(defaults())
    })

    it('reads config/search.yaml from the site root', () => {
        useSiteCwd({ 'config/search.yaml': 'group_by_lang: true\n' })

        expect(loadConfig().group_by_lang).toBe(true)
    })

    it('reads the file from app.folders.config when the site moved it', () => {
        useSiteCwd({
            'config/search.yaml': 'show_title: false\n',
            'settings/search.yaml': 'output_filename: moved.json\n',
        })

        expect(loadConfig({ app: { folders: { config: 'settings' } } })).toEqual({
            ...defaults(),
            output_filename: 'moved.json',
        })
    })

    it('treats a file that holds only comments as no file', () => {
        useSiteCwd({ 'config/search.yaml': '# fields:\n#   - title\n' })

        expect(loadConfig()).toEqual(defaults())
    })
})
