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

"""Add AZURE_AI_FOUNDRY AI model type

Revision ID: add_azure_ai_foundry_model_001
Revises: chat_reply_client_id_001
Create Date: 2026-12-18 00:00:00.000000

"""
from typing import Sequence, Union
from alembic import op

# revision identifiers, used by Alembic.
revision: str = 'add_azure_ai_foundry_model_001'
down_revision: Union[str, None] = 'chat_reply_client_id_001'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.execute("ALTER TYPE aimodeltype ADD VALUE IF NOT EXISTS 'AZURE_AI_FOUNDRY'")


def downgrade() -> None:
    # PostgreSQL does not support removing enum values
    pass
