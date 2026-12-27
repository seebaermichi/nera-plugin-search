# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [3.0.1] - 2026-12-27

### Changed

-   The helper that leaves elements marked `data-search-ignore` out of the index now comes from `@nera-static/plugin-utils` `^1.19.0` (was `^1.10.0`), where `@nera-static/plugin-feed` uses it too. The index is unchanged.

## [3.0.0] - 2026-12-01

### Changed

-   **BREAKING**: the browser script is no longer published into the site. Every build copies it to `public/_nera/search.js` (the `getAssets` hook), and the template loads `/_nera/search.js` instead of `/js/search.js`. The script is therefore always the one of the installed plugin; a site no longer keeps a copy in `assets/js/` that an upgrade never reached. `npx nera-search` publishes the template only. A template published by 2.x keeps loading `/js/search.js` and keeps working as long as the site's own `assets/js/search.js` exists (see Migration).
-   **BREAKING**: requires `@nera-static/core` 4.13.0 or later (now a peer dependency), the first core with the `getAssets` hook. On an older core the build stops with `plugin-search: @nera-static/core <version> is too old; it needs >= 4.13.0 (the getAssets hook, which ships the search script). Update with …` instead of rendering a search box whose script is missing.
-   Requires Node.js 22.12.0 or later (`engines` was `>=20.0.0`). This documents the real floor: `@nera-static/core`, which the plugin runs in, already requires it. `@nera-static/plugin-utils` is `^1.10.0` (was `^1.5.0`).
-   `strip_html`, `group_by_lang`, `show_title` and `include_script` take `true` or `false`; any other value keeps the default and now says so in a warning. The result is what 2.x did for every value but a falsy non-boolean `strip_html` (`strip_html: 0`, `strip_html: ""`), which used to turn stripping off and now keeps it on.
-   A page counts as rendered when it has a non-blank `layout` and an `href`, the rule every Nera plugin shares; 2.x looked at `layout` alone. Nera gives every page an `href`, so the index of a site is unchanged.
-   The languages of `app.searchIndexPaths` are ordered by code unit instead of by the machine's locale. For lower-case language codes the order is the same.
-   `output_filename` is read without the spaces around it and as a tidied path: `./a.json` and `a//b.json` gave the index URLs `/./a.json` and `/a//b.json` and now give `/a.json` and `/a/b.json`, and a quoted `" x.json "` wrote a file with those spaces in its name and now writes `x.json` (see Migration, step 5).
-   Entries of `fields` are read without the spaces around them: a quoted `" title "` named no field in 2.x, so the entries were built without `title`; now it is `title`.
-   The package entry exports only the hooks `getAppData`, `getMetaData` and `getAssets`; the logic lives in `src/`. The index files, `app.searchIndexPath`, `app.searchIndexPaths`, `app.searchShowTitle`, `app.searchIncludeScript`, `meta.searchIndexPath`, the template's markup, its BEM classes and its `data-search-*` attributes are unchanged. The browser script is the same code, in `assets/search.js` instead of `views/search.js`.
-   README follows the outline every Nera plugin README uses: a key table under Configuration, the sections "Multilingual sites", "What gets indexed", "Warnings" and "Known limitations", no Author and Links sections.
-   Internal: the tests use `@nera-static/test-utils` and build a site through `@nera-static/core`, and `npm run lint` runs `nera-stan`. `npm test` now runs the suite once; `npm run test:watch` watches.

### Added

-   `config/search.yaml` is read from the folder `folders.config` in `config/app.yaml` names, `config/` by default. The plugin used to read `config/` only.
-   Config checks: an unknown key (`output:`, also a name every JavaScript object inherits such as `constructor:`), a value of the wrong type (`group_by_lang: "yes"`, `fields: title`), an entry of `fields` that is no text, and a file that is no mapping each print a warning that starts with `⚠️ plugin-search: config/search.yaml:`, and the default is used. Before, such a value was taken or ignored silently.

### Fixed

