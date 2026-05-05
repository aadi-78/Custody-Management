from typing import Optional
import bcrypt
from sqlalchemy.orm import Session
from app import models, schemas


def get_user(db: Session, user_id: int):
    return db.query(models.User).filter(models.User.id == user_id).first()


def get_user_by_username(db: Session, username: str):
    return db.query(models.User).filter(models.User.username == username).first()


def get_user_by_email(db: Session, email: str):
    return db.query(models.User).filter(models.User.email == email).first()


def create_user(db: Session, user: schemas.UserCreate):
    # Hash password using bcrypt
    salt = bcrypt.gensalt()
    hashed_password = bcrypt.hashpw(user.password.encode("utf-8"), salt)

    db_user = models.User(
        username=user.username,
        email=user.email,
        hashed_password=hashed_password.decode("utf-8"),
        role="officer",  # Default role
    )
    db.add(db_user)
    db.commit()
    db.refresh(db_user)
    return db_user


def verify_password(plain_password, hashed_password):
    return bcrypt.checkpw(
        plain_password.encode("utf-8"), hashed_password.encode("utf-8")
    )


# Document CRUD
def get_document(db: Session, document_id: int):
    return db.query(models.Document).filter(models.Document.id == document_id).first()


def get_documents(db: Session, skip: int = 0, limit: int = 100):
    return db.query(models.Document).offset(skip).limit(limit).all()


def create_document(
    db: Session,
    document: schemas.DocumentCreate,
    file_path: str,
    filename: str,
    file_type: str,
    file_size: int,
    user_id: int,
):
    db_document = models.Document(
        **document.dict(),
        file_path=file_path,
        filename=filename,
        file_type=file_type,
        file_size=file_size,
        uploaded_by_id=user_id,
    )
    db.add(db_document)
    db.commit()
    db.refresh(db_document)
    return db_document


def delete_document(db: Session, document_id: int):
    db_document = (
        db.query(models.Document).filter(models.Document.id == document_id).first()
    )
    if db_document:
        db.delete(db_document)
        db.commit()
    return db_document


def update_document_status(
    db: Session, document_id: int, status: str, case_solved_number: Optional[str] = None
):
    db_document = (
        db.query(models.Document).filter(models.Document.id == document_id).first()
    )
    if db_document:
        setattr(db_document, "status", status)
        if case_solved_number:
            setattr(db_document, "case_solved_number", case_solved_number)
        db.commit()
        db.refresh(db_document)
    return db_document
