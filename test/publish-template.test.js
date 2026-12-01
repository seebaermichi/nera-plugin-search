import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { makeSite, publishTemplateSuite } from '@nera-static/test-utils'
import { ROOT } from './helpers.js'

// `npx nera-search` (bin/publish-template.js): the fleet's standard cases, run
// against the real bin in a temporary Nera project.

publishTemplateSuite({
    root: ROOT,
    pluginName: 'plugin-search',
    templates: ['search.pug'],
})

describe('publish-template command', () => {
    it('is the package bin and npm script', () => {
        const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf-8'))

        expect(pkg.bin).toEqual({ 'nera-search': 'bin/publish-template.js' })
        expect(pkg.scripts['publish-template']).toBe('node ./bin/publish-template.js')
        expect(pkg.files).toEqual(expect.arrayContaining(['assets', 'views']))
    })

    // Up to 2.x the command copied search.js into the site's assets folder,
    // where it was never updated. The build ships it now.
    it('publishes no script into the site, with or without a theme', () => {
        for (const themed of [false, true]) {
            const site = makeSite({
                files: {
                    'pages/index.md': '---\nlayout: layout.pug\n---\n',
                    ...(themed ? { 'theme/views/layout.pug': 'main!= content\n' } : {}),
                },
            })

            execFileSync('node', [path.join(ROOT, 'bin/publish-template.js'), '--force'], { cwd: site, stdio: 'pipe' })

            expect(fs.existsSync(path.join(site, 'assets'))).toBe(false)
            expect(fs.existsSync(path.join(site, 'theme/assets'))).toBe(false)
        }
    })
})