-   An `output_filename` that does not stay inside the assets folder (a leading `/`, a path climbing out with `..`, a folder such as `data/`, a path with a backslash such as `..\x.json`, which Windows reads as a separator) is refused with a warning and the default `search-index.json` is used. Before, `/search-index.json` produced the index URL `//search-index.json`, which a browser reads as another host, and `../x.json` wrote a file outside the assets folder that the site never served.
-   `fields: title` (a string instead of a list) no longer builds an index of empty entries; it warns and keeps the default list.

### Removed

-   **BREAKING**: `npx nera-search` no longer copies `search.js` to `assets/js/search.js` (or `theme/assets/js/search.js`), and `views/search.js` is gone from the package. See the first entry under Changed.

### Migration from v2.x

1.  Update Nera first if `@nera-static/core` is older than 4.13.0: `npm update @nera-static/nera`.
2.  Publish the template again, so it loads the script from its new place, and delete the copy of the script 2.x put into your site:

    ```bash
    # themed site (what `nera new` scaffolds)
    npx nera-search --force
    rm theme/assets/js/search.js

    # older site without theme/
    npx nera-search --force
    rm assets/js/search.js
    ```

    `--force` overwrites `vendor/plugin-search/search.pug`. If you edited that file, change its last line by hand instead:

    ```pug
    //- before
    script(src="/js/search.js")
    //- after
    script(src='/_nera/search.js')
    ```

    The same goes for a template of your own that loads the script, and for a site that set `include_script: false` and loads it elsewhere, e.g. in a theme's `scripts-extra` partial: change `/js/search.js` to `/_nera/search.js` there. If you do none of this, search keeps working with the 2.x script in your site, which no upgrade updates.
3.  If you edited your copy of `search.js`, keep it instead of deleting it, keep loading it from its own path and set `include_script: false` if the shipped template is in use. It stays yours; the script in `/_nera/search.js` is then simply not loaded.
4.  Run a build and read its warnings: a typo in `config/search.yaml` that 2.x ignored is now named. The values to check are the four switches, which must be `true` or `false`, unquoted.
5.  Only if `output_filename` was quoted with spaces around it (`" x.json "`): the index is now written without them, so delete the old file with the spaces in its name from your assets folder, or every build keeps copying that outdated index into `public/`. With `group_by_lang` there is one such file per language.

## [2.4.0] - 2026-11-25

### Added

-   `include_script` in `config/search.yaml` (default `true`), exposed as
    `app.searchIncludeScript`. Set it to `false` and the shipped `search.pug`
    leaves out its `script(src="/js/search.js")`, for a site that loads the
    client itself, e.g. through a theme's `scripts-extra` seam. Without the
    key the script renders exactly as before.
-   A no-results message: when a non-empty query matches nothing, `search.js`
    shows one `p.search__empty` right after `ul.search__results`. It is
    created once per input as soon as the index has loaded, `hidden` and
    empty, and carries `role="status"`, so a screen reader announces the
    message; an empty query or a match hides it again and clears its text.
    Its text comes from the input's new `data-search-empty`
    attribute, which the shipped `search.pug` fills from the site's
    `t('search_no_results')`, falling back to `No results`. `.search__empty`
    is a new public class name.

### Fixed

-   `search.js` matches the query literally: a query containing `(`, `[`,
    `*`, `+`, `?`, `\` or another RegExp metacharacter threw a `SyntaxError`
    and stopped the search from responding, and `.` highlighted any
    character.
-   `search.js` inserts the title, href, description and match snippet as
    text, not as markup, so a title such as `A <b> & "C"` renders as written
    and an href cannot break out of its attribute. Text without `<`, `&` or
    quotes renders unchanged. The indexed `content` still holds the page's
    HTML entities (`&amp;`, `&quot;`), so the client decodes it to plain text
    before matching: a page text `Find (pages) & things.` shows `&`, and a
    query `&` or `"` matches it. The index itself is unchanged. With
    `strip_html: false` the indexed content is raw HTML, and a snippet built
    from it now shows its text without the tags instead of rendering them,
    with a space between blocks (`<p>a</p><p>b</p>` reads `a b`, and a query
    `ab` no longer matches across them).
-   `search.js` no longer stores the match snippet on the index entry, where
    the next query searched it too and matched its highlight markup.

