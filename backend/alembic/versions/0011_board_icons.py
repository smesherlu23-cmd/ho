"""Значки досок

Revision ID: 0011
Revises: 0010
Create Date: 2026-11-30
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0011"
down_revision: str | None = "0010"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("boards", sa.Column("icon_symbol", sa.String(32)))
    op.add_column("boards", sa.Column("icon_color", sa.String(32)))
    op.add_column("boards", sa.Column("icon_file_id", sa.Uuid()))
    op.create_check_constraint(
        "ck_boards_icon_symbol_color", "boards", "(icon_symbol IS NULL) = (icon_color IS NULL)"
    )
    op.create_check_constraint(
        "ck_boards_icon_symbol_or_file", "boards", "icon_symbol IS NULL OR icon_file_id IS NULL"
    )


def downgrade() -> None:
    op.drop_constraint("ck_boards_icon_symbol_or_file", "boards", type_="check")
    op.drop_constraint("ck_boards_icon_symbol_color", "boards", type_="check")
    op.drop_column("boards", "icon_file_id")
    op.drop_column("boards", "icon_color")
    op.drop_column("boards", "icon_symbol")
