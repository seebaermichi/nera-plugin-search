import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { loadYaml } from '@nera-static/test-utils'
import { defaults, normalizeConfig } from '../src/config.js'

// `nera add search` copies this file into a site that has none, so it must
// change nothing: every key at its default.
const shipped = path.join(import.meta.dirname, '../config/search.yaml')

describe('config/search.yaml', () => {
    it('reads without a warning and equals the defaults', () => {
        const warnings = []
        const config = normalizeConfig(loadYaml(shipped), { warn: (message) => warnings.push(message) })

        expect(warnings).toEqual([])
        expect(config).toEqual(defaults())
    })

    it('names every key', () => {
        expect(Object.keys(loadYaml(shipped)).sort()).toEqual(Object.keys(defaults()).sort())
    })
})

describe('package.json files', () => {
    // index.js imports src/, so a tarball without it fails on import.
    it('ships the config, the entry point and src/', () => {
        const pkg = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, '../package.json'), 'utf-8'))

        expect(pkg.files).toEqual(expect.arrayContaining(['config', 'index.js', 'src']))
    })
})