`npx nera-search` skips an existing vendor folder, so a site that published
the template before keeps its old copies, which have none of the above.
Refresh them with `npx nera-search --force` only if you never edited them;
otherwise make the changes by hand (see the README's Template Publishing
section).

## [2.3.1] - 2026-10-13

### Fixed

-   README: the "Include it from a view" example wraps the content in `main`,
    like the `pages/default.pug` that `nera new` scaffolds. Without it a site
    following the example got an `a11y-main` warning from
    `nera build --check` on its search page.

## [2.3.0] - 2026-10-13

### Added

-   `show_title` in `config/search.yaml` (default `true`), exposed as
    `app.searchShowTitle`. Set it to `false` and the shipped `search.pug`
    leaves out its `h1.search__title`, for a search page that brings its own
    `h1` (e.g. a `# Search` heading in the Markdown) — `nera build --check`
    then finds one `h1` instead of warning `a11y-h1`. Without the key the
    markup is unchanged.
-   The shipped `search.pug` translates its heading and placeholder through
    the site's `t()`: `search_title` (default `Search`) and
    `search_placeholder` (default `Search...`).

### Fixed

-   The shipped `search.pug` gives its search input an accessible name:
    `aria-label` from the site's `t('search_label')`, falling back to
    `Search`. `nera build --check` no longer warns `a11y-form-label` for it.

