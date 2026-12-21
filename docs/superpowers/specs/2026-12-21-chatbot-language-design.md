# Configurable Chatbot Language (French support)

## Goal

Allow a chatbot widget to be configured to operate in French, independent of the admin dashboard (which stays English-only). Covers three visitor-facing surfaces: static widget UI strings, default greeting/canned messages, and the AI's response language. Configured per bot/widget via the existing `AgentCustomization` model.

## Non-goals

- Translating the admin dashboard UI.
- Auto-detecting visitor language without an explicit per-bot setting.
- Supporting languages beyond English/French right now (though the mechanism should make adding a third cheap).

## 1. Backend data model

Add a `BotLanguage(str, Enum)` to `backend/app/models/agent.py`, next to the existing `ChatStyle`/`WidgetPosition` enums, following the same pattern as `AIModelType` (`backend/app/models/ai_config.py`):

```python
class BotLanguage(str, Enum):
    EN = "EN"
    FR = "FR"
```

Add a `language` column to `AgentCustomization`:

```python
language = Column(SQLEnum(BotLanguage), default=BotLanguage.EN, nullable=False)
```

`AgentCustomization` is the right home — it's already where all other visitor-facing presentation settings live (`welcome_title`, `welcome_subtitle`, `welcome_message`, `chat_initiation_messages`, `quick_actions`, `chat_style`, `widget_position`).

Mirror the enum and field in `backend/app/models/schemas/agent_customization.py`:
- `CustomizationBase` — response field, default `BotLanguage.EN`.
- `CustomizationCreate` — write-time validation (enum membership only, no length cap needed).

No new API routes are needed: the existing `POST /agents/{agent_id}/customization` and the `GET` list/detail endpoints in `backend/app/api/agent.py` already accept/return the full `CustomizationCreate`/`CustomizationResponse` body, so the new field is automatically exposed.

A migration adds the `language` column with `default='EN'`, so existing bots are unaffected.

## 2. Default copy per language

Correction from investigation: `DEFAULT_CHAT_INITIATIONS`/`DEFAULT_QUICK_ACTIONS` in `backend/app/models/schemas/agent_customization.py` are unused dead code — there is no backend-side runtime fallback. The actual default-filling mechanism is a "load defaults" button in the admin dashboard (`AgentCustomizationView.vue`'s `loadDefaultInitiations`/`loadDefaultQuickActions`, backed by its own English `DEFAULT_CHAT_INITIATIONS`/`DEFAULT_QUICK_ACTIONS` arrays), which writes a one-time copy into `chat_initiation_messages`/`quick_actions` for the merchant to keep editing. If a bot is uncustomized, the widget simply shows none of these (empty arrays).

The one truly automatic fallback is the widget's own `welcomeTitle`/`welcomeSubtitle` ('Hi there' / 'How can we help?' in `copy.ts`), used when `welcome_title`/`welcome_subtitle` are unset — already covered by making `copy.ts` language-aware (section 3).

So "ship French default copy" means: add French counterparts to the admin dashboard's `DEFAULT_CHAT_INITIATIONS`/`DEFAULT_QUICK_ACTIONS` arrays, and have its "load defaults" buttons pick the set matching the bot's `language`. Fields the merchant *has* set are untouched — merchants can already type French text into these fields today regardless of this feature.

## 3. Widget frontend i18n mechanism

`backend/app/services/widget_bootstrap.py`'s `_customization()` adds `language` to the payload, so it flows into `window.__INITIAL_DATA__` alongside the rest of the bootstrap config (read by `frontend/src/webclient/prefetched-widget-data.ts`).

On the frontend (`frontend/src/webclient/`, Vue 3 + TypeScript, no existing i18n library):

- `copy.ts`'s `PANEL_COPY` and `new-chat.ts`'s strings become per-locale dictionaries: `COPY_EN` / `COPY_FR`, same keys, French strings translated.
- `PANEL_COPY`/`PANEL_PRESENCE_TEXT` stay mutable objects with the same identity; a `setPanelLanguage(language)` call overwrites their values in place from `COPY_EN`/`COPY_FR`, called once during widget bootstrap (before first render). This means none of `copy.ts`'s ~35 importing components need to change — they keep doing `PANEL_COPY.someKey`.
- Correction from investigation: there are no other hardcoded-English gaps — `chattermate.js` and `AskAiPanel.vue` do not hardcode "Powered by ChatterMate" (that string only exists in `copy.ts`'s `PANEL_COPY.poweredBy`, already centralized); no extra fold-in is needed.
- Adding a third language later means adding one more `COPY_XX` object with the same keys — no structural change.

## 4. AI response steering

In `backend/app/agents/chat_agent.py`, in the unconditional code-owned instruction block (~line 705-719, immediately after the existing "keep responses concise" / tool-usage rules), append one instruction when the bot's `language != EN`:

> "Respond in French by default. If the visitor writes in a different language, switch to match their language for that reply."

Sourced from `self.agent_data.customization.language`. This is appended once per agent build; English bots (the default) get no extra instruction, so existing behavior is unchanged.

## 5. Admin UI exposure

Add a `language` dropdown (English / French) to the existing agent customization settings form, alongside `chat_style`/`widget_position` — same form, one more enum field, same component patterns. The admin dashboard itself remains English-only; this control only sets the *chatbot's* language.

## 6. Testing

- Backend: unit test that `language=FR` on `AgentCustomization` yields French defaults (when uncustomized) and that `chat_agent.py`'s system-message assembly appends the French-language instruction for `FR` and omits it for `EN`.
- Frontend: manual check that switching the bootstrap `language` value swaps visible widget strings (welcome copy, placeholders, "Powered by", quick actions).
- No changes to model/provider logic (`agno_utils.py`), so existing tests there are unaffected.
