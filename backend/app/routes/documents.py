import os
import shutil
from typing import Optional
from fastapi import APIRouter, Depends, UploadFile, File, Form, HTTPException, status
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session
from app import crud, models, schemas
from app.database import get_db
from app.routes.auth import get_current_user
from app.config import settings

router = APIRouter()

UPLOAD_DIR = "uploads"
if not os.path.exists(UPLOAD_DIR):
    os.makedirs(UPLOAD_DIR)


@router.post("/upload", response_model=schemas.DocumentResponse)
async def upload_document(
    title: str = Form(...),
    case_number: str = Form(None),
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    if not file.filename:
        raise HTTPException(status_code=400, detail="Filename is missing")

    file_location = os.path.join(UPLOAD_DIR, file.filename)

    # Simple collision avoidance
    counter = 1
    original_filename = file.filename
    name, ext = os.path.splitext(original_filename)
    while os.path.exists(file_location):
        file_location = os.path.join(UPLOAD_DIR, f"{name}_{counter}{ext}")
        counter += 1

    with open(file_location, "wb+") as file_object:
        shutil.copyfileobj(file.file, file_object)

    document_create = schemas.DocumentCreate(title=title, case_number=case_number)
    file_type = file.content_type if file.content_type else "application/octet-stream"

    db_document = crud.create_document(
        db=db,
        document=document_create,
        file_path=file_location,
        filename=os.path.basename(file_location),
        file_type=file_type,
        file_size=os.path.getsize(file_location),
        user_id=current_user.id,  # type: ignore
    )
    return db_document


@router.get("/", response_model=list[schemas.DocumentResponse])
async def read_documents(
    skip: int = 0, limit: int = 100, db: Session = Depends(get_db)
):
    documents = crud.get_documents(db, skip=skip, limit=limit)
    return documents


@router.get("/{document_id}", response_model=schemas.DocumentResponse)
async def read_document(document_id: int, db: Session = Depends(get_db)):
    db_document = crud.get_document(db, document_id=document_id)
    if db_document is None:
        raise HTTPException(status_code=404, detail="Document not found")
    return db_document


@router.get("/{document_id}/file")
async def download_document(document_id: int, db: Session = Depends(get_db)):
    db_document = crud.get_document(db, document_id=document_id)
    if db_document is None:
        raise HTTPException(status_code=404, detail="Document not found")

    if not os.path.exists(str(db_document.file_path)):  # type: ignore
        raise HTTPException(status_code=404, detail="File not found on server")

    return FileResponse(
        path=str(db_document.file_path), filename=str(db_document.filename)
    )  # type: ignore


@router.patch("/{document_id}/status", response_model=schemas.DocumentResponse)
async def update_document_status(
    document_id: int,
    status: str,
    case_solved_number: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    db_document = crud.get_document(db, document_id=document_id)
    if db_document is None:
        raise HTTPException(status_code=404, detail="Document not found")

    # Only admin or uploader can update
    if current_user.role != "admin" and db_document.uploaded_by_id != current_user.id:  # type: ignore
        raise HTTPException(
            status_code=403, detail="Not authorized to update this document"
        )

    updated_doc = crud.update_document_status(
        db, document_id, status, case_solved_number
    )
    return updated_doc


@router.delete("/{document_id}", response_model=schemas.DocumentResponse)
async def delete_document(
    document_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    db_document = crud.get_document(db, document_id=document_id)
    if db_document is None:
        raise HTTPException(status_code=404, detail="Document not found")

    # Only admin or uploader can delete
    if current_user.role != "admin" and db_document.uploaded_by_id != current_user.id:  # type: ignore
        raise HTTPException(
            status_code=403, detail="Not authorized to delete this document"
        )

    # Delete physical file
    if os.path.exists(str(db_document.file_path)):
        os.remove(str(db_document.file_path))

    # Delete DB record
    deleted_doc = crud.delete_document(db, document_id=document_id)
    return deleted_doc
