# Final fix report
- CRITICAL: `language` now in session_user_payload (login/refresh/me) and signup user dict; backend tests + e2e step added. Frontend User type and syncLocaleFromUser already handled it.
- Minor: last-call-wins tokens in applyLocale and choose (+ vitest); Node 22; CRM doc entry; inbox comment; widget guard follows .js; primevueLocale kept (used by i18n.spec).
- Tests: vitest 3866 passed; vue-tsc clean; pytest test_user_language + test_users 77 passed, 2 skipped. e2e tsc clean (not run).
