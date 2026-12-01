# @nera-static/plugin-search

[![Test](https://github.com/seebaermichi/nera-plugin-search/actions/workflows/test.yml/badge.svg)](https://github.com/seebaermichi/nera-plugin-search/actions/workflows/test.yml)
[![npm version](https://img.shields.io/npm/v/@nera-static/plugin-search)](https://www.npmjs.com/package/@nera-static/plugin-search)

A plugin for the [Nera](https://github.com/seebaermichi/nera) static site generator that adds client-side search. It builds a JSON index of your pages at build time and ships a search template and the browser script that reads the index, all without a backend.

> Requires `@nera-static/core` **4.13.0 or later** (see [Compatibility](#-compatibility)).

📖 **Documentation:** [nera.js.org](https://nera.js.org)

## ✨ Features

-   Creates a `search-index.json` from page content and metadata
-   Fully client-side: no backend and no JavaScript framework
-   Configurable index fields (e.g. `title`, `excerpt`, `description`)
-   Strips HTML from content before indexing, and leaves out anything marked `data-search-ignore`
-   Ships the browser script with every build, to `/_nera/search.js`, so it is always the one of the installed version
-   A ready-to-use Pug template with BEM markup, an accessible name and translatable texts
-   Supports several search inputs per page
-   Optional per-language indexes, so each language searches only its own content
-   Indexes only pages Nera will actually render
-   Warns about a typo or a bad value in `config/search.yaml` instead of ignoring it

## 🚀 Installation

```bash
nera add search
```

`nera add` installs the package, copies `config/search.yaml` into your site
when it has none, and publishes the template (see
[Template Publishing](#️-template-publishing)). By hand:

```bash
npm install @nera-static/plugin-search
cp node_modules/@nera-static/plugin-search/config/search.yaml config/
npx nera-search
```

Nera detects the plugin and applies it during `nera build`. The config file is
optional: without it every key has the default the shipped file shows.

## 🧩 Usage

The search markup is **Pug, and belongs in a view**: a layout or a partial
in your views folder. Nera renders `pages/**/*.md` as Markdown, so Pug pasted
into a Markdown page is published as literal text, with no error and no warning.

The paths below are for a site scaffolded with `nera new`, whose presentation
lives in `theme/views/` and `theme/assets/`. On an older site that renders from
root `views/` and `assets/`, drop the `theme/` prefix. `npx nera-search` picks
the right destination automatically, and so does the index (see
[Generated Output](#-generated-output)).

### 1. Publish the template

```bash
npx nera-search
```

This copies `search.pug` to `theme/views/vendor/plugin-search/`. See
[Template Publishing](#️-template-publishing) for the skip-if-exists rule and
`--force`. The browser script needs no step: every build copies it to
`public/_nera/search.js`, where the template loads it.

### 2. Include it from a view

```pug
//- theme/views/pages/search.pug
extends ../layouts/layout

block content
    main
        article!= content
        include /vendor/plugin-search/search.pug
```

`layouts/layout` is the base layout `nera new` scaffolds; extend your own base
layout if it is named differently. That layout leaves the page's `main` to the
view (as the scaffolded `pages/default.pug` does), so wrap the content in one, or
`nera build --check` warns `a11y-main` on the search page. The leading slash
makes the include resolve from your views folder (`theme/views/`) regardless of
where the including file sits.

### 3. Point a Markdown page at that view

```markdown
---
title: Search
layout: pages/search.pug
---

Search across the documentation. Results are generated at build time.
```

Only the frontmatter and prose live here. A page **without** a `layout` key is
skipped by Nera entirely, and left out of the index too.

### Heading and label

The shipped template is built to pass `nera build --check` without `a11y-*`
warnings:

-   **The input has an accessible name.** It carries
    `aria-label=t('search_label')`, falling back to `Search` when the site has no
    translation for that key (or the template is rendered outside a build). To
    translate it, add a `search_label` key to the site's translations, e.g. for
    German `search_label: Suche`.
-   **One `h1` per page.** By default the template renders its own
    `h1.search__title`, which suits a page whose Markdown has no heading, as in
    step 3. If the page brings its own `h1` — usually a `# Search` heading in the
    Markdown — turn the template's off, or `nera build --check` warns `a11y-h1`:

    ```yaml
    # config/search.yaml
    show_title: false
    ```

    ```markdown
    ---
    title: Search
    layout: pages/search.pug
    ---

    # Search

    Search across the documentation.
    ```

The template's other texts translate the same way, each falling back to
English: `search_title` (the `h1`, default `Search`), `search_placeholder`
(default `Search...`) and `search_no_results` (the message shown when a query
matches nothing, default `No results`). A placeholder is not an accessible
name, which is why the `aria-label` is there as well.

```yaml
# config/app.yaml
translations:
  de:
    search_label: Suche
    search_title: Suche
    search_placeholder: Suchen …
    search_no_results: Keine Treffer
```

### Writing your own markup

You do not have to use the shipped template. Any input carrying
`data-search-input` and `data-results` is picked up by `search.js`, so a view of
your own works the same way:

```pug
input.search__input(
    type='search',
    placeholder='Search...',
    aria-label='Search',
    data-search-input,
    data-search-index=(meta && meta.searchIndexPath) || (app && app.searchIndexPath),
    data-results='[data-search__results]',
    data-search-empty='No results'
)

ul.search__results(data-search__results)

script(src='/_nera/search.js')
```

Keep the `data-search-index` attribute: it carries the configured
`output_filename`, and the page's own language when `group_by_lang` is on.
`data-search-empty` is optional: it is the text `search.js` puts into the
`p.search__empty` it adds right after the list (default `No results`).
Multiple search inputs per page work as long as each points `[data-results]` at
a different list.

The plugin writes the index into your **source** assets folder, and Nera copies
that folder into `public/` at the end of the render — so the built site serves
it from `/<output_filename>`, `/search-index.json` by default. See
[Generated Output](#-generated-output) for what this means for version control.

### Search result markup

Each match renders as one list item:

```html
<li class="search__item">
    <a class="search__link" href="/start">Getting started</a>
    <p class="search__description">...how to <span class="search__highlight">install</span> Nera...</p>
</li>
```

The description is the entry's `excerpt`, then its `description`, then a snippet
built around the match, whichever exists first. Every piece of index text — the
title, the href, the description and the snippet — is inserted as text, not as
markup: a title `A <b> & "C"` shows exactly that. The indexed `content` keeps
the HTML entities of the rendered page (`&amp;`, `&quot;`), so the client
decodes it to plain text first: a page text `Find (pages) & things.` shows and
matches as written. With `strip_html: false` the indexed content is raw HTML,
and a snippet then shows its text without the tags, with a space between
blocks (`<p>a</p><p>b</p>` reads `a b`). The query is matched
literally too, so `(`, `*` or `.` find themselves.

When a non-empty query matches nothing, the list stays empty and the client
shows one message right after it. The element is created once per input as
soon as the index has loaded, `hidden` and empty, and toggled from then on:

```html
<ul class="search__results" data-search__results></ul>
<p class="search__empty" role="status">No results</p>
```

`role="status"` makes it a live region, so a screen reader announces the
message. Its text is the input's `data-search-empty`, which the shipped
template fills from `t('search_no_results')`. An empty query, or one that
matches, hides it again and clears its text. Because the message is outside the list, a theme rule on
`.search__results:empty` keeps working.

### Loading the script yourself

By default the shipped template ends with `script(src='/_nera/search.js')`. A
site that loads its scripts in one place, e.g. through a theme's
`scripts-extra` seam, turns that line off and loads the same file there:

```yaml
# config/search.yaml
include_script: false
```

```pug
//- e.g. theme/views/partials/scripts-extra.pug
script(src='/_nera/search.js' defer)
```

The build copies the script to `public/_nera/search.js` whatever
`include_script` says. It is a classic script that waits for
`DOMContentLoaded`, so it works with and without `defer`.

To change the script itself, copy
`node_modules/@nera-static/plugin-search/assets/search.js` into your own assets
folder under a path of your own (`theme/assets/js/search.js`), set
`include_script: false` and load your copy instead. From then on it is yours:
an upgrade of the plugin no longer reaches it.

## ⚙️ Configuration

Configure the plugin via `config/search.yaml`. The file is optional, and so is
every key in it.

| Key | Default | Meaning |
|---|---|---|
| `fields` | `[title, excerpt, content, href]` | what each index entry holds: frontmatter keys, plus `content` for the page body |
| `strip_html` | `true` | remove the HTML tags from `content` before indexing |
| `output_filename` | `search-index.json` | the index file, relative to the assets folder; also its URL below the site root |
| `group_by_lang` | `false` | `true` builds one index per language, see [Multilingual sites](#multilingual-sites) |
| `show_title` | `true` | `false` drops the template's own `h1.search__title`, see [Heading and label](#heading-and-label) |
| `include_script` | `true` | `false` drops the template's own `script` line, see [Loading the script yourself](#loading-the-script-yourself) |

An unknown key or a bad value prints a warning and the default is used, see
[Warnings](#️-warnings). The shipped file, which is the defaults:

```yaml
fields:
  - title
  - excerpt
  - content
  - href
strip_html: true
output_filename: search-index.json

# Build one index per language instead of one for the whole site (default:
# false). The default language keeps `output_filename`; every other language
# gets its code before the extension, e.g. search-index.de.json
group_by_lang: false

# Render the template's own `h1.search__title` (default: true). Set it to
# false when the search page brings its own `h1`, e.g. from the Markdown
# `# Heading`, so `nera build --check` finds exactly one `h1` on the page
show_title: true

# Render the template's own `script(src='/_nera/search.js')` (default: true).
# Set it to false when the site loads that script itself, e.g. through a
# theme's `scripts-extra` seam, so the page does not load it twice
include_script: true
```

### Field notes

-   `fields`: setting it **replaces** the default list rather than extending
    it. List every field you want, including the two that carry the search
    itself:
    -   `content` is the page's rendered Markdown body. Omit it from `fields`
        and the index holds titles only, so body-text queries match nothing.
    -   `href` is the result's link. Omit it and results render with no
        destination.
-   Any other frontmatter key works (`description`, `keywords`, `tags`) as
    long as the page defines it. A field whose value is empty or missing on a
    page is left off that entry rather than stored as `""`.
-   `strip_html`: if `true`, HTML is removed from content before indexing.
-   Elements marked `data-search-ignore` are left out of `content`, along with
    everything inside them, whatever `strip_html` says. Use it for UI text
    that is part of the page body but not part of what it says, such as the
    file name and Copy button that `@nera-static/plugin-code-blocks` (1.1.0 and
    later) puts in each code block's bar. In Markdown you can write the
    attribute on raw HTML: `<aside data-search-ignore>…</aside>`.
-   `output_filename`: a relative file path with `/` separators that stays
    inside the assets folder, such as `data/pages.json`. A leading `/`, a
    path that climbs out with `..`, a folder (`data/`) or a path with a
    backslash (`data\pages.json`) is refused with a warning. Spaces around
    the value are dropped and the path is tidied, so `./a.json` is `a.json`.
-   `group_by_lang`, `show_title`, `include_script` and `strip_html` take
    `true` or `false`.

## Multilingual sites

By default every page lands in one index, so the search box on a German page
also returns English and Spanish hits. Enable `group_by_lang` to give each
language an index of its own:

```yaml
group_by_lang: true
```

A page's language is `meta.lang`, set in its frontmatter:

```yaml
---
title: Erste Schritte
layout: pages/default.pug
lang: de
---
```

Pages without a `lang` belong to the site's default language — `lang` in
`config/app.yaml`, itself defaulting to `en`. Set that key deliberately: it
decides which language keeps the unsuffixed filename.

```
pages/index.md         lang: en    ─┐
pages/imprint.md       (no lang)   ─┴─→  theme/assets/search-index.json
pages/de/index.md      lang: de     ──→  theme/assets/search-index.de.json
pages/es/index.md      lang: es     ──→  theme/assets/search-index.es.json
```

### Filenames

The language code goes before the final extension, and the default language
keeps the configured filename unchanged — so the URL your site already serves
stays valid:

| `output_filename` | `en` (default) | `de` |
|---|---|---|
| `search-index.json` | `/search-index.json` | `/search-index.de.json` |
| `data/pages.json` | `/data/pages.json` | `/data/pages.de.json` |
| `searchdata` | `/searchdata` | `/searchdata.de` |

### Template and client

The shipped `search.pug` emits `data-search-index` from `meta.searchIndexPath`,
which is the index for the page's own language, and `search.js` fetches that
URL. Nothing in your own markup needs to change.

```pug
input.search__input(
    data-search-input,
    data-search-index=(meta && meta.searchIndexPath) || (app && app.searchIndexPath),
    data-results='[data-search__results]'
)
```

### Pages generated by other plugins

Plugins run in sequence and hand `pagesData` on to the next one, so only pages
that exist **before** `plugin-search` runs get indexed. Plugins are ordered
alphabetically by default, which puts `plugin-search` ahead of
`plugin-tags` — its generated tag overview pages would be missing from the
index entirely. Run search last in `config/plugin-order.yaml`:

```yaml
plugin-order:
  - end:
      - plugin-search
```

This matters more on a multilingual site, where those generated pages carry
their own `meta.lang` and would otherwise be absent from every language's
index.

### If a search box comes up empty

-   **Every page returns default-language results.** The vendored template
    predates `group_by_lang` and emits no `data-search-index`. Re-run
    `npx nera-search --force`.
-   **The request for the index 404s.** Your own template hardcodes an index
    URL that no longer exists. Read it from `meta.searchIndexPath` instead.
-   **The request for the script 404s.** The page loads `/js/search.js`, the
    path up to 2.x, and the site no longer has that file. Load
    `/_nera/search.js` (see the migration notes in `CHANGELOG.md`).
-   **A page's hits are in the wrong language.** Check its frontmatter `lang`
    against the `lang` field on its entry in the JSON; a typo makes it its own
    language, and produces an index file named after the typo.

## What gets indexed

Every page Nera will render, and nothing else:

-   A page **without a `layout`** in its frontmatter is skipped by Nera, so it
    is left out of the index too. This is what makes a layout-less draft safe:
    its body text never reaches a published file.
-   Pages **generated by other plugins** are indexed only if that plugin ran
    first. See [Pages generated by other plugins](#pages-generated-by-other-plugins).

## 🛠️ Template Publishing

To customize the default view:

```bash
npx nera-search
```

This copies `search.pug` to `theme/views/vendor/plugin-search/` on a themed
site (one with a local `theme/` folder), and to `views/vendor/plugin-search/`
on an older site without one. You can now edit the search markup freely.

The command **skips if the destination folder already exists**, so re-running
it never discards your edits: nothing in it is copied, a deleted template is
not restored, and the command still exits 0. To overwrite the folder with the
packaged version:

```bash
npx nera-search --force
```

The browser script is **not** published. Up to 2.x the command copied
`search.js` into the site's `assets/js/`, where no upgrade ever reached it.
Since 3.0.0 every build copies the installed version to
`public/_nera/search.js`.

> **A template change only reaches your site when you re-publish.** Upgrading
> the package is safe but does nothing to `theme/views/vendor/plugin-search/`:
> the published copy is yours, and is left alone. `--force` discards local
> edits wholesale, so diff first if you have customised it.

A template published by an older version keeps working, with what that
version knew: before 2.2.0 it emits no `data-search-index` (search falls back
to the default language's index), before 2.3.0 it has no `aria-label`, ignores
`show_title` and does not translate its texts, before 2.4.0 it ignores
`include_script` and passes no no-results text, and before 3.0.0 it loads
`/js/search.js`, the site's own copy of the script. Refresh it with
`npx nera-search --force`, or compare your copy with
`node_modules/@nera-static/plugin-search/views/search.pug` and take over what
you miss.

## 🎨 Styling

The template and the browser script emit these class names:

| Class | Emitted by | On |
|---|---|---|
| `.section` | `search.pug` | the wrapper |
| `.search` | `search.pug` | the wrapper |
| `.search__title` | `search.pug` | the heading — only while `show_title` is not `false` |
| `.search__input` | `search.pug` | the search field |
| `.search__results` | `search.pug` | the results list |
| `.search__item` | `search.js` | one result |
| `.search__link` | `search.js` | the result's link |
| `.search__description` | `search.js` | the excerpt or match snippet |
| `.search__highlight` | `search.js` | the matched term inside a snippet |
| `.search__empty` | `search.js` | the message after the list when a query matches nothing, with `role="status"` (`hidden` and empty otherwise) |

The last five are written by `search.js` at query time, not by the
template: there is no markup in `search.pug` to read them from. The plugin
ships no CSS, so `.search__highlight` is invisible until you style it.

> **These names are a public contract.** Sites style them from their own
> stylesheets, so renaming one is a **breaking change** and ships as a major.

## 📊 Generated Output

-   `theme/assets/<output_filename>`: the index, a JSON list with one entry
    per rendered page. The filename follows `output_filename` (default
    `search-index.json`). With `group_by_lang` enabled there is one such file
    per language.

    The **folder** is the site's assets folder as Nera resolves it:
    `theme/assets/` on a site with a `theme/` folder, root `assets/` on an
    older one, or whatever `folders.assets` in your `config/app.yaml` names.
    Nera copies it into `public/`, so the built site serves the index from
    `/<output_filename>`.
-   `public/_nera/search.js`: the browser script, copied by every build.
-   `app.searchIndexPath`: the index's public URL, e.g. `/search-index.json`.
    The shipped `search.pug` passes it to the script as `data-search-index`,
    so a custom `output_filename` is honoured end to end. The script falls
    back to `/search-index.json` when the attribute is absent. It always
    points at the default language's index.
-   `app.searchIndexPaths`: the URL per language,
    `{ en: '/search-index.json', de: '/search-index.de.json' }`. Present in
    both modes; with grouping off it holds the single index under the site's
    language.
-   `meta.searchIndexPath`: the index URL of the page's own language, added
    to every page, only when `group_by_lang` is enabled.
-   `app.searchShowTitle`: `false` when `show_title: false`, else `true`; the
    shipped `search.pug` renders `h1.search__title` unless it is `false`.
-   `app.searchIncludeScript`: `false` when `include_script: false`, else
    `true`; the shipped `search.pug` renders its `script` unless it is `false`.
-   Each index entry carries a `lang` field, only when grouping is on. The
    shipped script does not need it (the split already scopes results), but
    it lets a script of your own load one index and filter, and it makes a
    misfiled page obvious when you open the JSON.

Under `base_path`, Nera prefixes the index URL, the script URL and the
`href` of every entry, and with `asset_hashing` it adds the `?v=` hash to
both URLs, like for any other asset.

## ⚠️ Warnings

Every message starts with `⚠️ plugin-search: config/search.yaml:`. None of
them fails the build; the key keeps its default.

| Message | Cause | What to do |
|---|---|---|
| `ignoring unknown key "output"` | a key the plugin does not know, usually a typo | use the key from [Configuration](#️-configuration) |
| `invalid group_by_lang "yes", using false` | `strip_html`, `group_by_lang`, `show_title` or `include_script` is not `true` or `false` | write `true` or `false`, unquoted |
| `invalid fields "title", using ["title","excerpt","content","href"]` | `fields` is not a list | write it as a YAML list |
| `ignoring fields entries that are not non-empty strings` | an entry of `fields` is empty or no text | remove it |
| `invalid output_filename "/search.json", using "search-index.json"` | no relative file path inside the assets folder | write it without a leading `/`, without `..` and with `/` instead of `\` |
| `expected a mapping at the top level, using defaults` | the file is a list or a single value | write `key: value` lines |

On a core older than 4.13.0 the build stops instead:
`plugin-search: @nera-static/core <version> is too old; it needs >= 4.13.0 (the getAssets hook, which ships the search script). Update with …`.

## Known limitations

-   **The index is written into your source tree.** It has to go into the
    **source** assets folder so that Nera copies it into `public/` with every
    other asset. Each build therefore creates or updates a generated file
    inside a directory you probably track in git. To keep it out of version
    control while still serving it, add it to `.gitignore`:

    ```text
    theme/assets/search-index*.json
    ```

    Do **not** add it to `.neraignore`: that would stop Nera copying it into
    `public/`, and the search would find no index at runtime.
-   **An index that is no longer built is not cleaned up.** Turn
    `group_by_lang` back off, rename `output_filename`, or remove the last
    page of a language, and the orphaned file stays in your assets folder and
    keeps being copied into `public/`. Delete it by hand when that happens.
-   **A site without a rendered page gets no index file**, while
    `app.searchIndexPath` still names one.
-   The search is a plain substring match over every string field of an
    entry, case-insensitive, without ranking, stemming or typo tolerance.

## 🧩 Compatibility

-   **Nera** (`@nera-static/core`): **4.13.0 or later**, for the `getAssets`
    hook that copies the browser script into `public/`. On an older core the
    build stops with a message naming the required version. The `theme/`
    folder layout used in the examples above is what `nera new` scaffolds.
-   **Node.js**: 22.12.0 or later, like `@nera-static/core`.
-   **`@nera-static/plugin-utils`**: `^1.10.0`, which brings the shared config
    reader, logger, language helpers and core check.
-   **Plugin order**: list the plugin under `end:` in
    `config/plugin-order.yaml`, so pages other plugins generate are indexed
    (see [Pages generated by other plugins](#pages-generated-by-other-plugins)).
-   **Plugin API**: `getAppData()` writes the index and exposes its URL,
    `getMetaData()` adds each page's index URL when `group_by_lang` is on,
    `getAssets()` ships the browser script.

## 🧪 Development

```bash
npm install
npm test
npm run lint
```

`npm test` runs the suite once, `npm run test:watch` in watch mode.
`npm run lint` runs [`nera-stan`](https://www.npmjs.com/package/@nera-static/stan),
the Nera style check. The tests cover the config, the index builder, the
hooks, the template (rendered with Pug, with and without translations), the
browser script (run against a DOM) and a throwaway site built with the real
`@nera-static/core` in a temp directory and searched with the built index.

## 🤝 Contributing

See the [Nera contributing guide](https://github.com/seebaermichi/nera/blob/main/CONTRIBUTING.md) and the [style guide](https://nera.js.org/docs/style-guide/). For this repo: bump the version and update `CHANGELOG.md` in the same commit as the change, and treat the config keys, the `app.search*` and `meta.searchIndexPath` values, the shape of the index, the template markup with its BEM classes and `data-search-*` attributes, and the script path `/_nera/search.js` as public contract, so changing any of them is a major release. Releases publish from CI on a pushed `v*` tag.

## 📦 License

MIT, see [LICENSE](LICENSE).
