import fs from 'node:fs'
import path from 'node:path'
import { Window } from 'happy-dom'
import { describe, expect, it } from 'vitest'
import { renderTemplate, ROOT } from './helpers.js'

describe('search.pug', () => {
    it('passes app.searchIndexPath to the client', () => {
        const html = renderTemplate({
            app: { searchIndexPath: '/custom-index.json' },
        })

        expect(html).toContain('data-search-index="/custom-index.json"')
    })

    it('prefers the page language index over the site-wide one', () => {
        const html = renderTemplate({
            app: { searchIndexPath: '/search-index.json' },
            meta: { searchIndexPath: '/search-index.de.json' },
        })

        expect(html).toContain('data-search-index="/search-index.de.json"')
    })

    it('falls back to app.searchIndexPath when the page has none', () => {
        const html = renderTemplate({
            app: { searchIndexPath: '/search-index.json' },
            meta: { title: 'Search' },
        })

        expect(html).toContain('data-search-index="/search-index.json"')
    })

    it('omits the attribute when no index path is available', () => {
        const html = renderTemplate({ app: {} })

        expect(html).not.toContain('data-search-index')
        expect(html).toContain('data-search-input')
    })

    // Core builds `t` per page and returns the key itself when the site has
    // no translation for it.
    const coreT = (translations) => (key) => translations[key] || key

    // The check `a11y-form-label` in @nera-static/validate runs: a non-empty
    // aria-label, aria-labelledby, a <label for> matching the id, or a
    // wrapping <label>.
    const accessibleName = (html) => {
        const { document } = new Window()
        document.body.innerHTML = html
        const input = document.querySelector('input.search__input')

        const ariaLabel = (input.getAttribute('aria-label') || '').trim()
        if (ariaLabel) return ariaLabel

        if (input.getAttribute('aria-labelledby')) {
            return input.getAttribute('aria-labelledby')
        }

        const id = input.getAttribute('id')
        const forLabel = id && document.querySelector(`label[for="${id}"]`)
        if (forLabel) return forLabel.textContent.trim()

        return input.closest('label')?.textContent.trim() || ''
    }

    it('names the input "Search" when no t() is passed', () => {
        const html = renderTemplate({ app: {} })

        expect(html).toContain('aria-label="Search"')
        expect(accessibleName(html)).toBe('Search')
    })

    it('falls back to "Search" when t() has no search_label', () => {
        const html = renderTemplate({ app: {}, t: coreT({}) })

        expect(html).toContain('aria-label="Search"')
        expect(html).not.toContain('search_label')
    })

    it('falls back to "Search" when the translation is empty', () => {
        const html = renderTemplate({ app: {}, t: () => '' })

        expect(accessibleName(html)).toBe('Search')
    })

    it('names the input from t(\'search_label\')', () => {
        const html = renderTemplate({
            app: {},
            t: coreT({ search_label: 'Suche' }),
        })

        expect(html).toContain('aria-label="Suche"')
        expect(accessibleName(html)).toBe('Suche')
    })

    it('translates the title and placeholder through t()', () => {
        const html = renderTemplate({
            app: {},
            t: coreT({ search_title: 'Suche', search_placeholder: 'Suchen …' }),
        })

        expect(html).toContain('<h1 class="search__title">Suche</h1>')
        expect(html).toContain('placeholder="Suchen …"')
    })

    it('keeps the English title and placeholder without translations', () => {
        const html = renderTemplate({ app: {}, t: coreT({}) })

        expect(html).toContain('<h1 class="search__title">Search</h1>')
        expect(html).toContain('placeholder="Search..."')
        expect(html).not.toContain('search_title')
        expect(html).not.toContain('search_placeholder')
    })

    it('keeps every other input attribute', () => {
        const { document } = new Window()
        document.body.innerHTML = renderTemplate({
            app: { searchIndexPath: '/search-index.json' },
        })
        const input = document.querySelector('input.search__input')

        expect(input.getAttribute('type')).toBe('search')
        expect(input.getAttribute('placeholder')).toBe('Search...')
        expect(input.hasAttribute('data-search-input')).toBe(true)
        expect(input.getAttribute('data-search-index')).toBe('/search-index.json')
        expect(input.getAttribute('data-results')).toBe('[data-search__results]')
    })

    it('renders h1.search__title by default', () => {
        for (const locals of [{}, { app: {} }, { app: { searchShowTitle: true } }]) {
            const html = renderTemplate(locals)

            expect(html).toContain('<h1 class="search__title">Search</h1>')
        }
    })

    it('leaves out the h1 with app.searchShowTitle false', () => {
        const html = renderTemplate({ app: { searchShowTitle: false } })

        expect(html).not.toContain('<h1')
        expect(html).not.toContain('search__title')
        expect(html).toContain('class="search__input"')
        expect(html).toContain('class="search__results"')
    })

    const scriptTag = '<script src="/_nera/search.js"></script>'

    it('renders the script by default', () => {
        for (const locals of [
            {},
            { app: {} },
            { app: { searchIncludeScript: true } },
        ]) {
            const html = renderTemplate(locals)

            expect(html).toContain(scriptTag)
        }
    })

    it('leaves out the script with app.searchIncludeScript false', () => {
        const html = renderTemplate({ app: { searchIncludeScript: false } })

        expect(html).not.toContain('<script')
        expect(html).toContain('class="search__input"')
        expect(html).toContain('class="search__results"')
    })

    it('passes the no-results text to the client', () => {
        expect(renderTemplate({ app: {} }))
            .toContain('data-search-empty="No results"')
        expect(renderTemplate({ app: {}, t: coreT({}) }))
            .toContain('data-search-empty="No results"')
        expect(renderTemplate({ app: {}, t: () => ' ' }))
            .toContain('data-search-empty="No results"')
        expect(renderTemplate({
            app: {},
            t: coreT({ search_no_results: 'Keine Treffer' }),
        })).toContain('data-search-empty="Keine Treffer"')
    })

    // Rendered from the 2.3.1 template (`git show v2.3.1:views/search.pug`)
    // with `{ app: {} }`, so the comparison is against the released markup,
    // not against a string written from the new template. The two
    // differences are the additive `data-search-empty` attribute of 2.4.0
    // and the script's path since 3.0.0.
    it('renders like 2.3.1 plus data-search-empty and the new script path', () => {
        const released = fs.readFileSync(path.join(ROOT, 'test/fixtures/search-2.3.1.html'), 'utf-8')
        const resultsAttribute = 'data-results="[data-search__results]"'
        const oldScript = '<script src="/js/search.js"></script>'
        expect(released).toContain(resultsAttribute)
        expect(released).toContain(oldScript)
        const expected = released
            .replace(resultsAttribute, `${resultsAttribute} data-search-empty="No results"`)
            .replace(oldScript, scriptTag)

        expect(renderTemplate({ app: {} })).toBe(expected)
        expect(renderTemplate({ app: { searchIncludeScript: true } })).toBe(expected)
    })
})
