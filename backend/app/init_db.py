"""Standalone database initializer and seeder for Fridge to Feast."""
from app.database import Base, SessionLocal, engine
from app.seed_data import seed_database


def main() -> None:
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        inserted = seed_database(db)
        print(f"Database ready. Inserted {inserted} new recipes.")
    finally:
        db.close()


if __name__ == "__main__":
    main()
