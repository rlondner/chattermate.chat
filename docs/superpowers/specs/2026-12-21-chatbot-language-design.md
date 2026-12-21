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

Currently `DEFAULT_CHAT_INITIATIONS` and `DEFAULT_QUICK_ACTIONS` in `agent_customization.py`, plus the welcome title/subtitle/message defaults, are hardcoded English lists/strings used when a merchant hasn't customized them.

These become per-language dicts, e.g.:

```python
DEFAULT_CHAT_INITIATIONS = {
    BotLanguage.EN: [...],
    BotLanguage.FR: [...],
}
```

When serializing customization for a bot that hasn't set these fields, the backend selects the default set matching that bot's `language`. Fields the merchant *has* set (free-text welcome message, custom quick actions) are untouched — merchants can already type French text into these fields today regardless of this feature; this only changes what ships out-of-the-box for an uncustomized French bot.

## 3. Widget frontend i18n mechanism

`backend/app/services/widget_bootstrap.py`'s `_customization()` adds `language` to the payload, so it flows into `window.__INITIAL_DATA__` alongside the rest of the bootstrap config (read by `frontend/src/webclient/prefetched-widget-data.ts`).

On the frontend (`frontend/src/webclient/`, Vue 3 + TypeScript, no existing i18n library):

- `copy.ts`'s `PANEL_COPY` and `new-chat.ts`'s strings become per-locale dictionaries: `COPY_EN` / `COPY_FR`, same keys, French strings translated.
- A small `getCopy(language)` helper selects the right dictionary (default `EN` if unset/unrecognized), seeded once from bootstrap data and exposed to components via the same import pattern already in use (so most `panel/*.vue` components only need their import source to change from a static object to the resolved one, not their usage).
- The two hardcoded-English gaps found in the current codebase — `chattermate.js:1800` ("Powered by ChatterMate") and `AskAiPanel.vue:410` — are folded into the same mechanism so no surface is left permanently English.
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
