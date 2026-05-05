from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from app.database import engine
from app import models
from app.routes import auth, documents

models.Base.metadata.create_all(bind=engine)

app = FastAPI(title="Custody Management API")

# CORS
origins = [
    "http://localhost",
    "http://localhost:5500",  # Common VS Code Live Server port
    "null",  # For file:// protocol
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Mount static files for frontend
# Frontend files are in ../frontend
app.mount("/static", StaticFiles(directory="../frontend"), name="static")

# Include routers
app.include_router(auth.router, prefix="/auth", tags=["auth"])
app.include_router(documents.router, prefix="/documents", tags=["documents"])


@app.get("/")
def read_root():
    return {"message": "Custody Management API is running"}
