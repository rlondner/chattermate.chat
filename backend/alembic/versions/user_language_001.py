"""add language to users

The dashboard language a person chose for themselves. Null until they choose,
so the dashboard can fall back to the browser's language.

Revision ID: user_language_001
Revises: add_bot_language_001
Create Date: 2026-12-22 00:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# Keep revision ids under 32 characters: alembic_version.version_num is varchar(32).
revision: str = 'user_language_001'
down_revision: Union[str, None] = 'add_bot_language_001'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    uilanguage_enum = sa.Enum('EN', 'FR', name='uilanguage')
    uilanguage_enum.create(op.get_bind())

    op.add_column('users', sa.Column('language', uilanguage_enum, nullable=True))


def downgrade() -> None:
    op.drop_column('users', 'language')
    sa.Enum(name='uilanguage').drop(op.get_bind())
