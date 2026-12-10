from sqlalchemy import func, literal, select


def test_sqlite_lower_folds_accented_letters_as_postgres_does(engine):
    """S2: SQLite's own lower() only folds A to Z."""
    with engine.connect() as conn:
        assert conn.execute(select(func.lower(literal("ZÉPHYR Éclair")))).scalar() == (
            "zéphyr éclair"
        )
        assert conn.execute(select(func.lower(literal(None)))).scalar() is None


def test_sqlite_foreign_keys_are_on(engine):
    with engine.connect() as conn:
        assert conn.exec_driver_sql("PRAGMA foreign_keys").scalar() == 1
