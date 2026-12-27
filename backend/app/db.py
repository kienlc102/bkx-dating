import os

from sqlalchemy import URL, create_engine
from sqlalchemy.orm import DeclarativeBase


class Base(DeclarativeBase):
    pass


engine = create_engine(
    URL.create(
        "postgresql+psycopg",
        username=os.getenv("POSTGRES_USER", "bkx"),
        password=os.getenv("POSTGRES_PASSWORD", "bkx_local_dev"),
        host=os.getenv("POSTGRES_HOST", "localhost"),
        database=os.getenv("POSTGRES_DB", "bkx"),
    ),
    pool_pre_ping=True,
    connect_args={"connect_timeout": 3},
)
