"""Add verified school accounts, signup challenges, sessions and profiles."""

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import JSONB

revision = "0002"
down_revision = "0001"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("users", sa.Column("school", sa.String(4)))
    op.add_column("users", sa.Column("email_verified_at", sa.DateTime(timezone=True)))
    op.create_table(
        "signup_codes",
        sa.Column("email", sa.String(254), primary_key=True),
        sa.Column("digest", sa.String(64)),
        sa.Column("grant", sa.String(64), unique=True),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("failures", sa.Integer, nullable=False),
    )
    op.create_table(
        "signup_attempts",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("action", sa.String(12), nullable=False),
        sa.Column("email", sa.String(254), nullable=False),
        sa.Column("ip", sa.String(64), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_signup_attempts_email", "signup_attempts", ["action", "email", "created_at"])
    op.create_index("ix_signup_attempts_ip", "signup_attempts", ["action", "ip", "created_at"])
    op.create_index("ix_signup_attempts_created_at", "signup_attempts", ["created_at"])
    op.create_table(
        "login_sessions",
        sa.Column("digest", sa.String(64), primary_key=True),
        sa.Column("user_id", sa.Integer, sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_login_sessions_expires_at", "login_sessions", ["expires_at"])
    op.create_table(
        "profiles",
        sa.Column("user_id", sa.Integer, sa.ForeignKey("users.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("name", sa.String(60), nullable=False),
        sa.Column("birth", sa.Date, nullable=False),
        sa.Column("details", JSONB, nullable=False),
        sa.Column("photo", sa.LargeBinary),
    )


    op.create_table(
        "profile_reactions",
        sa.Column("user_id", sa.Integer, sa.ForeignKey("users.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("target_id", sa.Integer, sa.ForeignKey("users.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("liked", sa.Boolean, nullable=False),
    )


def downgrade():
    op.drop_table("profile_reactions")
    op.drop_table("profiles")
    op.drop_table("login_sessions")
    op.drop_table("signup_attempts")
    op.drop_table("signup_codes")
    op.drop_column("users", "email_verified_at")
    op.drop_column("users", "school")
