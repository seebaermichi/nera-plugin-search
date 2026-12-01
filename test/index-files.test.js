import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { listFiles, tempDir, useSiteCwd } from '@nera-static/test-utils'
import { assetsFolder, writeIndexes } from '../src/index-files.js'

const indexes = [
    { lang: 'de', filename: 'data/pages.de.json', entries: [{ href: '/de/start' }] },
    { lang: 'en', filename: 'data/pages.json', entries: [{ href: '/start' }] },
]

describe('assetsFolder', () => {
    it('is assets/ below the site root by default', () => {
        const root = useSiteCwd()

        expect(assetsFolder({})).toBe(path.join(root, 'assets'))
        expect(assetsFolder({ folders: { dist: './public' } })).toBe(path.join(root, 'assets'))
        expect(assetsFolder({ folders: { assets: '  ' } })).toBe(path.join(root, 'assets'))
    })

    it('resolves a relative app.folders.assets against the site root', () => {
        const root = useSiteCwd()

        expect(assetsFolder({ folders: { assets: './theme/assets' } })).toBe(path.join(root, 'theme/assets'))
    })

    it('takes an absolute app.folders.assets as it is', () => {
        const folder = path.join(tempDir(), 'assets')
        useSiteCwd()

        expect(assetsFolder({ folders: { assets: folder } })).toBe(folder)
    })
})

describe('writeIndexes', () => {
    it('writes each index as pretty-printed JSON and returns its URL per language', () => {
        const folder = tempDir()

        expect(writeIndexes(indexes, folder)).toEqual({ de: '/data/pages.de.json', en: '/data/pages.json' })
        expect(listFiles(folder)).toEqual(['data/pages.de.json', 'data/pages.json'])
        expect(fs.readFileSync(path.join(folder, 'data/pages.json'), 'utf-8')).toBe('[\n  {\n    "href": "/start"\n  }\n]')
    })

    // `nera dev` watches the assets folder, so rewriting an unchanged index
    // triggered a rebuild, which rewrote it again, forever.
    it('leaves an unchanged file alone and rewrites a changed one', () => {
        const folder = tempDir()
        const file = path.join(folder, 'data/pages.json')
        const past = new Date(Date.now() - 60_000)

        writeIndexes(indexes, folder)
        fs.utimesSync(file, past, past)
        const before = fs.statSync(file).mtimeMs

        writeIndexes(indexes, folder)
        expect(fs.statSync(file).mtimeMs).toBe(before)

        writeIndexes([{ ...indexes[1], entries: [{ href: '/new' }] }], folder)
        expect(fs.statSync(file).mtimeMs).not.toBe(before)
        expect(JSON.parse(fs.readFileSync(file, 'utf-8'))).toEqual([{ href: '/new' }])
    })

    it('writes nothing for no index', () => {
        const folder = tempDir()

        expect(writeIndexes([], folder)).toEqual({})
        expect(listFiles(folder)).toEqual([])
    })
})
