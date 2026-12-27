
from fastapi import APIRouter, Header, HTTPException

from app.auth import users
from app.orders import orders

router = APIRouter()

statuses = [
    "PLACED",
    "ACCEPTED",
    "PREPARING",
    "OUT_FOR_DELIVERY",
    "DELIVERED"
]


def get_token(authorization):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token required")

    token = authorization.replace("Bearer ", "", 1)

    if token not in users:
        raise HTTPException(status_code=401, detail="Invalid token")

    return token


@router.get("/orders/{order_id}/track")
def track_order(
    order_id: str,
    authorization: str = Header(None)
):
    token = get_token(authorization)

    user_orders = orders.get(token, [])

    for order in user_orders:
        if order["order_id"] == order_id:
            return {
                "order_id": order_id,
                "status": order["status"]
            }

    raise HTTPException(status_code=404, detail="Order not found")


@router.post("/orders/{order_id}/simulate")
def simulate_order(
    order_id: str,
    authorization: str = Header(None)
):
    token = get_token(authorization)

    user_orders = orders.get(token, [])

    for order in user_orders:
        if order["order_id"] == order_id:
            current = statuses.index(order["status"])

            if current < len(statuses) - 1:
                order["status"] = statuses[current + 1]

            return {
                "order_id": order_id,
                "status": order["status"]
            }

    raise HTTPException(status_code=404, detail="Order not found")

@router.post("/orders/{order_id}/cancel")
def cancel_order(
    order_id: str,
    authorization: str = Header(None)
):
    token = get_token(authorization)

    user_orders = orders.get(token, [])

    for order in user_orders:
        if order["order_id"] == order_id:

            if order["status"] != "PLACED":
                raise HTTPException(
                    status_code=400,
                    detail="Order cannot be cancelled now"
                )

            order["status"] = "CANCELLED"

            return {
                "message": "Order cancelled successfully",
                "order_id": order_id,
                "status": "CANCELLED"
            }

    raise HTTPException(status_code=404, detail="Order not found")