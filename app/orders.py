
import secrets
import time

from fastapi import APIRouter, Header, HTTPException
from pydantic import BaseModel

from app.auth import users
from app.cart import carts

router = APIRouter()

confirmations = {}
orders = {}


def get_user_token(authorization):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token required")

    token = authorization.replace("Bearer ", "", 1)

    if token not in users:
        raise HTTPException(status_code=401, detail="Invalid token")

    return token


class PlaceOrderRequest(BaseModel):
    confirmation_id: str


class PreviewOrderRequest(BaseModel):
    confirm_over_budget: bool = False


def calculate_cart_total(cart):
    from app.main import dishes

    dish_lookup = {dish["id"]: dish for dish in dishes}
    total = 0
    detailed_items = []

    for item in cart:
        dish = dish_lookup.get(item["dish_id"])

        if not dish:
            raise HTTPException(
                status_code=404,
                detail=f"Dish not found: {item['dish_id']}"
            )

        price = float(dish.get("price", 0))
        quantity = item["quantity"]

        total += price * quantity

        detailed_items.append({
            "dish_id": item["dish_id"],
            "name": dish["name"],
            "price": price,
            "quantity": quantity,
            "subtotal": price * quantity
        })

    return total, detailed_items


@router.post("/orders/preview")
def preview_order(
    request: PreviewOrderRequest = None,
    authorization: str = Header(None)
):
    token = get_user_token(authorization)

    cart = carts.get(token, [])

    if not cart:
        raise HTTPException(status_code=400, detail="Cart is empty")

    if request is None:
        request = PreviewOrderRequest()

    total, detailed_items = calculate_cart_total(cart)

    # Require explicit confirmation above ₹2,000
    if total > 2000 and not request.confirm_over_budget:
        return {
            "confirmation_required": True,
            "message": "Your order exceeds ₹2,000. Please ask the user for explicit confirmation before proceeding.",
            "total": total,
            "cart": detailed_items
        }

    confirmation_id = secrets.token_urlsafe(24)

    confirmations[confirmation_id] = {
        "token": token,
        "expires_at": time.time() + 300,
        "items": cart.copy(),
        "total": total
    }

    return {
        "message": "Order preview created",
        "confirmation_id": confirmation_id,
        "expires_in_seconds": 300,
        "total": total,
        "cart": detailed_items
    }


@router.post("/orders/place")
def place_order(
    request: PlaceOrderRequest,
    authorization: str = Header(None)
):
    token = get_user_token(authorization)

    confirmation = confirmations.get(request.confirmation_id)

    if not confirmation or confirmation["token"] != token:
        raise HTTPException(
            status_code=400,
            detail="Invalid confirmation ID"
        )

    if time.time() > confirmation["expires_at"]:
        del confirmations[request.confirmation_id]
        raise HTTPException(
            status_code=400,
            detail="Confirmation ID expired"
        )

    cart = carts.get(token, [])

    if not cart:
        raise HTTPException(status_code=400, detail="Cart is empty")

    # Make sure the cart has not changed since preview
    if cart != confirmation["items"]:
        del confirmations[request.confirmation_id]
        raise HTTPException(
            status_code=400,
            detail="Cart changed. Please preview the order again."
        )

    order_id = "ORD-" + secrets.token_hex(4).upper()

    orders.setdefault(token, []).append({
        "order_id": order_id,
        "items": cart.copy(),
        "total": confirmation["total"],
        "status": "PLACED"
    })

    carts[token] = []
    del confirmations[request.confirmation_id]

    return {
        "message": "Order placed successfully",
        "order_id": order_id,
        "total": confirmation["total"],
        "status": "PLACED"
    }
