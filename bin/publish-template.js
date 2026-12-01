#!/usr/bin/env node

import path from 'node:path'
import { publishAllTemplates } from '@nera-static/plugin-utils'

// Copies views/search.pug into the site's vendor folder: on a themed site
// theme/views/vendor/plugin-search/, else views/vendor/…. An existing folder
// is left alone unless --force is passed. The browser script is not
// published: the build copies it to public/_nera/search.js.
const published = publishAllTemplates({
    pluginName: 'plugin-search',
    sourceDir: path.resolve(import.meta.dirname, '../views/'),
    force: process.argv.includes('--force'),
})

process.exit(published ? 0 : 1)
