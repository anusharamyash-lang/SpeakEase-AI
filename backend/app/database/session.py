from sqlalchemy import create_engine, text
from sqlalchemy.orm import sessionmaker

from app.core.config import settings

engine = create_engine(settings.get_database_url(), pool_pre_ping=True, future=True)
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False, expire_on_commit=False)


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def wait_for_database(attempts: int = 20, delay_seconds: float = 1.0) -> None:
    import time

    last_error: Exception | None = None
    for _ in range(attempts):
        try:
            with engine.connect() as connection:
                connection.execute(text("SELECT 1"))
            return
        except Exception as exc:  # noqa: BLE001 - startup should report the last driver error
            last_error = exc
            time.sleep(delay_seconds)
    raise RuntimeError(
        "PostgreSQL is not reachable. Start the database with `docker compose up -d` "
        "and check DATABASE_URL."
    ) from last_error
