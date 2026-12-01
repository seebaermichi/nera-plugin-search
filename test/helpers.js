import fs from 'node:fs'
import path from 'node:path'
import pug from 'pug'

export const ROOT = path.resolve(import.meta.dirname, '..')
export const TEMPLATE = path.join(ROOT, 'views/search.pug')
export const SCRIPT = path.join(ROOT, 'assets/search.js')

/** The browser script's source, as `getAssets` ships it. */
export const clientSource = fs.readFileSync(SCRIPT, 'utf-8')

/**
 * The shipped view rendered with `locals` (`app`, `meta`, and `t` when the
 * test plays core's translation helper).
 *
 * @param {object} [locals]
 * @returns {string}
 */
export function renderTemplate(locals) {
    return pug.renderFile(TEMPLATE, locals)
}
