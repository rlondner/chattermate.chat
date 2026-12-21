# Configurable Chatbot Language (French) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let a bot's widget be set to French (static UI strings, default greeting copy, and AI responses) while the admin dashboard stays English, configured via a new `language` field on `AgentCustomization`.

**Architecture:** A `BotLanguage` enum (`EN`/`FR`) column on `AgentCustomization`, mirrored in the Pydantic schema and exposed through the existing customization API, flows to the widget via `widget_bootstrap.py` and to the AI's system prompt via `chat_agent.py`. The widget's one centralized strings module (`copy.ts`) and the small `new-chat.ts` module become per-language dictionaries, mutated in place once at widget boot so none of their ~35 consuming components need to change. The admin dashboard gets a language dropdown and its "load default copy" button picks the matching language's defaults.

**Tech Stack:** Python/FastAPI/SQLAlchemy/Alembic (backend), Vue 3 + TypeScript (frontend widget + admin dashboard), pytest.

---

### Task 1: `BotLanguage` enum and column on `AgentCustomization`

**Files:**
- Modify: `backend/app/models/agent.py:50-53` (add enum after `WidgetPosition`), `backend/app/models/agent.py:71` (add column after `widget_position`)

- [ ] **Step 1: Add the enum and column**

In `backend/app/models/agent.py`, right after the `WidgetPosition` enum (after line 52):

```python
class BotLanguage(str, enum.Enum):
    EN = "EN"
    FR = "FR"
```

In `AgentCustomization`, right after the `widget_position` column (line 71):

```python
    language = Column(SQLEnum(BotLanguage), default=BotLanguage.EN, nullable=False)
```

- [ ] **Step 2: Commit**

```bash
git add backend/app/models/agent.py
git commit -m "feat: add BotLanguage enum and language column to AgentCustomization"
```

---

### Task 2: Migration

**Files:**
- Create: `backend/alembic/versions/add_bot_language_001.py`

- [ ] **Step 1: Write the migration**

Follow the exact pattern used for `chat_style`/`widget_position` in `backend/alembic/versions/6885c9f36712_add_chat_style_and_widget_position_to_agent_customizations.py`. Current head is `add_azure_ai_foundry_model_001` (confirmed via `alembic heads`).

```python
"""
Copyright 2024-2026 ChatterMate

Licensed under the Apache License, Version 2.0 (the "License");
you may not use this file except in compliance with the License.
You may obtain a copy of the License at

    http://www.apache.org/licenses/LICENSE-2.0

Unless required by applicable law or agreed to in writing, software
distributed under the License is distributed on an "AS IS" BASIS,
WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
See the License for the specific language governing permissions and
limitations under the License.
"""

"""add language to agent_customizations

Revision ID: add_bot_language_001
Revises: add_azure_ai_foundry_model_001
Create Date: 2026-12-21 00:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'add_bot_language_001'
down_revision: Union[str, None] = 'add_azure_ai_foundry_model_001'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    botlanguage_enum = sa.Enum('EN', 'FR', name='botlanguage')
    botlanguage_enum.create(op.get_bind())

    op.add_column('agent_customizations',
        sa.Column('language', botlanguage_enum, nullable=True)
    )

    op.execute("UPDATE agent_customizations SET language = 'EN' WHERE language IS NULL")

    op.alter_column('agent_customizations', 'language', nullable=False)


def downgrade() -> None:
    op.drop_column('agent_customizations', 'language')
    sa.Enum(name='botlanguage').drop(op.get_bind())
```

- [ ] **Step 2: Run the migration against your local DB**

Run: `cd backend && ./venv/Scripts/alembic.exe upgrade head` (or `make backend-migrate` from the repo root)
Expected: migration `add_bot_language_001` applies with no errors.

- [ ] **Step 3: Commit**

```bash
git add backend/alembic/versions/add_bot_language_001.py
git commit -m "feat: add migration for agent_customizations.language"
```

---

### Task 3: Pydantic schema — `language` field on customization

**Files:**
- Modify: `backend/app/models/schemas/agent_customization.py:44-47` (add `BotLanguage` mirror), `:175-176` (add field to `CustomizationBase`)

- [ ] **Step 1: Write the failing test**

Create `backend/tests/models/test_customization_language.py`:

```python
"""
Copyright 2024-2026 ChatterMate

Licensed under the Apache License, Version 2.0 (the "License");
you may not use this file except in compliance with the License.
You may obtain a copy of the License at

    http://www.apache.org/licenses/LICENSE-2.0

Unless required by applicable law or agreed to in writing, software
distributed under the License is distributed on an "AS IS" BASIS,
WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
See the License for the specific language governing permissions and
limitations under the License.
"""

from app.models.schemas.agent_customization import BotLanguage, CustomizationBase, CustomizationCreate


def test_language_defaults_to_english():
    assert CustomizationBase().language == BotLanguage.EN


def test_language_accepts_french():
    created = CustomizationCreate(language=BotLanguage.FR)
    assert created.language == BotLanguage.FR


def test_language_is_in_the_customization_schema():
    from app.models.schemas.agent_customization import customization_schema
    fields = customization_schema()["customization"]["properties"]
    assert "language" in fields
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd backend && python -m pytest tests/models/test_customization_language.py -v`
Expected: FAIL — `ImportError: cannot import name 'BotLanguage'`

- [ ] **Step 3: Add the enum and field**

In `backend/app/models/schemas/agent_customization.py`, right after the `WidgetPosition` enum (after line 46):

```python
class BotLanguage(str, enum.Enum):
    EN = "EN"
    FR = "FR"
```

In `CustomizationBase`, right after `widget_position` (line 176):

