import fs from 'node:fs'
import { describe, expect, it } from 'vitest'
import { assetEntries } from '../src/assets.js'
import { SCRIPT } from './helpers.js'

describe('assetEntries', () => {
    it('ships the browser script to _nera/search.js', () => {
        const entries = assetEntries()

        expect(entries).toEqual([{ from: SCRIPT, to: '_nera/search.js' }])
        expect(fs.statSync(entries[0].from).isFile()).toBe(true)
    })
})
