from pydantic import BaseModel, EmailStr
from datetime import datetime
from typing import Optional


# User Schemas
class UserBase(BaseModel):
    username: str
    email: EmailStr


class UserCreate(UserBase):
    password: str


class UserResponse(UserBase):
    id: int
    role: str
    created_at: datetime

    class Config:
        from_attributes = True


# Auth Schemas
class Token(BaseModel):
    access_token: str
    token_type: str


class TokenData(BaseModel):
    username: Optional[str] = None


# Document Schemas
class DocumentBase(BaseModel):
    title: str
    case_number: Optional[str] = None


class DocumentCreate(DocumentBase):
    pass


class DocumentResponse(DocumentBase):
    id: int
    filename: str
    file_type: str
    file_size: int
    status: str
    uploaded_by_id: int
    uploaded_at: datetime
    case_solved_number: Optional[str] = None
    # Note: file_path is not exposed to frontend for security, frontend gets /documents/{id}/file

    class Config:
        from_attributes = True