```python
    language: Optional[BotLanguage] = BotLanguage.EN
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd backend && python -m pytest tests/models/test_customization_language.py -v`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add backend/app/models/schemas/agent_customization.py backend/tests/models/test_customization_language.py
git commit -m "feat: add language field to agent customization schema"
```

---

### Task 4: Expose `language` in the widget bootstrap payload

**Files:**
- Modify: `backend/app/services/widget_bootstrap.py:196` (add `language` key in `_customization()`)
- Test: `backend/tests/services/test_widget_bootstrap_language.py` (create)

- [ ] **Step 1: Write the failing test**

First check whether `backend/tests/services/` already has a widget_bootstrap test file to follow its fixture style:

Run: `ls backend/tests/services/ | grep -i widget_bootstrap`

If one exists, add the test there following its existing fixtures instead of creating a new file. Otherwise create `backend/tests/services/test_widget_bootstrap_language.py`:

```python
"""
Copyright 2024-2026 ChatterMate

Licensed under the Apache License, Version 2.0 (the "License");
you may not use this file except in compliance with the License.
You may obtain a copy of the License at

    http://www.apache.org/licenses/LICENSE-2.0

Unless required by applicable law or agreed to in writing, software
distributed under the License is distributed on an "AS IS" BASIS,
WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
See the License for the specific language governing permissions and
limitations under the License.
"""

import pytest
from unittest.mock import Mock
from app.models.agent import BotLanguage
from app.services.widget_bootstrap import _customization


@pytest.mark.asyncio
async def test_customization_includes_the_bots_language(monkeypatch):
    agent = Mock()
    agent.customization = Mock()
    agent.customization.language = BotLanguage.FR
    agent.customization.photo_url = None
    agent.customization.chat_style = None
    agent.customization.widget_position = None
    agent.customization.show_citations = False
    agent.customization.collect_email = False
    agent.customization.show_ai_disclaimer = True
    agent.answers_with_ai = True

    monkeypatch.setattr(
        "app.services.widget_bootstrap.widget_ui.for_visitors",
        lambda db, agent: ({}, None),
    )
    monkeypatch.setattr(
        "app.services.widget_bootstrap.widget_plan.visitor_rows",
        lambda db, agent: {"quick_actions": [], "chat_initiation_messages": []},
    )
    monkeypatch.setattr("app.core.s3.sign_s3_url_stable", lambda url: url)

    result = await _customization(db=Mock(), agent=agent)

    assert result["language"] == "FR"
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd backend && python -m pytest tests/services/test_widget_bootstrap_language.py -v`
Expected: FAIL — `KeyError: 'language'`

- [ ] **Step 3: Add `language` to the payload**

In `backend/app/services/widget_bootstrap.py`, in `_customization()`, right after the `"widget_position"` key (line 196):

```python
        "language": customization.language.value if customization.language else "EN",
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd backend && python -m pytest tests/services/test_widget_bootstrap_language.py -v`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add backend/app/services/widget_bootstrap.py backend/tests/services/test_widget_bootstrap_language.py
git commit -m "feat: include bot language in widget bootstrap payload"
```

---

### Task 5: AI system-prompt language instruction

**Files:**
- Modify: `backend/app/agents/chat_agent.py:149-156` (add `_LANGUAGE_INSTRUCTIONS` constant after `_GROQ_JSON_INSTRUCTION`), `backend/app/agents/chat_agent.py:719-720` (append the instruction)
- Test: `backend/tests/agents/test_chat_agent_language_prompt.py` (create)

- [ ] **Step 1: Write the failing test**

Create `backend/tests/agents/test_chat_agent_language_prompt.py`, following the existing `test_chat_agent_transfer_prompt.py` pattern exactly:

```python
"""
Copyright 2024-2026 ChatterMate

Licensed under the Apache License, Version 2.0 (the "License");
you may not use this file except in compliance with the License.
You may obtain a copy of the License at

    http://www.apache.org/licenses/LICENSE-2.0

Unless required by applicable law or agreed to in writing, software
distributed under the License is distributed on an "AS IS" BASIS,
WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
See the License for the specific language governing permissions and
limitations under the License.
"""

from unittest.mock import MagicMock, Mock, patch
from uuid import uuid4

from sqlalchemy.orm import Session

from app.agents.chat_agent import ChatAgent
from app.models.agent import BotLanguage


def build_agent(language=None) -> ChatAgent:
    """A ChatAgent with everything external stubbed, to read the prompt it built."""
    agent_data = Mock()
    agent_data.name = "Support"
    agent_data.jira_enabled = False
    agent_data.transfer_to_human = False
    agent_data.ask_for_rating = False
    agent_data.ticketing_enabled = False
    agent_data.instructions = ["You are a helpful assistant"]
    if language is None:
        agent_data.customization = None
    else:
        agent_data.customization = Mock()
        agent_data.customization.language = language

    storage = Mock()
    storage.get_session_state.return_value = {"status": "active"}

    with patch('app.agents.chat_agent.get_db') as mock_get_db, \
         patch('app.agents.chat_agent.JiraRepository') as mock_jira_repo, \
         patch('app.tools.knowledge_search_byagent.KnowledgeSearchByAgent', return_value=Mock()), \
         patch('app.agents.chat_agent.EncryptedPostgresAgentStorage', return_value=storage), \
         patch('app.agents.chat_agent.settings.DATABASE_URL', "mock://test"), \
         patch.dict('os.environ', {}, clear=True):
        mock_get_db.return_value = iter([MagicMock(spec=Session)])
        mock_jira_repo.return_value.get_agent_with_jira_config.return_value = agent_data

        return ChatAgent(
            api_key="test-key",
            model_name="gpt-4",
            model_type="openai",
            org_id=str(uuid4()),
            agent_id=str(uuid4()),
            customer_id=str(uuid4()),
            session_id=str(uuid4()),
        )


def prompt_of(agent: ChatAgent) -> str:
    instructions = agent.agent.instructions
    text = "\n".join(instructions) if isinstance(instructions, list) else instructions
    return " ".join((text or "").split())


class TestLanguagePrompt:
    def test_french_bot_gets_the_language_instruction(self):
        prompt = prompt_of(build_agent(language=BotLanguage.FR)).lower()
        assert "respond in french by default" in prompt
        assert "switch to match their language" in prompt

    def test_english_bot_gets_no_language_instruction(self):
        prompt = prompt_of(build_agent(language=BotLanguage.EN)).lower()
        assert "respond in french" not in prompt

    def test_bot_with_no_customization_gets_no_language_instruction(self):
        prompt = prompt_of(build_agent(language=None)).lower()
        assert "respond in french" not in prompt
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd backend && python -m pytest tests/agents/test_chat_agent_language_prompt.py -v`
Expected: FAIL — the French assertion does not find the text (no instruction appended yet).