`npx nera-search` skips an existing vendor folder, so a site that published
the template before keeps its old copy. Refresh it with `npx nera-search --force`
only if you never edited it; otherwise make the changes by hand (see the
README's Template Publishing section).

## [2.2.0] - 2026-10-10

### Added

-   Elements marked `data-search-ignore` are dropped from `content`, with
    everything inside them, before it is indexed (with `strip_html` on or off).
    `@nera-static/plugin-code-blocks` 1.1.0 marks its code-block bar with it,
    so the file name and the "Copy" label no longer show up in search
    excerpts.

## [2.1.3] - 2026-10-08

### Fixed

-   The README now describes the `theme/` site layout that `nera new` scaffolds.
    Usage, Template Publishing, the multilingual diagram, Generated Output and
    the `.gitignore` example pointed at root `views/` and `assets/`; they now
    show `theme/views/vendor/plugin-search/`, `theme/assets/js/search.js` and
    `theme/assets/search-index*.json`, with one note for sites still on the
    root-`views/` layout. The example view extended `../layouts/default`, which
    a scaffolded site does not have — it now extends `../layouts/layout`.
    Generated Output explains that the index follows the assets folder Nera
    resolves, `theme/assets/` on a themed site.

## [2.1.2] - 2026-10-08

### Fixed

-   The Template Publishing section now says the template check is on the
    **directory** — a deleted or newly added template is not restored by re-
    publishing, and the command still exits 0 — while the `search.js` check is
    on the file itself.
-   Compatibility: the Plugin Utils range read `^1.2.0`, but the package has
    required `^1.5.0` (theme-aware publishing) since 2.1.0; the Node line now
    states `>= 20.0.0`, matching `engines.node`.

## [2.1.1] - 2026-09-28

### Fixed

-   `nera dev` no longer rebuilds in an endless loop. The index is written into
    the assets folder, which the dev server watches, and it was rewritten on
    every build even when nothing had changed — each rewrite counted as a
    change and started the next build. The index file is now left alone unless
    its contents actually differ.

## [2.1.0] - 2026-07-24

### Changed

-   Publishing the client `search.js` is now theme-aware. It is copied through
    `publishAsset` from `@nera-static/plugin-utils` >= 1.5.0, so on a themed
    site (one with a local `theme/` folder) it lands in `theme/assets/js/`,
    where the build serves from — previously it was always written to the root
    `assets/js/`, so on a themed site the script ended up where the build never
    looks and search silently did nothing. Legacy sites without a theme are
    unaffected: the script still falls back to the root `assets/js/`. The
    template already published theme-aware via `publishAllTemplates`;
    `search.pug` still references `/js/search.js`, unchanged, since assets serve
    from the site root in both layouts.

## [2.0.1] - 2026-07-22

### Fixed

-   Generated Output no longer tells you to leave `folders.assets` at its
    default. Nera v4.5.0 makes the key take effect for the render as well as
    for plugins, so the index folder does follow it from that version on;
    below it the advice stands


## [2.0.0] - 2026-07-22

### Changed

-   **BREAKING**: the shipped `search.js` now emits the BEM class names this
    README has documented since 1.0.0. Each result is
    `.search__item` > `.search__link` + `.search__description`, and the matched
    term inside a snippet is wrapped in `.search__highlight`. It previously
    emitted `list-none` on the item, empty `class` attributes on the link and
    the description, and a `bg-yellow-100` highlight — a Tailwind utility name
    from a plugin that ships no Tailwind. Any stylesheet targeting the old
    names must be updated

### Fixed

-   **BREAKING**: pages without a `layout` in their frontmatter are no longer
    indexed. The generator renders HTML only for pages that define one
    (`render.js`), and plugins run before it — so such a page was indexed but
    never published: every result for it linked to a 404, and its full body
    text was written verbatim into the index, which *is* copied into `public/`.
    A layout-less page is the usual idiom for a draft, so this leaked
    unpublished content. Sites relying on layout-less pages appearing in search
    results will see them disappear
-   corrected the README's Usage section, which showed Pug markup directly
    below a Markdown page's frontmatter. Nera renders `pages/**/*.md` as
    Markdown, so following it published the entire search UI as escaped text,
    silently. Usage now shows the real sequence: publish the template, include
    it from a view, point a Markdown page at that view
-   corrected the claim that the index location follows `folders.assets` in
    `config/app.yaml`. The generator's render pipeline copies `./assets`
    regardless of that key, so setting it wrote the index somewhere the built
    site never serves from and every search request 404'd
-   corrected `fields` documentation: setting it **replaces** the default list
    rather than extending it, `content` is only indexed when listed, and
    `description` was shown as if it were a default when it is not. The real
    defaults are now stated

### Added

-   `## 🤝 Contributing` section, linking to the Nera contributing guide
-   `Plugin Utils` line in Compatibility, and the reason the Nera floor is what
    it is
-   Styling section now lists every class the template and the client actually
    emit, in a table naming which of the two produces each, and states that
    these names are a public contract
-   tests covering the emitted class names and the layout-less-page exclusion

### Migration from v1.x

**1. Re-publish the client script.** Nothing else delivers the new markup:

```bash
npx nera-search --force
```

`--force` overwrites `views/vendor/plugin-search/search.pug` and
`assets/js/search.js` wholesale, discarding local edits. If you customised
either — translated strings in the template are common — diff first, or make
the one edit by hand in `assets/js/search.js`: the result template near the end
of the file, plus the highlight `<span>`.

**2. Update your stylesheet.** The rename, in full:

| v1.x | v2.0.0 |
|---|---|
| `.list-none` (on the result `<li>`) | `.search__item` |
| *(no class on the result link)* | `.search__link` |
| *(no class on the description)* | `.search__description` |
| `.bg-yellow-100` | `.search__highlight` |

The plugin ships no CSS, so `.search__highlight` renders unstyled until you give
it a rule — `bg-yellow-100` was equally unstyled unless your site ran Tailwind.

**3. Check for layout-less pages you expected to find in search.** If a page
should be searchable it must be renderable: give it a `layout`. If it was in the
index only by accident, nothing to do — but do check whether its content was
published in an older `search-index.json` you have committed.


## [1.3.0] - 2026-07-21

### Added

-   `group_by_lang` (default `false`): build one index per `meta.lang` instead
    of one index from every page, so the search box on a German page stops
    returning English and Spanish hits. Pages without `meta.lang` belong to the
    site's default language (`app.lang`, itself defaulting to `en`)
-   the language code is inserted before the final extension of
    `output_filename`, and appended when there is none —
    `search-index.json` → `search-index.de.json`, `searchdata` →
    `searchdata.de`. The default language keeps the configured filename
    unchanged, so a site whose vendored templates predate this release keeps
    finding an index and degrades to searching the default language
-   `app.searchIndexPaths`, a `{ <lang>: <url> }` map of every index. Present
    in both modes; with grouping off it holds the single index under the
    default language key
-   `meta.searchIndexPath` on every page, the index URL for that page's
    language. Only added when `group_by_lang` is enabled, via a new
    `getMetaData` hook
-   a `lang` field on every index entry, again only when grouping is on

### Changed

-   the shipped `search.pug` reads `meta.searchIndexPath` and falls back to
    `app.searchIndexPath`. No markup or BEM class changed, but sites that
    published templates before need `npx nera-search --force` to pick it up
-   `app.searchIndexPath` is unchanged with grouping off; with grouping on it
    holds the default language's index, keeping its string shape


## [1.2.1] - 2026-07-21

### Fixed

-   the shipped `search.js` no longer hardcodes `/search-index.json`. It reads
    the index URL from `data-search-index` on the search input, which the
    shipped `search.pug` fills from `app.searchIndexPath` — so a site that set
    `output_filename` now loads the index it actually generated. The literal
    remains as a fallback, so a page whose template predates the attribute
    keeps working. Sites that published templates before need
    `npx nera-search --force` to pick this up


## [1.2.0] - 2026-07-21

### Changed

-   raised minimum Node from 18 to 20; Node 18 reached end-of-life on
    2025-04-30 and the dev toolchain requires Node 20+


## [1.1.0] - 2026-07-20

### Added

-   `--force` flag on the `nera-search` publish command, to deliberately
    overwrite already-published templates and `assets/js/search.js`
-   `assets/js/search.js` is now skipped when it already exists, instead of
    being overwritten silently. Re-running the publish command no longer
    discards local edits to the search script

### Fixed

-   **`getAppData` is now synchronous.** Nera only began awaiting plugin hooks
    in generator 4.3.0, and that fix does not reach already-cloned sites. On
    any earlier generator the previous `async` signature replaced the entire
    `app` object with a Promise, silently discarding every `app.yaml` value —
    `lang`, `translations`, `folders` — for this plugin and every plugin
    ordered after it. Builds still exited 0, so the damage was invisible:
    pages rendered with untranslated raw keys and no `lang` attribute
-   the search index path no longer throws `Path must be a string` when
    `app.yaml` defines a `folders` block without an `assets` key. It now falls
    back to `./assets`, the generator's own default for that key

### Changed

-   configuration is read inside `getAppData` rather than at module load, so
    edits to `config/search.yaml` take effect without a restart
-   `@nera-static/plugin-utils` range raised to `^1.2.0`, which is where the
    `force` option lands. The previous `^1.1.0` permitted but did not
    guarantee it, so `--force` could be accepted and then silently ignored
-   corrected three false README claims: the search script is **not**
    auto-included (the publish command copies it), the index path is **not**
    fixed at `assets/search-index.json` (it follows `folders.assets` and
    `output_filename`), and `app.searchIndexPath` is available to your own
    templates but is not used by the shipped `search.pug`
-   documented that the index is written into the **source** assets folder,
    with a `.gitignore` note. Writing to `public/` is not possible — Nera
    deletes and repopulates it after plugins run
-   fixed an invalid `npx` invocation; the command is `npx nera-search`

## [1.0.3] - 2025-07-25

### Changed

-   Enhance search.js to show parts of the results text

## [1.0.2] - 2025-07-25

### Fixed

-   publish serach.js with publish-template command

## [1.0.1] - 2025-07-25

### Added

-   missing script to publish templates

### Fixed

-   publish templates command

## [1.0.0] - 2025-07-25

### Added

-   Initial release of `@nera-static/plugin-search`
-   Generates a `search-index.json` file from page metadata and content
-   Supports configurable fields via `config/search.yaml`
-   Option to strip HTML tags from content before indexing
-   Auto-injects `search.js` script to `assets/js/search.js`
-   Simple search interface and results rendering via `views/search.pug`
-   Allows multiple search inputs per page via `[data-search-input]` selectors
-   Provides `publish-template` command to copy `search.pug` for customization
-   Comprehensive test suite to validate index generation and file handling
