"""backfill product image_url and image_alt

Revision ID: 65da6d5aa3f0
Revises: 80174b013a79
Create Date: 2026-11-30 13:54:21.349696

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
import sqlmodel


# revision identifiers, used by Alembic.
revision: str = '65da6d5aa3f0'
down_revision: Union[str, Sequence[str], None] = '80174b013a79'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Backfill image_url from category slug and image_alt from product name."""
    op.execute(
        """
        UPDATE products AS p
        SET image_url = '/static/images/categories/' || replace(lower(c.name), ' ', '-') || '.jpg',
            image_alt = p.name
        FROM categories AS c
        WHERE p.category_id = c.category_id
        """
    )


def downgrade() -> None:
    """Reset image_url and image_alt back to NULL."""
    op.execute("UPDATE products SET image_url = NULL, image_alt = NULL")