- [ ] **Step 3: Add the instruction constant**

In `backend/app/agents/chat_agent.py`, add the import (next to the other `app.models` imports, e.g. near line 46):

```python
from app.models.agent import BotLanguage
```

Right after `_GROQ_JSON_INSTRUCTION` (after line 156):

```python
# Appended to the system prompt for a bot configured to a non-English language.
# A soft default, not a hard override: the visitor's own language still wins if
# they write in something else, so a French bot doesn't lecture an English
# visitor back in French.
_LANGUAGE_INSTRUCTIONS = {
    BotLanguage.FR: (
        "\n\nRespond in French by default. If the visitor writes in a different "
        "language, switch to match their language for that reply."
    ),
}
```

- [ ] **Step 4: Append the instruction during prompt assembly**

In `backend/app/agents/chat_agent.py`, right after the accuracy/grounding block closes (after line 719, before the blank lines and `# Add transfer instructions if enabled` at line 723):

```python
            bot_language = getattr(getattr(self.agent_data, "customization", None), "language", None)
            system_message += _LANGUAGE_INSTRUCTIONS.get(bot_language, "")
```

- [ ] **Step 5: Run test to verify it passes**

Run: `cd backend && python -m pytest tests/agents/test_chat_agent_language_prompt.py -v`
Expected: PASS

- [ ] **Step 6: Run the existing chat_agent prompt tests to confirm no regression**

Run: `cd backend && python -m pytest tests/agents/ tests/agent/ -v`
Expected: PASS (existing tests use plain `Mock()` for `agent_data` without setting `.customization`, so `getattr(Mock(), "customization", None)` returns an auto-generated `Mock`, and `.get(mock_customization.language, "")` safely falls through to `""` since a `Mock` attribute never equals `BotLanguage.FR`)

- [ ] **Step 7: Commit**

```bash
git add backend/app/agents/chat_agent.py backend/tests/agents/test_chat_agent_language_prompt.py
git commit -m "feat: steer AI responses to the bot's configured language"
```

---

### Task 6: Frontend types — add `language` to `AgentCustomization`

**Files:**
- Modify: `frontend/src/types/agent.ts:119` (add `BotLanguage` type), `:136` (add field)

- [ ] **Step 1: Add the type and field**

In `frontend/src/types/agent.ts`, right after `WidgetPosition` (line 119):

```typescript
export type BotLanguage = 'EN' | 'FR'
```

In `AgentCustomization`, right after `widget_position` (line 136):

```typescript
  language?: BotLanguage
```

- [ ] **Step 2: Commit**

```bash
git add frontend/src/types/agent.ts
git commit -m "feat: add BotLanguage type to AgentCustomization"
```

---

### Task 7: Localize `copy.ts` (widget panel strings)

**Files:**
- Modify: `frontend/src/webclient/copy.ts` (restructure `PANEL_COPY`/`PANEL_PRESENCE_TEXT` into mutable, language-selectable dictionaries)
- Test: `frontend/src/__tests__/webclient/panelCopyLanguage.spec.ts` (create)

No other file needs to change: every consumer does `import { PANEL_COPY } from './copy'` and reads `PANEL_COPY.someKey` — `PANEL_COPY` keeps the same object identity and gets its values overwritten in place by `setPanelLanguage`, called once during widget bootstrap (Task 9) before any component renders.

- [ ] **Step 1: Write the failing test**

Create `frontend/src/__tests__/webclient/panelCopyLanguage.spec.ts`:

```typescript
/*
Copyright 2024-2026 ChatterMate

Licensed under the Apache License, Version 2.0 (the "License");
you may not use this file except in compliance with the License.
You may obtain a copy of the License at

    http://www.apache.org/licenses/LICENSE-2.0

Unless required by applicable law or agreed to in writing, software
distributed under the License is distributed on an "AS IS" BASIS,
WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
See the License for the specific language governing permissions and
limitations under the License.
*/

import { describe, expect, it } from 'vitest'
import { PANEL_COPY, PANEL_PRESENCE_TEXT, setPanelLanguage } from '../../webclient/copy'

describe('panel copy language', () => {
    it('defaults to English', () => {
        setPanelLanguage(undefined)
        expect(PANEL_COPY.poweredBy).toBe('Powered by')
        expect(PANEL_PRESENCE_TEXT.ai).toBe('Replies instantly')
    })

    it('switches every string to French, keys included', () => {
        setPanelLanguage('FR')
        expect(PANEL_COPY.poweredBy).toBe('Propulsé par')
        expect(PANEL_COPY.removeFile('photo.png')).toBe('Supprimer photo.png')
        expect(PANEL_PRESENCE_TEXT.ai).toBe('Répond instantanément')
        setPanelLanguage('EN') // reset for other specs sharing the module singleton
    })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd frontend && npx vitest run src/__tests__/webclient/panelCopyLanguage.spec.ts`
Expected: FAIL — `setPanelLanguage is not exported`

- [ ] **Step 3: Restructure `copy.ts`**

Replace the full contents of `frontend/src/webclient/copy.ts` with:

