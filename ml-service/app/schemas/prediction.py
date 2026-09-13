from pydantic import BaseModel, Field
from typing import Literal, Optional

class PredictionResponse(BaseModel):
    crop: str = Field(..., description="The identified crop, e.g., 'tomato', 'paddy'")
    disease: str = Field(..., description="The predicted disease or 'healthy'/'normal'")
    confidence: float = Field(..., description="The confidence score of the prediction (0.0 to 1.0)", ge=0.0, le=1.0)
    confidence_level: Literal["high", "medium", "low"] = Field(..., description="Categorical confidence level")
    advice: Optional[str] = Field(
        None,
        description="Guidance message for low-confidence predictions, suggesting a retake or expert consultation"
    )
