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
        "app.services.widget_bootstrap.sign_s3_url_stable",
        lambda url: url,
    )
    monkeypatch.setattr(
        "app.services.widget_bootstrap.widget_ui.for_visitors",
        lambda db, agent: ({}, None),
    )
    monkeypatch.setattr(
        "app.services.widget_bootstrap.widget_plan.visitor_rows",
        lambda db, agent: {"quick_actions": [], "chat_initiation_messages": []},
    )

    result = await _customization(db=Mock(), agent=agent)

    assert result["language"] == "FR"