```typescript
/*
Copyright 2024-2026 ChatterMate

Licensed under the Apache License, Version 2.0 (the "License");
you may not use this file except in compliance with the License.
You may obtain a copy of the License at

    http://www.apache.org/licenses/LICENSE-2.0

Unless required by applicable law or agreed to in writing, software
distributed under the License is distributed on an "AS IS" BASIS,
WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
See the License for the specific language governing permissions and
limitations under the License.
*/

/**
 * Every visitor-facing string the redesigned widget (ui 2) adds, in one place, so
 * translating it later means this file (plan G6). Strings the classic widget
 * already owns (new-chat.ts, secretGuard, aiDisclaimer) are imported from there.
 *
 * PANEL_COPY and PANEL_PRESENCE_TEXT are mutable: setPanelLanguage() overwrites
 * their values in place (same object identity) so every one of their ~35
 * importers sees the selected language without being changed itself. Call it
 * once, before the widget first renders (see useWidgetCustomization.ts).
 */

import { PRESENCE_TEXT, type PresenceWording } from '../utils/widgetPresence'

type PanelCopy = typeof COPY_EN

const COPY_EN = {
    /** The header status while a reply is being worked on. */
    working: 'Working on it…',
    minimize: 'Minimize chat',
    expand: 'Expand chat',
    collapse: 'Make chat smaller',
    /** Takes the visitor down to replies that arrived while they read further up. */
    newMessages: 'New messages',
    /** The message log's accessible name (the e2e page object finds it by this). */
    messages: 'Messages',
    /** The typing indicator's accessible name (the e2e page object finds it by this). */
    replying: 'Agent is replying',
    /** The composer's accessible name. */
    message: 'Message',
    send: 'Send message',
    /** Shows the reply in full at once (server-side stop comes with plan 2.5). */
    stop: 'Stop',
    attach: 'Attach a file',
    /** While picked files upload. Same text as classic. */
    uploading: 'Uploading files...',
    /** The footer link: "Powered by ChatterMate" (its accessible name). */
    poweredBy: 'Powered by',
    brandName: 'ChatterMate',
    removeFile: (name: string) => `Remove ${name}`,
    /** The label row above an answer: the agent's own name, as the merchant wrote it. */
    answerLabel: (agent: string) => agent.trim() || 'Assistant',
    sources: 'Sources',
    /** The start state: greeting and headline when the agent set none (welcome_title / _subtitle). */
    welcomeTitle: 'Hi there',
    welcomeSubtitle: 'How can we help?',
    /** The suggestion rows' accessible name (quick_actions). */
    suggestions: 'Suggestions',
    suggestedForPage: 'Suggested for this page',
    popularQuestions: 'Popular questions',
    /** Why the suggestions rest while a typed message waits for the email. */
    suggestionsHeld: 'Your typed message is waiting for your email. Send it first or clear it to pick a suggestion.',
    /** The inline email card. Placeholder and button text as classic (the e2e page object uses them). */
    emailTitle: 'Before we start',
    emailText: "Enter your email and we'll continue the chat.",
    emailPlaceholder: 'you@example.com',
    emailLabel: 'Email',
    emailContinue: 'Continue to chat',
    emailWait: 'Please wait…',
    /** Shown on the card while a message waits for the email. */
    emailHeld: 'Your message is ready. It sends as soon as your email is in.',
    /** Connection and widget states. Same text as classic. */
    initializing: 'Initializing chat...',
    connecting: 'Connecting to chat service...',
    connectionFailed: 'Connection failed.',
    reconnect: 'Click here to reconnect',
    unavailableTitle: 'Chat Unavailable',
    unavailableText: 'This chat widget is not currently configured. Please contact the website administrator to enable chat support.',
    authErrorTitle: 'Authentication Error',
    refresh: 'Refresh Page',
    closeChat: 'Close chat',
    /** The end of a workflow conversation. Same text as classic. */
    chatEnded: 'This chat has ended.',
    startNewConversation: 'Click here to start a new conversation',
    continueLabel: 'Continue',
    /** The end-of-chat rating card (plan G4). "Submit Rating" and "N out of 5" as classic (e2e). */
    ratingTitle: 'Sorted. How did we do?',
    ratingPrompt: (name: string) => `Rate the chat session that you had with ${name || 'our agent'}`,
    ratingOption: (n: number) => `${n} out of 5`,
    ratingLow: 'Not good',
    ratingHigh: 'Excellent',
    ratingFeedbackLabel: 'Your feedback (optional)',
    ratingFeedbackPlaceholder: 'Please share your feedback (optional)',
    ratingSubmit: 'Submit Rating',
    ratingSubmitting: 'Submitting...',
    ratingThanks: 'Thank you for your rating!',
    /** Workflow forms and questions. Same text as classic. */
    submit: 'Submit',
    submitting: 'Submitting...',
    selectPlaceholder: 'Select an option',
    /** Read out when a form is refused: what to fix. */
    formErrors: (errors: string[]) =>
        `${errors.length === 1 ? 'Please fix 1 field' : `Please fix ${errors.length} fields`}: ${errors.join('. ')}`,
    yourAnswer: 'Your input',
    answerPlaceholder: 'Type your message here...',
    /** Your conversations (plan phase 5). */
    history: 'Your conversations',
    historyCount: (n: number) => (n === 1 ? '1 conversation' : `${n} conversations`),
    openHistory: 'Your conversations',
    back: 'Back',
    newChatFromHistory: 'Start a new chat',
    searchConversations: 'Search your conversations',
    searchCapped: 'Searched your 200 most recent conversations.',
    noConversations: 'No conversations yet.',
    noMatches: (q: string) => `Nothing found for "${q}".`,
    askInNewChat: (q: string) => `Ask about "${q}" in a new chat`,
    recent: 'Recent',
    allConversations: 'All conversations',
    groupOpen: 'Open',
    groupToday: 'Today',
    groupWeek: 'This week',
    groupMonth: 'This month',
    youPrefix: 'You: ',
    resolvedBy: (name: string) => `With ${name}`,
    continueConversation: 'Continue this conversation',
    backToChat: 'Back to the chat',
    loadingConversation: 'Loading…',
    earlierMessages: 'Show earlier messages',
    continueFailed: "Couldn't continue that conversation. Please try again.",
    /** Chats from the visitor's other browsers, after an email check from the history screen. */
    otherDevices: 'Chatted with us on another device?',
    otherDevicesShown: (masked: string) => `Including chats confirmed with ${masked}`,
    /** Files on messages and in the composer, and the image preview. */
    stagedFiles: 'Files to send',
    previewImage: (name: string) => `Preview ${name}`,
    opensInNewTab: '(opens in a new tab)',
    /** Answers (plan phase 2): source numbers, actions, follow-ups and handover. */
    sourceNumber: (n: number) => `source ${n}`,
    sourceChip: (n: number, label: string) => `Source ${n}: ${label}`,
    answerActions: 'Answer actions',
    copyAnswer: 'Copy answer',
    copied: 'Copied',
    helpful: 'Helpful',
    notHelpful: 'Not helpful',
    followUps: 'Ask next',
    handoverConnecting: 'Connecting you to the team',
    handoverOffline: 'Our team will get back to you',
    /** The start-state row that opens the org's public help center. */
    helpCenter: 'Browse the help center',
    imagePreview: 'Image preview',
    closePreview: 'Close preview',
}

const COPY_FR: PanelCopy = {
    working: 'Traitement en cours…',
    minimize: 'Réduire le chat',
    expand: 'Agrandir le chat',
    collapse: 'Rendre le chat plus petit',
    newMessages: 'Nouveaux messages',
    messages: 'Messages',
    replying: "L'agent répond",
    message: 'Message',
    send: 'Envoyer le message',
    stop: 'Arrêter',
    attach: 'Joindre un fichier',
    uploading: 'Envoi des fichiers...',
    poweredBy: 'Propulsé par',
    brandName: 'ChatterMate',
    removeFile: (name: string) => `Supprimer ${name}`,
    answerLabel: (agent: string) => agent.trim() || 'Assistant',
    sources: 'Sources',
    welcomeTitle: 'Bonjour',
    welcomeSubtitle: 'Comment pouvons-nous vous aider ?',
    suggestions: 'Suggestions',
    suggestedForPage: 'Suggéré pour cette page',
    popularQuestions: 'Questions fréquentes',
    suggestionsHeld: "Votre message en cours d'écriture attend votre e-mail. Envoyez-le d'abord ou effacez-le pour choisir une suggestion.",
    emailTitle: 'Avant de commencer',
    emailText: "Saisissez votre e-mail pour continuer la conversation.",
    emailPlaceholder: 'vous@exemple.com',
    emailLabel: 'E-mail',
    emailContinue: 'Continuer la conversation',
    emailWait: 'Veuillez patienter…',
    emailHeld: "Votre message est prêt. Il sera envoyé dès que votre e-mail sera renseigné.",
    initializing: 'Initialisation du chat...',
    connecting: 'Connexion au service de chat...',
    connectionFailed: 'Échec de la connexion.',
    reconnect: 'Cliquez ici pour vous reconnecter',
    unavailableTitle: 'Chat indisponible',
    unavailableText: "Ce chat n'est pas configuré actuellement. Veuillez contacter l'administrateur du site pour activer le support par chat.",
    authErrorTitle: "Erreur d'authentification",
    refresh: 'Actualiser la page',
    closeChat: 'Fermer le chat',
    chatEnded: 'Cette conversation est terminée.',
    startNewConversation: 'Cliquez ici pour démarrer une nouvelle conversation',
    continueLabel: 'Continuer',
    ratingTitle: "C'est noté. Comment était-ce ?",
    ratingPrompt: (name: string) => `Évaluez la conversation que vous avez eue avec ${name || 'notre agent'}`,
    ratingOption: (n: number) => `${n} sur 5`,
    ratingLow: 'Pas satisfait',
    ratingHigh: 'Excellent',
    ratingFeedbackLabel: 'Votre avis (facultatif)',
    ratingFeedbackPlaceholder: 'Partagez votre avis (facultatif)',
    ratingSubmit: "Envoyer l'évaluation",
    ratingSubmitting: 'Envoi en cours...',
    ratingThanks: 'Merci pour votre évaluation !',
    submit: 'Envoyer',
    submitting: 'Envoi en cours...',
    selectPlaceholder: 'Sélectionnez une option',
    formErrors: (errors: string[]) =>
        `${errors.length === 1 ? 'Veuillez corriger 1 champ' : `Veuillez corriger ${errors.length} champs`} : ${errors.join('. ')}`,
    yourAnswer: 'Votre réponse',
    answerPlaceholder: 'Écrivez votre message ici...',
    history: 'Vos conversations',
    historyCount: (n: number) => (n === 1 ? '1 conversation' : `${n} conversations`),
    openHistory: 'Vos conversations',
    back: 'Retour',
    newChatFromHistory: 'Démarrer une nouvelle conversation',
    searchConversations: 'Rechercher dans vos conversations',
    searchCapped: 'Recherche effectuée sur vos 200 conversations les plus récentes.',
    noConversations: 'Aucune conversation pour le moment.',
    noMatches: (q: string) => `Aucun résultat pour « ${q} ».`,
    askInNewChat: (q: string) => `Demander « ${q} » dans une nouvelle conversation`,
    recent: 'Récentes',
    allConversations: 'Toutes les conversations',
    groupOpen: 'Ouverte',
    groupToday: "Aujourd'hui",
    groupWeek: 'Cette semaine',
    groupMonth: 'Ce mois-ci',
    youPrefix: 'Vous : ',
    resolvedBy: (name: string) => `Avec ${name}`,
    continueConversation: 'Continuer cette conversation',
    backToChat: 'Retour au chat',
    loadingConversation: 'Chargement…',
    earlierMessages: 'Afficher les messages précédents',
    continueFailed: "Impossible de continuer cette conversation. Veuillez réessayer.",
    otherDevices: 'Avez-vous déjà discuté avec nous sur un autre appareil ?',
    otherDevicesShown: (masked: string) => `Y compris les conversations confirmées avec ${masked}`,
    stagedFiles: 'Fichiers à envoyer',
    previewImage: (name: string) => `Aperçu de ${name}`,
    opensInNewTab: "(s'ouvre dans un nouvel onglet)",
    sourceNumber: (n: number) => `source ${n}`,
    sourceChip: (n: number, label: string) => `Source ${n} : ${label}`,
    answerActions: 'Actions sur la réponse',
    copyAnswer: 'Copier la réponse',
    copied: 'Copié',
    helpful: 'Utile',
    notHelpful: 'Pas utile',
    followUps: 'Poser une autre question',
    handoverConnecting: "Connexion à l'équipe en cours",
    handoverOffline: 'Notre équipe vous répondra prochainement',
    helpCenter: "Parcourir le centre d'aide",
    imagePreview: "Aperçu de l'image",
    closePreview: "Fermer l'aperçu",
}

/** The header's status line, by who answers. Human and away keep the classic, honest wording.
 * The AI is not named here or on answers: the footer's disclaimer says it once. */
const PRESENCE_EN: PresenceWording = {
    ...PRESENCE_TEXT,
    ai: 'Replies instantly',
}

const PRESENCE_FR: PresenceWording = {
    ai: 'Répond instantanément',
    human: 'En ligne · répond généralement en quelques minutes',
    away: 'Absent · nous répondrons à notre retour',
    offline: 'Hors ligne · nous répondrons à notre retour',
}

export const PANEL_COPY: PanelCopy = { ...COPY_EN }
export const PANEL_PRESENCE_TEXT: PresenceWording = { ...PRESENCE_EN }

/**
 * Overwrites PANEL_COPY and PANEL_PRESENCE_TEXT in place (same object identity)
 * so every importer sees the selected language. Call once, before the widget's
 * first render — see useWidgetCustomization.ts's initializeFromData.
 */
export function setPanelLanguage(language: string | undefined): void {
    Object.assign(PANEL_COPY, language === 'FR' ? COPY_FR : COPY_EN)
    Object.assign(PANEL_PRESENCE_TEXT, language === 'FR' ? PRESENCE_FR : PRESENCE_EN)
}

/**
 * The dashboard preview's sample conversation (usePreviewController): a question,
 * an answer citing its sources, and the in-app action it took.
 */
export const PREVIEW_SAMPLE_COPY = {
    question: 'Do you offer free returns?',
    answer: 'Yes, returns are free for 30 days. Start one from your order page and we will email you a prepaid label.',
    sources: [
        { name: 'Returns policy', type: 'url' },
        { name: 'Shipping FAQ', type: 'file' },
    ],
    receipt: 'Opened your order page',
    /** What the visitor might ask next. */
    followUps: ['How long does a refund take?', 'Can I exchange instead?'],
} as const
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd frontend && npx vitest run src/__tests__/webclient/panelCopyLanguage.spec.ts`
Expected: PASS

