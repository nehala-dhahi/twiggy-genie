from app.tracking import router as tracking_router
from app.orders import router as orders_router
from app.cart import router as cart_router
from app.auth import router as auth_router

import json
from pathlib import Path

from fastapi import FastAPI, HTTPException

app = FastAPI(title="Twiggy Genie API")
from fastapi.middleware.cors import CORSMiddleware

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.include_router(auth_router)
app.include_router(cart_router)
app.include_router(orders_router)
app.include_router(tracking_router)


# Locate the dataset folder
BASE_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = BASE_DIR / "data"

# Load restaurant data
with open(DATA_DIR / "restaurants.json", "r", encoding="utf-8") as file:
    restaurants = json.load(file)

# Load dish data
with open(DATA_DIR / "dishes.json", "r", encoding="utf-8") as file:
    dishes = json.load(file)


@app.get("/")
def home():
    return {
        "message": "Welcome to Twiggy Genie!",
        "status": "Running"
    }


@app.get("/restaurants")
def get_restaurants(city: str = None, cuisine: str = None):
    results = restaurants

    if city:
        results = [
            r for r in results
            if r["city"].lower() == city.lower()
        ]

    if cuisine:
        results = [
            r for r in results
            if r["cuisine"].lower() == cuisine.lower()
        ]

    return {
        "count": len(results),
        "restaurants": results
    }


@app.get("/restaurants/{restaurant_id}")
def get_restaurant(restaurant_id: str):
    for restaurant in restaurants:
        if restaurant["id"] == restaurant_id:
            return restaurant

    raise HTTPException(
        status_code=404,
        detail="Restaurant not found"
    )


@app.get("/restaurants/{restaurant_id}/menu")
def get_menu(restaurant_id: str):
    restaurant = next(
        (r for r in restaurants if r["id"] == restaurant_id),
        None
    )

    if restaurant is None:
        raise HTTPException(404, "Restaurant not found")

    menu = [
        dish for dish in dishes
        if dish["restaurant_id"] == restaurant_id
    ]

    return {
        "restaurant": restaurant["name"],
        "count": len(menu),
        "menu": menu
    }


@app.get("/dishes")
def get_dishes(
    name: str = None,
    veg_type: str = None,
    max_price: float = None
):
    results = dishes

    if name:
        results = [
            d for d in results
            if name.lower() in d["name"].lower()
        ]

    if veg_type:
        results = [
            d for d in results
            if d["veg_type"].lower() == veg_type.lower()
        ]

    if max_price is not None:
        results = [
            d for d in results
            if d["price"] <= max_price
        ]

    return {
        "count": len(results),
        "dishes": results
    }
