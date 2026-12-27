
from fastapi import APIRouter, Header, HTTPException
from pydantic import BaseModel, Field

from app.auth import users

router = APIRouter()

# Separate cart for every user
carts = {}


class CartItem(BaseModel):
    dish_id: str
    quantity: int = Field(default=1, ge=1)


@router.post("/cart/add")
def add_to_cart(
    item: CartItem,
    authorization: str = Header(None)
):
    # 1. Check authentication
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token required")

    token = authorization.replace("Bearer ", "", 1)

    if token not in users:
        raise HTTPException(status_code=401, detail="Invalid token")

    profile = users[token]

    # 2. Find dish in dataset
    # Import inside function to avoid circular imports
    from app.main import dishes

    dish = next(
        (d for d in dishes if d.get("id") == item.dish_id),
        None
    )

    if not dish:
        raise HTTPException(status_code=404, detail="Dish not found")

    # 3. Check diet restrictions
    diet = profile.get("diet", "").lower()
    veg_type = str(dish.get("veg_type", "")).lower()
    jain_friendly = dish.get("jain_friendly", False)

    if diet == "veg" and veg_type != "veg":
        raise HTTPException(
            status_code=400,
            detail="This dish is not vegetarian"
        )

    if diet == "jain" and (
        veg_type != "veg" or jain_friendly is not True
    ):
        raise HTTPException(
            status_code=400,
            detail="This dish is not Jain-friendly"
        )

    if diet == "eggetarian" and veg_type not in ("veg", "egg", "eggetarian"):
        raise HTTPException(
            status_code=400,
            detail="This dish is not allowed for an eggetarian user"
        )

    # 4. Check allergens
    user_allergens = {
        str(a).strip().lower()
        for a in profile.get("allergens", [])
    }

    dish_allergens = {
        str(a).strip().lower()
        for a in dish.get("allergens", [])
    }

    matched_allergens = user_allergens.intersection(dish_allergens)

    if matched_allergens:
        raise HTTPException(
            status_code=400,
            detail={
                "message": "Dish contains an allergen from your profile",
                "matched_allergens": sorted(matched_allergens)
            }
        )

    # 5. Add dish to user's cart
    cart = carts.setdefault(token, [])

    for existing in cart:
        if existing["dish_id"] == item.dish_id:
            existing["quantity"] += item.quantity
            break
    else:
        cart.append({
            "dish_id": item.dish_id,
            "quantity": item.quantity
        })

    return {
        "message": "Item added successfully",
        "cart": cart
    }


@router.get("/cart")
def view_cart(authorization: str = Header(None)):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token required")

    token = authorization.replace("Bearer ", "", 1)

    if token not in users:
        raise HTTPException(status_code=401, detail="Invalid token")

    return {"cart": carts.get(token, [])}