- [ ] **Step 5: Run the full widget test suite to confirm no regression**

Run: `cd frontend && npx vitest run src/__tests__/webclient src/__tests__/composables`
Expected: PASS — `PANEL_COPY`/`PANEL_PRESENCE_TEXT` still have the same keys and English values by default, so every existing assertion against them (e.g. `'Powered by'`, `'Track my order'` in quick-action tests, etc.) is unaffected.

- [ ] **Step 6: Commit**

```bash
git add frontend/src/webclient/copy.ts frontend/src/__tests__/webclient/panelCopyLanguage.spec.ts
git commit -m "feat: add French translations and language switching to widget panel copy"
```

---

### Task 8: Localize `new-chat.ts`

**Files:**
- Modify: `frontend/src/webclient/new-chat.ts` (make the exported strings mutable via live bindings)
- Test: `frontend/src/__tests__/webclient/newChatLanguage.spec.ts` (create)

`export let` gives live ES-module bindings: every file that does `import { NEW_CHAT_LABEL } from './new-chat'` sees the current value, so no consumer needs to change.

- [ ] **Step 1: Write the failing test**

Create `frontend/src/__tests__/webclient/newChatLanguage.spec.ts`:

```typescript
/*
Copyright 2024-2026 ChatterMate

Licensed under the Apache License, Version 2.0 (the "License");
you may not use this file except in compliance with the License.
You may obtain a copy of the License at

    http://www.apache.org/licenses/LICENSE-2.0

Unless required by applicable law or agreed to in writing, software
distributed under the License is distributed on an "AS IS" BASIS,
WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
See the License for the specific language governing permissions and
limitations under the License.
*/

import { describe, expect, it } from 'vitest'
import { NEW_CHAT_LABEL, setNewChatLanguage } from '../../webclient/new-chat'

describe('new chat language', () => {
    it('switches to French and back', () => {
        setNewChatLanguage('FR')
        expect(NEW_CHAT_LABEL).toBe('Démarrer une nouvelle conversation')

        setNewChatLanguage('EN')
        expect(NEW_CHAT_LABEL).toBe('Start a new chat')
    })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd frontend && npx vitest run src/__tests__/webclient/newChatLanguage.spec.ts`
