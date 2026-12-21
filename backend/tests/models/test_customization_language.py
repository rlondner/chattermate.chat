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
