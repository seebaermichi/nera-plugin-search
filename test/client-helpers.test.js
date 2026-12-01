import { describe, expect, it } from 'vitest'
import { escapeHtml, escapeRegExp } from '@nera-static/plugin-utils/html'
import { clientSource } from './helpers.js'

// The browser script cannot import @nera-static/plugin-utils, so it carries
// the browser side of `escapeHtml` and `escapeRegExp` itself. These tests
// hold the two to the shared helpers' output, so the escaping rules still
// exist once: a change on one side fails here until the other follows.

const browser = new Function(
    'document',
    'DOMParser',
    `${clientSource}\nreturn { escapeHtml, escapeRegExp }`,
)({ addEventListener() {} }, class {})

const ASCII = Array.from({ length: 128 }, (_, code) => String.fromCharCode(code)).join('')

const SAMPLES = [
    '',
    ASCII,
    'A <b> & "C" \'D\'',
    '&amp; &lt;',
    'C++ (and [more]) {1,2} ^$ a|b \\ . * ?',
    'Grüße — 日本語 😀',
]

describe('the browser script\'s escapeHtml', () => {
    it.each(SAMPLES)('gives what the shared escapeHtml gives for %j', (text) => {
        expect(browser.escapeHtml(text)).toBe(escapeHtml(text))
    })
})

describe('the browser script\'s escapeRegExp', () => {
    it.each(SAMPLES)('gives what the shared escapeRegExp gives for %j', (text) => {
        expect(browser.escapeRegExp(text)).toBe(escapeRegExp(text))
    })

    it('makes every ASCII character match itself and nothing else', () => {
        for (const char of ASCII) {
            const pattern = new RegExp(`^${browser.escapeRegExp(char)}$`)

            expect(pattern.test(char)).toBe(true)
            expect(pattern.test(char === 'a' ? 'b' : 'a')).toBe(false)
        }
    })
})