Expected: FAIL — `setNewChatLanguage is not exported`

- [ ] **Step 3: Rewrite `new-chat.ts`**

Replace the full contents of `frontend/src/webclient/new-chat.ts` with:

```typescript
/*
 * Copyright 2024-2026 ChatterMate
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

/**
 * Copy for the "New chat" control. Starting a new chat ends the current one for
 * good, so both surfaces (chat header and the Ask AI bar) ask the same question in
 * the same words, from here.
 *
 * These are `export let`, not `export const`: setNewChatLanguage() reassigns
 * them, and ES module imports are live bindings, so every importer sees the
 * change without being changed itself. Call it once, before the widget's first
 * render (see useWidgetCustomization.ts).
 */
export let NEW_CHAT_LABEL = 'Start a new chat'
export let NEW_CHAT_CONFIRM_QUESTION = 'Start a new chat? This ends the current one.'
export let NEW_CHAT_CONFIRM_ACTION = 'Start new chat'
export let NEW_CHAT_CANCEL_ACTION = 'Cancel'
export let NEW_CHAT_FAILED_TEXT = "Couldn't start a new chat. Please try again."

/** How long the confirmation stays up before it gives up on being answered. */
export const NEW_CHAT_CONFIRM_TIMEOUT_MS = 15000

export function setNewChatLanguage(language: string | undefined): void {
    const fr = language === 'FR'
    NEW_CHAT_LABEL = fr ? 'Démarrer une nouvelle conversation' : 'Start a new chat'
    NEW_CHAT_CONFIRM_QUESTION = fr
        ? 'Démarrer une nouvelle conversation ? Cela mettra fin à la conversation en cours.'
        : 'Start a new chat? This ends the current one.'
    NEW_CHAT_CONFIRM_ACTION = fr ? 'Démarrer une nouvelle conversation' : 'Start new chat'
    NEW_CHAT_CANCEL_ACTION = fr ? 'Annuler' : 'Cancel'
    NEW_CHAT_FAILED_TEXT = fr
        ? "Impossible de démarrer une nouvelle conversation. Veuillez réessayer."
        : "Couldn't start a new chat. Please try again."
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd frontend && npx vitest run src/__tests__/webclient/newChatLanguage.spec.ts`
Expected: PASS

