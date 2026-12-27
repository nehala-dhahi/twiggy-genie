# Twiggy Genie — System Architecture

## 1. Overview

Twiggy Genie is a conversational food-ordering application built with a JavaScript frontend and a Python FastAPI backend.

The system allows users to discover restaurants, search dishes, manage dietary preferences, add food to a cart, preview orders, place orders and track order status.

## 2. Technology Stack

| Layer             | Technology                                       |
| ----------------- | ------------------------------------------------ |
| Frontend          | HTML, CSS, JavaScript                            |
| Backend           | Python, FastAPI                                  |
| API Communication | REST APIs, JSON                                  |
| Authentication    | Bearer Token                                     |
| Data Storage      | JSON datasets and application-level session data |
| MCP Integration   | Model Context Protocol                           |
| Deployment        | Render                                           |
| Testing           | Python, HTTPX                                    |

## 3. High-Level Architecture

```mermaid
flowchart TD
    U[User]
    F[Frontend - HTML, CSS, JavaScript]
    A[FastAPI Backend]
    AUTH[Authentication Module]
    REST[Restaurant and Dish APIs]
    CART[Cart Module]
    ORD[Order Module]
    TRACK[Order Tracking Module]
    DATA[JSON Datasets]
    MCP[MCP Server]

    U --> F
    F -->|HTTP Requests / JSON| A
    A --> AUTH
    A --> REST
    A --> CART
    A --> ORD
    A --> TRACK
    REST --> DATA
    CART --> DATA
    ORD --> DATA
    MCP --> A
```

## 4. Frontend Architecture

The frontend provides the user-facing conversational interface.

Main responsibilities:

- Accept user commands and display responses.
- Display restaurant and dish information.
- Collect dietary preferences and allergen restrictions.
- Send API requests to the backend.
- Manage the conversational interface and cart interactions.
- Display order previews and tracking information.

Main files:

- `frontend/index.html` — Application structure.
- `frontend/style.css` — User interface styling.
- `frontend/script.js` — Frontend interaction and API communication.

## 5. Backend Architecture

The backend is developed using FastAPI and separates application responsibilities into modules.

### 5.1 Main Application — `app/main.py`

- Initializes the FastAPI application.
- Configures CORS.
- Loads restaurant and dish datasets.
- Registers application routers.
- Provides restaurant and dish discovery endpoints.

### 5.2 Authentication — `app/auth.py`

- Creates user sessions.
- Issues authentication tokens.
- Stores session preferences.
- Supports dietary preferences and allergen information.

### 5.3 Cart Management — `app/cart.py`

- Adds dishes to the cart.
- Validates dish IDs and quantities.
- Checks dietary restrictions.
- Checks allergen restrictions.
- Keeps user carts isolated by authentication token.

### 5.4 Order Management — `app/orders.py`

- Generates order previews.
- Calculates item subtotals and order totals.
- Requires additional confirmation for orders exceeding ₹2,000.
- Validates order confirmation before placement.
- Creates orders and clears the cart after successful placement.

### 5.5 Order Tracking — `app/tracking.py`

- Retrieves order status.
- Simulates order progression.
- Supports cancellation of eligible orders.

## 6. Data Flow

### Restaurant and Dish Discovery

1. User requests restaurants or dishes.
2. Frontend sends an HTTP request.
3. FastAPI processes the request.
4. Restaurant or dish data is retrieved from JSON datasets.
5. Results are returned to the frontend.

### Authentication

1. User submits their preferences.
2. Frontend requests an evaluation token.
3. Backend validates the supplied preferences.
4. Backend creates a session and returns a token.
5. Frontend uses the token for authenticated operations.

### Cart and Ordering

1. User selects a dish.
2. Frontend sends the dish ID and quantity.
3. Backend validates the request and updates the cart.
4. User requests an order preview.
5. Backend calculates the order total.
6. Additional confirmation is required when the total exceeds ₹2,000.
7. User confirms the preview.
8. Backend places the order and returns an order ID.

### Order Tracking

1. User provides an order ID.
2. Frontend requests the current status.
3. Backend returns the order status.
4. The simulation endpoint can advance the order through its status stages.

## 7. API Design

| Endpoint                 | Method | Purpose                         |
| ------------------------ | ------ | ------------------------------- |
| `/`                      | GET    | API health and welcome response |
| `/restaurants`           | GET    | Discover restaurants            |
| `/restaurants/{id}`      | GET    | Get restaurant details          |
| `/restaurants/{id}/menu` | GET    | Retrieve restaurant menu        |
| `/dishes`                | GET    | Search and filter dishes        |
| `/api/eval/token`        | POST   | Create an authenticated session |
| `/cart/add`              | POST   | Add a dish to cart              |
| `/cart`                  | GET    | Retrieve cart                   |
| `/orders/preview`        | POST   | Preview an order                |
| `/orders/place`          | POST   | Place an order                  |
| `/orders/{id}/track`     | GET    | Track order status              |
| `/orders/{id}/simulate`  | POST   | Simulate order progression      |
| `/orders/{id}/cancel`    | POST   | Cancel an eligible order        |

Authenticated endpoints use Bearer token authentication.

## 8. MCP Integration

The project includes an MCP server component in `app/mcp_server.py`.

Model Context Protocol provides a standardized way for AI applications to interact with tools and services.

The MCP component is intended to expose application capabilities through structured tools, enabling compatible AI clients to interact with Twiggy Genie.

The exact available tools and authentication flow should be verified against the current MCP server implementation.

## 9. Guardrails and Validation

Twiggy Genie incorporates application-level validation to support safer ordering.

- Dietary preference validation.
- Allergen restriction checks.
- Dish ID validation.
- Quantity validation.
- Authentication checks.
- User-specific cart isolation.
- Order preview and confirmation.
- Additional confirmation for orders exceeding ₹2,000.
- Order cancellation restrictions.

## 10. Deployment Architecture

The application is deployed using Render.

| Component         | Deployment                |
| ----------------- | ------------------------- |
| Frontend          | Render Static Site        |
| Backend           | Render Python Web Service |
| API Documentation | FastAPI Swagger UI        |

Live application:

https://twiggy-genie-frontend-9cfq.onrender.com

Backend API:

https://twiggy-genie-0het.onrender.com

API documentation:

https://twiggy-genie-0het.onrender.com/docs

## 11. Testing and Evaluation

The project includes an evaluation script at `tests/evaluate.py`.

The current recorded local API evaluation results are:

- Total tests: 25
- Passed: 25
- Failed: 0
- Success rate: 100%

These results represent the local API evaluation and do not imply that every frontend, MCP or production workflow has been tested.

## 12. Future Enhancements

- More advanced natural-language understanding.
- Persistent user accounts and order history.
- Expanded restaurant and menu datasets.
- More comprehensive MCP integration testing.
- Automated browser-based end-to-end testing.
- Improved production monitoring and error handling.

---

**Twiggy Genie — Making food ordering simpler through conversation.**
