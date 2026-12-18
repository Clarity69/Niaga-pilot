"""Skema input/output model klasifikasi (dipakai endpoint /ml dan tool agent)."""

from typing import Literal

from pydantic import BaseModel, Field

Label = Literal["laris", "stabil", "lambat", "berisiko_habis"]


class ProductSeries(BaseModel):
    """Data mentah satu produk, dari fungsi SQL `product_sales_series` (lewat Express)."""

    product_id: str
    name: str | None = None
    daily_units: list[int] = Field(min_length=14, max_length=90, description="Unit terjual per hari, lama → baru")
    stock: int = Field(ge=0)
    min_stock: int = Field(ge=0)
    price: float = Field(ge=0)
    cost: float = Field(ge=0)
    days_since_last_sale: int | None = Field(default=None, ge=0, description="null = belum pernah terjual")


class ClassifyRequest(BaseModel):
    # Kirim seluruh katalog aktif: fitur popularitas dihitung relatif terhadap katalog.
    products: list[ProductSeries] = Field(min_length=1, max_length=1000)


class Classification(BaseModel):
    product_id: str
    label: Label
    confidence: float
    probabilities: dict[str, float]
    reason: str
    features: dict[str, float]


class ClassifyResponse(BaseModel):
    model_version: str
    results: list[Classification]