- [ ] **Step 5: Run the existing new-chat consumer tests to confirm no regression**

Run: `cd frontend && npx vitest run src/__tests__/webclient/widgetNewChat.spec.ts src/__tests__/composables/useNewChat.spec.ts`
Expected: PASS — default values are unchanged English strings.

- [ ] **Step 6: Commit**

```bash
git add frontend/src/webclient/new-chat.ts frontend/src/__tests__/webclient/newChatLanguage.spec.ts
git commit -m "feat: add French translations and language switching to new-chat copy"
```

---

### Task 9: Wire the bot's language into widget bootstrap

**Files:**
- Modify: `frontend/src/composables/useWidgetCustomization.ts:17-22` (imports), `:82-88` (`initializeFromData`)

- [ ] **Step 1: Write the failing test**

Check for an existing spec file first:

Run: `ls frontend/src/__tests__/composables/ | grep -i WidgetCustomization`

If `useWidgetCustomization.spec.ts` exists, add a test there following its fixture style. Otherwise create `frontend/src/__tests__/composables/useWidgetCustomizationLanguage.spec.ts`:

```typescript
/*
Copyright 2024-2026 ChatterMate

Licensed under the Apache License, Version 2.0 (the "License");
you may not use this file except in compliance with the License.
You may obtain a copy of the License at

    http://www.apache.org/licenses/LICENSE-2.0

Unless required by applicable law or agreed to in writing, software
distributed under the License is distributed on an "AS IS" BASIS,
WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
See the License for the specific language governing permissions and
limitations under the License.
*/

import { afterEach, describe, expect, it } from 'vitest'
import { useWidgetCustomization } from '../../composables/useWidgetCustomization'
import { PANEL_COPY, setPanelLanguage } from '../../webclient/copy'

describe('useWidgetCustomization language wiring', () => {
    afterEach(() => {
        delete (window as any).__INITIAL_DATA__
        setPanelLanguage('EN')
    })

    it('sets the panel copy language from window.__INITIAL_DATA__', () => {
        ;(window as any).__INITIAL_DATA__ = {
            widgetId: 'w1',
            agentName: 'Support',
            customization: { language: 'FR' },
            customerId: '',
            customer: {},
        }

        const { initializeFromData } = useWidgetCustomization()
        initializeFromData()

        expect(PANEL_COPY.poweredBy).toBe('Propulsé par')
    })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd frontend && npx vitest run src/__tests__/composables/useWidgetCustomizationLanguage.spec.ts`
Expected: FAIL — `PANEL_COPY.poweredBy` is still `'Powered by'`

- [ ] **Step 3: Wire it up**

In `frontend/src/composables/useWidgetCustomization.ts`, add imports after the existing ones (after line 22):

```typescript
import { setPanelLanguage } from '../webclient/copy'
import { setNewChatLanguage } from '../webclient/new-chat'
```

Replace `initializeFromData` (lines 82-88) with:

```typescript
    // Initialize from window.__INITIAL_DATA__
    const initializeFromData = () => {
        const initialData = window.__INITIAL_DATA__
        if (initialData) {
            const language = (initialData.customization as { language?: string } | undefined)?.language
            setPanelLanguage(language)
            setNewChatLanguage(language)
            applyCustomization(initialData.customization || {})
            agentName.value = initialData.agentName || ''
        }
    }
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd frontend && npx vitest run src/__tests__/composables/useWidgetCustomizationLanguage.spec.ts`
Expected: PASS

- [ ] **Step 5: Run the full frontend test suite to confirm no regression**

Run: `cd frontend && npx vitest run`
Expected: PASS

- [ ] **Step 6: Commit**

