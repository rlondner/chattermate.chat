# "Powered by ChatterMate" branding — removal & env-var toggle

Tracks every place the widget's "Powered by ChatterMate" branding was touched,
so the change can be reverted or re-toggled later without re-deriving it.

## Current state (as of this session)

The branding is **shown by default**, exactly as before, but can now be baked
out at build time with an env var:

```
# frontend/.env (or .env.dev / .env.prod, whichever the build reads)
VITE_SHOW_BRANDING=false
```

Then rebuild whichever bundle(s) you deploy:

```
npm run build:widget          # Vue iframe content → backend/assets/widget.js
npm run build:webclient:prod  # embed loader → dist/webclient/chattermate.min.js
npm run build:webclient:dev   # embed loader (dev) → public/webclient/chattermate.min.js
```

Unset, empty, or any value other than the literal string `false` keeps the
branding shown — this was a deliberate default, since "Powered by ChatterMate"
may be a license/attribution requirement for self-hosted deployments on
certain plans. Check ChatterMate's license terms before shipping a build with
it disabled.

Verified: in a `minify: true` (prod) build, setting the flag to `false`
fully dead-code-eliminates the branding markup and string from the output
bundle (not just hides it via CSS/JS at runtime). In an unminified dev build
the string stays in the file inside an unreachable `if (false) { ... }`
block, but still never renders.

## How the toggle works, per bundle

| Bundle | Built by | Mechanism |
|---|---|---|
| `backend/assets/widget.js` (Vue iframe: chat panel + Ask AI) | Vite (`vite.widget.config.ts`, via `build:widget`) | `import.meta.env.VITE_SHOW_BRANDING !== 'false'` read directly in `PanelFooter.vue` and `AskAiPanel.vue` |
| `chattermate.min.js` / loader (`chattermate.js`) | esbuild (`scripts/loader-build.ts`, via `build:webclient:dev` / `build:webclient:prod`) | `__CHATTERMATE_SHOW_BRANDING__` esbuild `define`, read in `chattermate.js` as `typeof __CHATTERMATE_SHOW_BRANDING__ === 'undefined' \|\| __CHATTERMATE_SHOW_BRANDING__` |

The esbuild path needed its own mechanism because `chattermate.js` is bundled
by esbuild, not Vite — `import.meta.env` doesn't exist there. This mirrors the
existing `__CHATTERMATE_API_URL__` / `__CHATTERMATE_FRAME_URL__` define
pattern already used in that file.

## Files touched

### Source — toggle added
- `frontend/src/webclient/panel/PanelFooter.vue` — `<a class="cm-footer__brand">` link restored, now behind `v-if="showBranding"` (`showBranding` computed from `import.meta.env.VITE_SHOW_BRANDING`).
- `frontend/src/webclient/AskAiPanel.vue` — `<a class="askai__brand">` link restored behind `v-if="showBranding"` (same flag), plus its `.askai__brand` CSS rules restored.
- `frontend/src/webclient/chattermate.js` — the connection-error card's footer (ChatterMate logo SVG + link) restored, wrapped in `if (typeof __CHATTERMATE_SHOW_BRANDING__ === 'undefined' || __CHATTERMATE_SHOW_BRANDING__) { ... }`, plus its `.chattermate-error-footer*` CSS restored.

### Build pipeline — new plumbing
- `frontend/scripts/loader-build.ts` — added `showBranding?: boolean` (default `true`) to `LoaderBuild`; added the `__CHATTERMATE_SHOW_BRANDING__` esbuild `define`.
- `frontend/scripts/build-webclient-prod.ts` — reads `process.env.VITE_SHOW_BRANDING !== 'false'`, passes `showBranding` to `buildLoader`.
- `frontend/scripts/build-webclient-dev.ts` — same, for the dev build.
- `frontend/.env.example` — documented the new `VITE_SHOW_BRANDING` variable.

### Tests — kept in sync with "shown by default"
- `frontend/src/__tests__/webclient/widgetBranding.spec.ts` — still asserts the branding renders by default in both the panel and Ask AI; the "only PanelFooter links to chattermate.chat" check now also asserts that link is gated by `v-if="showBranding"`. Excludes `PanelFooter_orig.vue` from its panel-source scan (see below).
- `frontend/src/__tests__/webclient/panelWidget.spec.ts` — branding-link assertions unchanged/restored.
- `frontend/src/__tests__/webclient/widgetPanelKinds.spec.ts` — branding assertion in the landing-page test unchanged/restored.
- `e2e/src/components/chat-widget.ts` — `poweredBy` locator getter unchanged/restored.

### Kept as-is (not reverted)
- `frontend/src/webclient/panel/PanelFooter_orig.vue` — an untracked backup of `PanelFooter.vue` from *before* this whole session (no toggle, unconditional branding link), kept at the user's request as a plain reference copy. It is **not** imported or compiled into any bundle.
- `frontend/src/webclient/copy.ts` — `PANEL_COPY.poweredBy` / `PANEL_COPY.brandName` strings; still used by `PanelFooter.vue`.
- Generated bundles (`frontend/public/webclient/chattermate.min.js`, `frontend/public/webclient/chattermate-legacy.min.js`, `backend/assets/widget.js`) — produced by the build scripts above; `chattermate.min.js` was regenerated during testing of this change (reflects current source, branding shown, matches default state). `chattermate-legacy.min.js` is a frozen snapshot of a past release used by an e2e CSP-fallback fixture/test and is not rebuilt by the normal pipeline.

## How to fully revert to the original (hardcoded, no toggle) behavior

Functionally, leaving `VITE_SHOW_BRANDING` unset already reproduces the
original always-on behavior — no revert needed for that outcome.

To remove the toggle mechanism itself and go back to plain hardcoded markup:
1. In `PanelFooter.vue` and `AskAiPanel.vue`, drop the `v-if="showBranding"` (and the `showBranding` const) so the link is unconditional again — `PanelFooter_orig.vue` has the exact original markup to copy from for the panel footer.
2. In `chattermate.js`, drop the `if (typeof __CHATTERMATE_SHOW_BRANDING__ ...)` wrapper so the footer is always appended.
3. Revert `scripts/loader-build.ts`, `scripts/build-webclient-dev.ts`, `scripts/build-webclient-prod.ts`, `.env.example` to drop the `showBranding` / `VITE_SHOW_BRANDING` plumbing.
4. Rebuild (`npm run build:widget && npm run build:webclient:prod`).

## How to fully remove the branding (the state before this note, no toggle)

1. Delete the markup/CSS blocks listed above under "Source — toggle added" instead of gating them (i.e. the edits made earlier in this session, before the toggle was added).
2. Revert the build-pipeline files listed above (no `showBranding` needed).
3. Revert the test files to assert *absence* instead of presence (the inverse of what's described here).
4. Rebuild.
