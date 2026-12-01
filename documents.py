import os
import hmac
import logging
import shutil
import uuid
from fastapi import APIRouter, UploadFile, File, HTTPException, Header
from pathlib import Path
from services.document_processor import DocumentProcessor
from services.vector_store import get_vector_store

logger = logging.getLogger(__name__)
router = APIRouter()

UPLOAD_DIR = Path("data/uploads")
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
ALLOWED_EXTENSIONS = {".pdf", ".docx", ".txt", ".pptx"}
ADMIN_TOKEN = os.getenv("ADMIN_TOKEN")


def verify_admin(authorization: str = None):
    # Fail closed: never fall back to a known/default credential.
    if not ADMIN_TOKEN:
        raise HTTPException(status_code=503, detail="Admin access is not configured")
    expected = f"Bearer {ADMIN_TOKEN}"
    supplied = authorization or ""
    if not hmac.compare_digest(supplied.encode("utf-8"), expected.encode("utf-8")):
        raise HTTPException(status_code=401, detail="Unauthorized — invalid or missing admin token")


@router.get("/verify_admin")
async def verify_admin_token(authorization: str = Header(None)):
    verify_admin(authorization)
    return {"ok": True}


@router.post("/upload_document")
async def upload_document(
    file: UploadFile = File(...),
    authorization: str = Header(None)
):
    verify_admin(authorization)

    original_name = Path(file.filename or "").name
    ext = Path(original_name).suffix.lower()
    if not original_name or ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported file type '{ext}'. Allowed: PDF, DOCX, TXT, PPTX"
        )

    # Store under a generated name to prevent path traversal and filename collisions.
    stored_path = UPLOAD_DIR / f"{uuid.uuid4().hex}{ext}"
    try:
        with stored_path.open("wb") as destination:
            shutil.copyfileobj(file.file, destination)

        processor = DocumentProcessor()
        text = processor.extract_text(str(stored_path))
        if not text.strip():
            raise HTTPException(status_code=400, detail="Could not extract text from file")

        chunks = processor.chunk_text(text)
        if not chunks:
            raise HTTPException(status_code=400, detail="No usable text chunks were created")

        vector_store = get_vector_store()
        doc_id = vector_store.add_document(
            file_name=original_name,
            doc_title=Path(original_name).stem.replace("_", " ").replace("-", " "),
            chunks=chunks,
            file_type=ext.lstrip(".")
        )
        return {
            "success": True,
            "document_id": doc_id,
            "file_name": original_name,
            "chunks_created": len(chunks),
            "message": f"Successfully indexed {len(chunks)} chunks from {original_name}"
        }
    except HTTPException:
        raise
    except Exception:
        logger.exception("Document upload/processing failed")
        raise HTTPException(status_code=500, detail="Document processing failed")
    finally:
        await file.close()
        # The vector store contains extracted chunks; the temporary uploaded copy is not needed.
        stored_path.unlink(missing_ok=True)


@router.get("/documents")
async def get_documents():
    vector_store = get_vector_store()
    documents = vector_store.get_all_documents()
    return {"documents": documents, "total": len(documents)}


@router.delete("/documents/{doc_id}")
async def delete_document(doc_id: str, authorization: str = Header(None)):
    verify_admin(authorization)
    vector_store = get_vector_store()
    success = vector_store.delete_document(doc_id)
    if not success:
        raise HTTPException(status_code=404, detail="Document not found")
    return {"success": True, "message": f"Document {doc_id} deleted"}


@router.post("/reindex_documents")
async def reindex_documents(authorization: str = Header(None)):
    verify_admin(authorization)
    vector_store = get_vector_store()
    vector_store.reindex()
    return {"success": True, "message": "Reindex complete"}