```bash
git add frontend/src/composables/useWidgetCustomization.ts frontend/src/__tests__/composables/useWidgetCustomizationLanguage.spec.ts
git commit -m "feat: apply the bot's language to the widget on bootstrap"
```

---

### Task 10: Admin UI — language dropdown and localized default copy

**Files:**
- Modify: `frontend/src/components/agent/AgentCustomizationView.vue:55-68` (add French default arrays), `:95-116` and `:416-438` (add `language` to the local `customization` ref), `:585-587` and `:635-637` (pick the language's defaults), `:1136-1144` (add the dropdown)

- [ ] **Step 1: Add French default arrays**

In `frontend/src/components/agent/AgentCustomizationView.vue`, right after `DEFAULT_QUICK_ACTIONS` (after line 68):

```typescript
const DEFAULT_CHAT_INITIATIONS_FR = [
    "👋 Bonjour ! Besoin d'aide ? Posez-moi vos questions !",
    "💬 Une question ? Je suis là pour vous aider !",
    "🤝 Bienvenue ! Comment puis-je vous aider aujourd'hui ?",
    "✨ Des questions ? Discutons-en !",
    "👨‍💼 Besoin d'assistance ? Cliquez pour nous contacter !"
]

const DEFAULT_QUICK_ACTIONS_FR = [
    "Suivre ma commande",
    "Faire un retour",
    "Parler à un humain"
]
```

- [ ] **Step 2: Add `language` to the local customization ref**

At line 107 (right after `chat_style: props.agent.customization?.chat_style ?? 'CHATBOT',`):

```typescript
    language: props.agent.customization?.language ?? 'EN',
```

At line 429 (right after `chat_style: newCustomization.chat_style ?? 'CHATBOT',` in the prop-sync `watch`):

```typescript
            language: newCustomization.language ?? 'EN',
```

- [ ] **Step 3: Make "load defaults" pick the matching language**

Replace `loadDefaultInitiations` (lines 585-587):

```typescript
const loadDefaultInitiations = () => {
    customization.value.chat_initiation_messages =
        customization.value.language === 'FR' ? [...DEFAULT_CHAT_INITIATIONS_FR] : [...DEFAULT_CHAT_INITIATIONS]
}
```

Replace `loadDefaultQuickActions` (lines 635-637):

```typescript
const loadDefaultQuickActions = () => {
    customization.value.quick_actions =
        customization.value.language === 'FR' ? [...DEFAULT_QUICK_ACTIONS_FR] : [...DEFAULT_QUICK_ACTIONS]
}
```

- [ ] **Step 4: Add the dropdown**

In the template, right before the `collect_email` toggle (before line 1136):

```html
                    <label class="citations-toggle">
                        <span class="citations-toggle-text">
                            <span class="citations-toggle-title">Chatbot language</span>
                            <span class="citations-toggle-desc">What language the widget and its AI replies use. The dashboard stays in English.</span>
                        </span>
                        <select v-model="customization.language" class="language-select">
                            <option value="EN">English</option>
                            <option value="FR">French</option>
                        </select>
                    </label>

```

Add the matching style near the other `.citations-toggle` rules (same `<style>` block):

```css
.language-select {
    padding: 6px 10px;
    border-radius: 6px;
    border: 1px solid var(--border-color, #DEE2E6);
    font-size: 14px;
}
```

- [ ] **Step 5: Manual check**

Run: `cd frontend && npm run dev`, open an agent's Customization tab, confirm the "Chatbot language" dropdown appears, switching it to French and clicking "load defaults" on chat initiations/quick actions fills the French arrays, and saving persists `language: "FR"` (check the network request body).

- [ ] **Step 6: Commit**

```bash
git add frontend/src/components/agent/AgentCustomizationView.vue
git commit -m "feat: add chatbot language dropdown and French default copy to the admin dashboard"
```

---

## Not covered by this plan

- The admin dashboard's own UI chrome stays English-only (by design — see the spec's non-goals).
- The dashboard's live chat preview (`AgentPanelPreview.vue` / `usePreviewController` / `useWidgetPresentation.ts`) is not switched to French when previewing a French bot — it continues to preview in English. Worth a follow-up if merchants find it confusing, but out of scope here.
- Found during Task 7 review, confirmed broader during Task 9's review: `AgentPanelPreview.vue` mounts the REAL `PanelWidget.vue` component tree (via `usePreviewController`), not a mock — and that tree reads the mutable `PANEL_COPY`/`PANEL_PRESENCE_TEXT`/`NEW_CHAT_LABEL` singletons directly in multiple places, not just via `useWidgetPresentation.ts`'s presence line: `PanelHeader.vue` (status text, button labels), `AskAiPanel.vue` (new-chat label), and the message/answer-citation rendering path (`MessageList.vue` → `AnswerMessage.vue` → `answer-links.ts`, "Sources"/citation text) all read these directly. Since Task 9 wires `setPanelLanguage`/`setNewChatLanguage` into the real widget's bootstrap (`WidgetBuilder.vue` → `useWidgetController` → `useWidgetCustomization`), an admin who opens a French bot's live widget builder and then, in the same browser tab/session, opens any agent's preview panel without a full page reload will transiently see French text throughout that preview — not just in the presence line. Properly fixing this means giving `AgentPanelPreview.vue`'s preview path its own language-pinned copy (e.g. a provide/inject context carrying `COPY_EN`/`PRESENCE_EN` that the shared components read instead of the module-level singletons when rendering under preview), which is a real refactor of how the preview and the live widget share components — left as a follow-up, not fixed in this plan, to avoid scope-creeping a cross-cutting refactor into Tasks 7-9. A one-line warning comment was added at the activation site (`useWidgetCustomization.ts`'s `initializeFromData`) pointing back to this note.
- A third language is not implemented, though `copy.ts`'s `COPY_XX` pattern and the `BotLanguage` enum make adding one a small, bounded change (one more dict + one more enum value + translations).
