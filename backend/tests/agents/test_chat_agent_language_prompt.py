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
# self.agent_data always comes from JiraRepository.get_agent_with_jira_config(), whose
# customization is the Pydantic *schema* BotLanguage, not chat_agent.py's SQLAlchemy
# BotLanguage import — use the schema one here to exercise the real cross-class case.
from app.models.schemas.agent_customization import BotLanguage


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
