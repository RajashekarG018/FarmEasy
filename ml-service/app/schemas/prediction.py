from pydantic import BaseModel, Field
from typing import Literal, Optional


class CandidatePrediction(BaseModel):
    """One of the model's leading candidate classes (descending by score)."""
    disease: str = Field(..., description="Raw model class name")
    disease_slug: str = Field(..., description="Normalized disease identifier")
    score: float = Field(..., ge=0.0, le=1.0, description="Raw (uncalibrated) softmax score")


class PredictionResponse(BaseModel):
    crop: str = Field(..., description="The identified crop, e.g., 'tomato'")
    disease: str = Field(..., description="Top predicted disease or 'healthy'")
    disease_slug: Optional[str] = Field(
        None, description="Normalized disease identifier for knowledge base and symptom lookup"
    )
    confidence: float = Field(
        ..., description="Top-candidate raw softmax score (NOT a calibrated probability)",
        ge=0.0, le=1.0,
    )
    confidence_level: Literal["high", "medium", "low"] = Field(
        ..., description="Categorical confidence level (banding of the raw score)"
    )
    advice: Optional[str] = Field(
        None,
        description="Uncertainty guidance (retake a clearer photo / consult an expert)"
    )
    top_candidates: list[CandidatePrediction] = Field(
        default_factory=list,
        description="Up to 3 leading candidate classes, used to select symptom questions",
    )
