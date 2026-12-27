
import secrets

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

router = APIRouter()

# Store users and their tokens
users = {}


class UserProfile(BaseModel):
    diet: str
    allergens: list[str] = Field(default_factory=list)
    city: str
    budget: float = Field(default=500, gt=0)


@router.post("/api/eval/token")
def create_token(profile: UserProfile):

    allowed_diets = ["veg", "jain", "eggetarian", "nonveg"]

    diet = profile.diet.strip().lower()

    if diet not in allowed_diets:
        raise HTTPException(
            status_code=400,
            detail="Invalid diet preference"
        )

    if not profile.city.strip():
        raise HTTPException(
            status_code=400,
            detail="City cannot be empty"
        )

    token = secrets.token_urlsafe(32)

    users[token] = {
        "diet": diet,
        "allergens": [
            allergen.strip().lower()
            for allergen in profile.allergens
        ],
        "city": profile.city.strip(),
        "budget": profile.budget
    }

    return {"token": token}
