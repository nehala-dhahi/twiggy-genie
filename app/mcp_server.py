
import httpx
from mcp.server.fastmcp import FastMCP

mcp = FastMCP(
    "Twiggy Genie",
    json_response=True
)

API_URL = "http://127.0.0.1:8000"


# --------------------------------
# HELPER FUNCTION
# --------------------------------

def api_request(method, path, token=None, data=None):
    """Send requests to Twiggy Commerce API."""

    headers = {}

    if token:
        headers["Authorization"] = f"Bearer {token}"

    try:
        response = httpx.request(
            method=method,
            url=f"{API_URL}{path}",
            headers=headers,
            json=data,
            timeout=15
        )

        response.raise_for_status()

        return response.json() if response.content else {
            "message": "Success"
        }

    except httpx.HTTPStatusError as error:
        return {
            "error": error.response.text,
            "status_code": error.response.status_code
        }

    except httpx.RequestError as error:
        return {
            "error": f"API connection failed: {str(error)}"
        }


# --------------------------------
# DISH HELPERS
# --------------------------------

def get_dishes():
    result = api_request("GET", "/dishes")

    if isinstance(result, dict):
        return result.get("dishes", [])

    return result if isinstance(result, list) else []


def find_dish(dish_id):
    for dish in get_dishes():
        if dish.get("id") == dish_id:
            return dish

    return None


# --------------------------------
# TOOL 1: SEARCH RESTAURANTS
# --------------------------------

@mcp.tool()
def search_restaurants(city: str, cuisine: str = ""):
    """Search restaurants by city and optional cuisine."""

    result = api_request("GET", "/restaurants")

    if isinstance(result, dict):
        result = result.get("restaurants", [])

    if not isinstance(result, list):
        return result

    matches = []

    for restaurant in result:
        if restaurant.get("city", "").strip().lower() != city.strip().lower():
            continue

        if cuisine and cuisine.strip().lower() not in restaurant.get(
            "cuisine", ""
        ).lower():
            continue

        matches.append(restaurant)

    return {
        "count": len(matches),
        "restaurants": matches
    }


# --------------------------------
# TOOL 2: GET MENU
# --------------------------------

@mcp.tool()
def get_menu(restaurant_id: str):
    """Get menu of a restaurant."""

    return api_request(
        "GET",
        f"/restaurants/{restaurant_id}/menu"
    )


# --------------------------------
# TOOL 3: GET DISH
# --------------------------------

@mcp.tool()
def get_dish(dish_id: str):
    """Get details of a dish."""

    dish = find_dish(dish_id)

    if not dish:
        return {"error": "Dish not found"}

    return dish


# --------------------------------
# TOOL 4: ADD TO CART
# --------------------------------

@mcp.tool()
def add_to_cart(token: str, dish_id: str, quantity: int = 1):
    """Add a dish to authenticated user's cart."""

    if quantity < 1:
        return {"error": "Quantity must be at least 1"}

    dish = find_dish(dish_id)

    if not dish:
        return {"error": "Dish not found"}

    return api_request(
        "POST",
        "/cart/add",
        token,
        {
            "dish_id": dish_id,
            "quantity": quantity
        }
    )


# --------------------------------
# TOOL 5: VIEW CART
# --------------------------------

@mcp.tool()
def view_cart(token: str):
    """View authenticated user's cart."""

    return api_request(
        "GET",
        "/cart",
        token
    )


# --------------------------------
# TOOL 6: PREVIEW ORDER
# --------------------------------

@mcp.tool()
def preview_order(token: str, confirm_over_budget: bool = False):
    """Preview cart and handle orders above ₹2000."""

    return api_request(
        "POST",
        "/orders/preview",
        token,
        {
            "confirm_over_budget": confirm_over_budget
        }
    )


# --------------------------------
# TOOL 7: PLACE ORDER
# --------------------------------

@mcp.tool()
def place_order(token: str, confirmation_id: str):
    """Place order using valid confirmation ID."""

    return api_request(
        "POST",
        "/orders/place",
        token,
        {
            "confirmation_id": confirmation_id
        }
    )


# --------------------------------
# TOOL 8: TRACK ORDER
# --------------------------------

@mcp.tool()
def track_order(token: str, order_id: str):
    """Track an order."""

    return api_request(
        "GET",
        f"/orders/{order_id}/track",
        token
    )


# --------------------------------
# TOOL 9: CANCEL ORDER
# --------------------------------

@mcp.tool()
def cancel_order(token: str, order_id: str):
    """Cancel an order that is still PLACED."""

    return api_request(
        "POST",
        f"/orders/{order_id}/cancel",
        token
    )


# --------------------------------
# START MCP SERVER
# --------------------------------

if __name__ == "__main__":
    mcp.settings.port = 8001
    mcp.run(transport="streamable-http")
