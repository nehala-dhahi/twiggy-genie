# Twiggy Genie 🍽️

### Your AI-Powered Food Ordering Assistant

Twiggy Genie is an intelligent food-ordering assistant designed to simplify food discovery and ordering through a conversational interface. Users can explore restaurants, discover dishes, manage dietary preferences, add items to their cart, preview orders, place orders, and track order status.

## 🚀 Live Demo

- **Frontend:** https://twiggy-genie-frontend-9cfq.onrender.com
- **Backend API:** https://twiggy-genie-0het.onrender.com
- **API Documentation:** https://twiggy-genie-0het.onrender.com/docs

## ✨ Key Features

- **Restaurant Discovery:** Explore restaurants by city and cuisine.
- **Dish Search:** Find dishes using name, dietary type, and price filters.
- **Dietary Preferences:** Support for vegetarian, non-vegetarian, Jain, and eggetarian preferences.
- **Allergen Awareness:** Filter food according to declared allergens.
- **Cart Management:** Add dishes and manage quantities.
- **Order Preview:** Review cart items and totals before placing an order.
- **Budget Guardrails:** Require confirmation for orders exceeding ₹2,000.
- **Order Management:** Place and track orders.
- **Order Simulation:** Simulate order status progression.
- **Authentication:** Token-based user sessions and isolated carts.
- **Conversational Interface:** Interact with the assistant using natural-language commands.

## 🛠️ Tech Stack

| Component      | Technology            |
| -------------- | --------------------- |
| Backend        | Python, FastAPI       |
| Frontend       | HTML, CSS, JavaScript |
| API            | REST                  |
| Authentication | Bearer Token          |
| Data           | JSON                  |
| Testing        | Python, HTTPX         |
| AI Tooling     | MCP                   |

## 🏗️ Project Structure

```text
twiggy-genie/
├── app/
│   ├── main.py
│   ├── auth.py
│   ├── cart.py
│   ├── orders.py
│   ├── tracking.py
│   └── mcp_server.py
├── data/
│   ├── restaurants.json
│   └── dishes.json
├── frontend/
│   ├── index.html
│   ├── style.css
│   └── script.js
├── tests/
│   ├── evaluate.py
│   └── evaluation_report.json
└── requirements.txt
```

## ⚙️ Run Locally

### 1. Clone the repository

```bash
git clone https://github.com/nehala-dhahi/twiggy-genie.git
cd twiggy-genie
```

### 2. Create a virtual environment

```bash
python -m venv venv
```

Activate it:

**Windows Git Bash:**

```bash
source venv/Scripts/activate
```

### 3. Install dependencies

```bash
pip install -r requirements.txt
```

### 4. Start the backend

```bash
uvicorn app.main:app --reload
```

Backend: `http://127.0.0.1:8000`

API documentation: `http://127.0.0.1:8000/docs`

### 5. Open the frontend

Open `frontend/index.html` in your browser. For local testing, configure the frontend API URL to `http://127.0.0.1:8000`.

## 🧪 Evaluation

Run the evaluation script while the backend is running:

```bash
python tests/evaluate.py
```

The current local evaluation report records:

- Tests: 25
- Passed: 25
- Failed: 0
- Success rate: 100%

These results reflect the local API evaluation, not a complete end-to-end browser or production evaluation.

## 🔮 Future Improvements

- More robust natural-language understanding.
- Expanded restaurant and menu coverage.
- Improved conversational order assistance.
- Persistent user profiles and order history.
- More comprehensive automated end-to-end testing.

## 👩‍💻 Author

**Nehala Dhahi S.**

GitHub: https://github.com/nehala-dhahi

---

_Twiggy Genie — Making food ordering simpler through conversation._
