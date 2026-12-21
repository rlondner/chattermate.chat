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
