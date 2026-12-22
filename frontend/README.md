# frontend

This template should help get you started developing with Vue 3 in Vite.

## Recommended IDE Setup

[VSCode](https://code.visualstudio.com/) + [Volar](https://marketplace.visualstudio.com/items?itemName=Vue.volar) (and disable Vetur).

## Type Support for `.vue` Imports in TS

TypeScript cannot handle type information for `.vue` imports by default, so we replace the `tsc` CLI with `vue-tsc` for type checking. In editors, we need [Volar](https://marketplace.visualstudio.com/items?itemName=Vue.volar) to make the TypeScript language service aware of `.vue` types.

## Customize configuration

See [Vite Configuration Reference](https://vite.dev/config/).

## Project Setup

```sh
npm install
```

### Compile and Hot-Reload for Development

```sh
npm run dev
```

### Type-Check, Compile and Minify for Production

```sh
npm run build
```

### Run Unit Tests with [Vitest](https://vitest.dev/)

```sh
npm run test:unit
```

### Run End-to-End Tests with [Playwright](https://playwright.dev)

```sh
# Install browsers for the first run
npx playwright install

# When testing on CI, must build the project first
npm run build

# Runs the end-to-end tests
npm run test:e2e
# Runs the tests only on Chromium
npm run test:e2e -- --project=chromium
# Runs the tests of a specific file
npm run test:e2e -- tests/example.spec.ts
# Runs the tests in debug mode
npm run test:e2e -- --debug
```

### Lint with [ESLint](https://eslint.org/)

```sh
npm run lint
```

### Internationalisation guardrails

- `src/locales/parity.spec.ts` (runs with `npx vitest run`, blocks CI) requires every `locales/en/*.json` to have a `locales/fr` twin with identical keys and `{placeholder}` names.
- Format dates, numbers and relative times with `formatDate`, `formatNumber` and `formatRelative` from `@/i18n/format` instead of `toLocale*` / `Intl.*`; they follow the active language.
- `npm run i18n:check-text` is an advisory scan (always exits 0) that lists literal English text and `placeholder`/`title`/`aria-label`/`label` attributes in the templates of already-converted areas. Add an area to `CONVERTED_AREAS` and brand names to `ALLOWLIST` in `scripts/check-hardcoded-text.ts`.
