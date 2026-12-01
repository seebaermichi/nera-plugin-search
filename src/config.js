// The plugin's config: config/search.yaml in the site, every key optional. The
// readers of @nera-static/plugin-utils/config merge the file over defaults() key
// by key and warn about an unknown key or a bad value, which then keeps its
// default rather than failing the build.
import path from 'node:path'
import { createConfigReader, loadPluginConfig } from '@nera-static/plugin-utils/config'
import { isInside } from '@nera-static/plugin-utils/urls'
import { isText } from '@nera-static/plugin-utils/values'

/** The config file's name in the site's config folder, without `.yaml`. */
export const CONFIG_NAME = 'search'

/** The config file as the site owner knows it, the prefix of every config warning. */
export const CONFIG_FILE = `config/${CONFIG_NAME}.yaml`

const DEFAULTS = Object.freeze({
    fields: ['title', 'excerpt', 'content', 'href'],
    strip_html: true,
    output_filename: 'search-index.json',
    group_by_lang: false,
    show_title: true,
    include_script: true,
})

// A list of frontmatter keys (and `content`). Entries that are no text are
// dropped with one warning; an empty list is taken as written.
function readFieldNames(value, current, reader) {
    if (!Array.isArray(value)) return reader.bad('fields', value, current)
    const fields = value.filter(isText).map((field) => field.trim())
    if (fields.length !== value.length) {
        reader.warn('ignoring fields entries that are not non-empty strings')
    }
    return fields
}

// The index file's path below the assets folder, which is also its URL: a
// relative file path with `/` separators that stays inside that folder. A `\`
// is refused: Windows reads it as a separator, so `..\x.json` would leave the
// folder there, and in a URL it is no separator at all.
function readOutputFilename(value, current, reader) {
    const file = isText(value) && !value.includes('\\') ? path.posix.normalize(value.trim()) : ''
    const inside = file !== '' && !file.endsWith('/') && isInside('/assets', path.posix.resolve('/assets', file), { self: false })
    return inside ? file : reader.bad('output_filename', value, current)
}

// `true` or `false`; anything else warns and keeps the default.
const readFlag = (key) => (value, current, reader) =>
    typeof value === 'boolean' ? value : reader.bad(key, value, current)

const READERS = {
    fields: readFieldNames,
    strip_html: readFlag('strip_html'),
    output_filename: readOutputFilename,
    group_by_lang: readFlag('group_by_lang'),
    show_title: readFlag('show_title'),
    include_script: readFlag('include_script'),
}

/** The full default config, a fresh copy on every call. */
export function defaults() {
    return structuredClone(DEFAULTS)
}

/**
 * The config from a parsed config/search.yaml: defaults() with every valid key
 * of `raw` over it. Pure apart from warnings; `normalizeConfig({})` is the full
 * default config.
 * @param {unknown} raw the parsed file (`{}` when it is missing)
 * @param {{ warn?: (message: string) => void }} [options] where warnings go
 * @returns {{ fields: string[], strip_html: boolean, output_filename: string,
 *   group_by_lang: boolean, show_title: boolean, include_script: boolean }}
 */
export function normalizeConfig(raw, { warn } = {}) {
    return createConfigReader({ file: CONFIG_FILE, defaults: DEFAULTS, readers: READERS, warn }).normalize(raw)
}

/**
 * The site's config: config/search.yaml below `cwd`, in `app.folders.config`
 * when the site moved its config folder. Called inside the hook, not at module
 * scope, so each build (and each test) sees the current file.
 * @param {{ cwd?: string, app?: object, warn?: (message: string) => void }} [options]
 * @returns {ReturnType<typeof normalizeConfig>}
 */
export function loadConfig({ cwd = process.cwd(), app, warn } = {}) {
    return normalizeConfig(loadPluginConfig(CONFIG_NAME, { cwd, app }), { warn })
}
