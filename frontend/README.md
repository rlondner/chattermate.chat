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

### Internationalisation (dashboard languages)

#### How to add a language

1. Add `frontend/src/locales/<code>/*.json`, one file per existing file in `locales/en/` (same keys and `{placeholders}`; `src/locales/parity.spec.ts` checks it for every locale listed there).
2. Extend `SUPPORTED_LOCALES` and `toApiLanguage` (and its inverse) in `src/i18n/locale.ts`, and add the loader in `src/i18n/index.ts` (the French catalog is lazy-loaded and merged from every `locales/fr/*.json`; do the same for the new one, plus its plural rule if it is not English-like).
3. Add the PrimeVue locale object next to `src/i18n/primevue-fr.ts` and select it in `applyLocale`.
4. Backend: add the value to the `UiLanguage` enum (`backend/app/models/user.py`), write an Alembic migration that extends the Postgres enum, and accept it in `PATCH /users/me`.
5. Add the option (its own name, e.g. "Deutsch") to `LocaleSwitcher.vue`, and a typography rule if the language needs one (French: `src/locales/frTypography.ts`).

#### How to translate an enterprise view

Enterprise views live in the private submodule `src/modules/enterprise` and use the same setup as the open-source views: add `locales/en/<area>.json` and `locales/fr/<area>.json` inside the module (or in `src/locales` with the same name), register the English file in `src/i18n/index.ts`, call `useI18n().t` inside `setup`, computed values and handlers (never at module load), use `<i18n-t>` slots instead of assembling sentences, `apiErrorMessage(error, 'errors.fallback.<x>')` for failed calls, and `formatDate` / `formatNumber` / `formatRelative` for dates and numbers. Never translate text that customers see or that defines bot behaviour. The list of enterprise screens still in English is in `docs/i18n-english-remaining.md`.

### Internationalisation guardrails

- `src/locales/parity.spec.ts` (runs with `npx vitest run`, blocks CI) requires every `locales/en/*.json` to have a `locales/fr` twin with identical keys and `{placeholder}` names.
- Format dates, numbers and relative times with `formatDate`, `formatNumber` and `formatRelative` from `@/i18n/format` instead of `toLocale*` / `Intl.*`; they follow the active language.
- `npm run i18n:check-text` is an advisory scan (always exits 0) that lists literal English text and `placeholder`/`title`/`aria-label`/`label`/`alt` attributes in every dashboard template (all of `src/` except `webclient`, `modules`, `__tests__` and `assets`). It runs after ESLint as part of `npm run lint` and never fails the command. Add brand names to `ALLOWLIST`, and intentionally untranslated examples or code samples to `ALLOWED` (with a reason), in `scripts/check-hardcoded-text.ts`.
