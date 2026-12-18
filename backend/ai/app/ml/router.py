"""Endpoint model klasifikasi. Internal: dipanggil Express (badge Produk) dan tool agent."""

from fastapi import APIRouter, Depends

from ..security import require_internal_token
from .model import classify, load_artifact
from .schemas import ClassifyRequest, ClassifyResponse

router = APIRouter(prefix="/ml", tags=["ml"], dependencies=[Depends(require_internal_token)])


@router.post("/classify", response_model=ClassifyResponse)
def classify_products(body: ClassifyRequest) -> ClassifyResponse:
    version, results = classify(body.products)
    return ClassifyResponse(model_version=version, results=results)


@router.get("/model")
def model_info() -> dict[str, str]:
    art = load_artifact()
    return {
        "version": art["version"],
        "trained_at": art["trained_at"],
        "sklearn_version": art["sklearn_version"],
    }
