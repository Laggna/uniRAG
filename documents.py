import os
import hmac
import logging
import shutil
from fastapi import APIRouter, UploadFile, File, HTTPException, Header
from pathlib import Path
from services.document_processor import DocumentProcessor
from services.vector_store import get_vector_store

logger = logging.getLogger(__name__)
router = APIRouter()

UPLOAD_DIR = Path("data/uploads")
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
ALLOWED_EXTENSIONS = {'.pdf', '.docx', '.txt', '.pptx'}
ADMIN_TOKEN = os.getenv("ADMIN_TOKEN", "ssu-admin-secret")

def verify_admin(authorization: str = None):
    expected = f"Bearer {ADMIN_TOKEN}"
    if not authorization or not hmac.compare_digest(authorization.encode(), expected.encode()):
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

    ext = Path(file.filename).suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(status_code=400, detail=f"Unsupported file type '{ext}'. Allowed: PDF, DOCX, TXT, PPTX")

    file_path = UPLOAD_DIR / file.filename
    with open(file_path, "wb") as f:
        shutil.copyfileobj(file.file, f)

    try:
        processor = DocumentProcessor()
        text = processor.extract_text(str(file_path))
        if not text.strip():
            raise HTTPException(status_code=400, detail="Could not extract text from file")

        chunks = processor.chunk_text(text)
        vs = get_vector_store()
        doc_id = vs.add_document(
            file_name=file.filename,
            doc_title=Path(file.filename).stem.replace('_', ' ').replace('-', ' '),
            chunks=chunks,
            file_type=ext.lstrip('.')
        )
        return {
            "success": True,
            "document_id": doc_id,
            "file_name": file.filename,
            "chunks_created": len(chunks),
            "message": f"Successfully indexed {len(chunks)} chunks from {file.filename}"
        }
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Upload error: {e}")
        raise HTTPException(status_code=500, detail=f"Processing error: {str(e)}")

@router.get("/documents")
async def get_documents():
    vs = get_vector_store()
    docs = vs.get_all_documents()
    return {"documents": docs, "total": len(docs)}

@router.delete("/documents/{doc_id}")
async def delete_document(doc_id: str, authorization: str = Header(None)):
    verify_admin(authorization)
    vs = get_vector_store()
    success = vs.delete_document(doc_id)
    if not success:
        raise HTTPException(status_code=404, detail="Document not found")
    return {"success": True, "message": f"Document {doc_id} deleted"}

@router.post("/reindex_documents")
async def reindex_documents(authorization: str = Header(None)):
    verify_admin(authorization)
    vs = get_vector_store()
    vs.reindex()
    return {"success": True, "message": "Reindex complete"}
