
console.log("TWIGGY SCRIPT LOADED");

// -------------------------------
// ELEMENTS AND CONFIGURATION
// -------------------------------

const chatMessages = document.getElementById("chat-messages");
const userInput = document.getElementById("user-input");
const sendButton = document.getElementById("send-button");
const newChatButton = document.getElementById("new-chat");
const suggestions = document.querySelectorAll(".suggestion");

const API_URL = "https://twiggy-genie-0het.onrender.com";

const DEFAULT_BUDGET = 500;

let selectedCity = "Bengaluru";
let selectedRestaurant = null;
let userToken = null;
let allDishes = [];

let pendingConfirmationId = null;
let pendingApprovalRequired = false;

// -------------------------------
// CHAT MESSAGE
// -------------------------------

function addMessage(message, sender) {
    const messageDiv = document.createElement("div");
    messageDiv.className = `message ${sender}`;

    const avatar = document.createElement("div");
    avatar.className = "avatar";
    avatar.textContent = sender === "bot" ? "🍃" : "👤";

    const content = document.createElement("div");
    content.className = "message-content";

    const name = document.createElement("strong");
    name.textContent = sender === "bot" ? "Twiggy Genie" : "You";

    const paragraph = document.createElement("p");
    paragraph.style.whiteSpace = "pre-line";
    paragraph.textContent = message;

    content.appendChild(name);
    content.appendChild(paragraph);

    messageDiv.appendChild(avatar);
    messageDiv.appendChild(content);

    chatMessages.appendChild(messageDiv);
    chatMessages.scrollTop = chatMessages.scrollHeight;
}

// -------------------------------
// API HELPER
// -------------------------------

async function apiRequest(
    path,
    method = "GET",
    body = null,
    authenticated = false
) {
    const headers = {
        Accept: "application/json"
    };

    if (body !== null) {
        headers["Content-Type"] = "application/json";
    }

    if (authenticated) {
        if (!userToken) {
            throw new Error("Your session is not ready. Please wait or refresh.");
        }

        headers["authorization"] = `Bearer ${userToken}`;
    }

    let response;

    try {
        response = await fetch(`${API_URL}${path}`, {
            method,
            headers,
            body: body !== null ? JSON.stringify(body) : undefined
        });
    } catch (error) {
        console.error("Network error:", error);
        throw new Error(
            "Could not connect to the API. Check the backend deployment and CORS settings."
        );
    }

    const responseText = await response.text();

    let data = {};

    try {
        data = responseText ? JSON.parse(responseText) : {};
    } catch {
        data = { detail: responseText };
    }

    if (!response.ok) {
        let errorMessage = data.detail || data.error || "API request failed";

        if (Array.isArray(errorMessage)) {
            errorMessage = errorMessage
                .map(item => item.msg || JSON.stringify(item))
                .join(", ");
        }

        throw new Error(errorMessage);
    }

    return data;
}

// -------------------------------
// CREATE DEMO SESSION
// -------------------------------

async function createUserToken(silent = false) {
    try {
        const data = await apiRequest(
            "/api/eval/token",
            "POST",
            {
                diet: "nonveg",
                allergens: [],
                city: selectedCity,
                budget: DEFAULT_BUDGET
            }
        );

        if (!data.token) {
            throw new Error("The API did not return an authentication token.");
        }

        userToken = data.token;

        if (!silent) {
            addMessage(
                `Your demo session is ready!\nCity: ${selectedCity}\nBudget: ₹${DEFAULT_BUDGET}\nYou can now explore restaurants and order food.`,
                "bot"
            );
        }

        return true;

    } catch (error) {
        console.error("Session error:", error);

        if (!silent) {
            addMessage(
                `Unable to create your session: ${error.message}`,
                "bot"
            );
        }

        return false;
    }
}

// -------------------------------
// NORMALIZE DISH DATA
// -------------------------------

function normalizeDish(dish, restaurantId) {
    return {
        id: dish.dish_id || dish.id,
        name: dish.name || "Unknown dish",
        price: Number(dish.price || 0),
        restaurant_id: dish.restaurant_id || restaurantId,
        food_type: dish.food_type || dish.veg_type || "unknown",
        allergens: dish.allergens || [],
        spice: dish.spice ?? dish.spice_level ?? 0
    };
}

function saveDishes(dishes, restaurantId = null) {
    if (!Array.isArray(dishes)) return;

    dishes.forEach(dish => {
        const normalized = normalizeDish(dish, restaurantId);

        if (!normalized.id) return;

        const existingIndex = allDishes.findIndex(
            item => item.id === normalized.id
        );

        if (existingIndex >= 0) {
            allDishes[existingIndex] = normalized;
        } else {
            allDishes.push(normalized);
        }
    });
}

// -------------------------------
// SEARCH RESTAURANTS
// -------------------------------

async function searchRestaurants(city) {
    try {
        if (!userToken) {
            addMessage("Please wait while your session is created.", "bot");
            return;
        }

        const data = await apiRequest(
            "/api/restaurants",
            "GET",
            null,
            true
        );

        const restaurants = data.restaurants || [];

        if (!restaurants.length) {
            addMessage(
                data.message || `No restaurants found for ${city}.`,
                "bot"
            );
            return;
        }

        let result = `Restaurants available for ${city}:\n\n`;

        restaurants.slice(0, 15).forEach((restaurant, index) => {
            const restaurantId = restaurant.restaurant_id;

            saveDishes(restaurant.dishes || [], restaurantId);

            result += `${index + 1}. ${restaurant.name}\n`;
            result += `ID: ${restaurantId}\n`;
            result += `Cuisine: ${(restaurant.cuisines || []).join(", ") || "Not specified"}\n`;
            result += `Rating: ${restaurant.rating ?? "Not available"}\n`;
            result += `Delivery: ${restaurant.eta_min ?? "See menu"} minutes\n\n`;
        });

        if (data.hidden_count) {
            result += `${data.hidden_count} additional restaurants were hidden by the search filters.\n\n`;
        }

        result += "Send a restaurant ID, such as R001, to see its menu.";

        addMessage(result, "bot");

    } catch (error) {
        console.error(error);
        addMessage(`Restaurant search failed: ${error.message}`, "bot");
    }
}

// -------------------------------
// SHOW RESTAURANT MENU
// -------------------------------

async function showMenu(restaurantId) {
    try {
        const data = await apiRequest(
            `/api/restaurants/${encodeURIComponent(restaurantId)}/menu`,
            "GET",
            null,
            true
        );

        const menu = data.dishes || data.menu || [];

        if (!menu.length) {
            addMessage("No dishes available in this restaurant.", "bot");
            return;
        }

        saveDishes(menu, restaurantId);

        let result = `Menu of ${data.restaurant || restaurantId}:\n\n`;

        menu.forEach((dish, index) => {
            const normalized = normalizeDish(dish, restaurantId);

            result += `${index + 1}. ${normalized.name}\n`;
            result += `Price: ₹${normalized.price}\n`;
            result += `Dish ID: ${normalized.id}\n\n`;
        });

        result += "Type Add D0001 to add a dish to your cart.";

        addMessage(result, "bot");

    } catch (error) {
        addMessage(`Unable to load menu: ${error.message}`, "bot");
    }
}

// -------------------------------
// SEARCH DISHES
// -------------------------------

async function searchDishes(city, vegOnly = false) {
    try {
        const data = await apiRequest(
            `/api/restaurants${vegOnly ? "?veg=true" : ""}`,
            "GET",
            null,
            true
        );

        const restaurants = data.restaurants || [];

        let dishes = [];

        restaurants.forEach(restaurant => {
            const restaurantId = restaurant.restaurant_id;

            const restaurantDishes = restaurant.dishes || [];

            saveDishes(restaurantDishes, restaurantId);

            restaurantDishes.forEach(dish => {
                dishes.push(normalizeDish(dish, restaurantId));
            });
        });

        if (vegOnly) {
            dishes = dishes.filter(dish =>
                ["veg", "vegetarian"].includes(
                    String(dish.food_type).toLowerCase()
                )
            );
        }

        if (!dishes.length) {
            addMessage(
                `No ${vegOnly ? "vegetarian " : ""}dishes found for ${city}.`,
                "bot"
            );
            return;
        }

        let result =
            `Found ${dishes.length} ${vegOnly ? "vegetarian " : ""}dishes:\n\n`;

        dishes.slice(0, 20).forEach((dish, index) => {
            result += `${index + 1}. ${dish.name}\n`;
            result += `Price: ₹${dish.price}\n`;
            result += `Dish ID: ${dish.id}\n\n`;
        });

        result += "Type Add followed by a dish ID to add it to your cart.";

        addMessage(result, "bot");

    } catch (error) {
        addMessage(`Unable to find dishes: ${error.message}`, "bot");
    }
}

// -------------------------------
// ADD TO CART
// -------------------------------

async function addToCart(dishId, quantity) {
    try {
        if (!Number.isSafeInteger(quantity) || quantity < 1) {
            throw new Error("Please enter a valid quantity.");
        }

        const dish = allDishes.find(item =>
            String(item.id).toUpperCase() === dishId.toUpperCase()
        );

        if (!dish) {
            addMessage(
                `Dish ${dishId} was not found. Please search restaurants and open a menu first.`,
                "bot"
            );
            return;
        }

        const data = await apiRequest(
            "/api/cart",
            "POST",
            {
                dish_id: dishId.toUpperCase(),
                quantity: quantity,
                replace_cart: false
            },
            true
        );

        pendingConfirmationId = null;
        pendingApprovalRequired = false;

        addMessage(
            `${dish.name} added to your cart!\nQuantity: ${quantity}\n\nCart total: ₹${data.total ?? data.subtotal ?? "Updated"}\n${data.restaurant || ""}`,
            "bot"
        );

    } catch (error) {
        addMessage(`Could not add item: ${error.message}`, "bot");
    }
}

// -------------------------------
// VIEW CART
// -------------------------------

async function viewCart() {
    try {
        const data = await apiRequest(
            "/api/cart",
            "GET",
            null,
            true
        );

        const cart = data.cart || data;
        const items = cart.items || [];

        if (!items.length) {
            addMessage("Your cart is empty. Add some dishes first!", "bot");
            return;
        }

        let result = "Your shopping cart:\n\n";

        items.forEach((item, index) => {
            const price = Number(item.price || 0);
            const quantity = Number(item.quantity || 0);
            const subtotal = Number(
                item.subtotal ?? price * quantity
            );

            result += `${index + 1}. ${item.name || item.dish_id}\n`;
            result += `Quantity: ${quantity}\n`;
            result += `Price: ₹${price}\n`;
            result += `Subtotal: ₹${subtotal}\n\n`;
        });

        result += `Subtotal: ₹${cart.subtotal ?? 0}\n`;
        result += `Delivery fee: ₹${cart.delivery_fee ?? 0}\n`;
        result += `Total: ₹${cart.total ?? 0}\n`;
        result += `Budget: ₹${cart.budget ?? DEFAULT_BUDGET}`;

        if (cart.over_budget) {
            result += "\nYour cart is over budget.";
        }

        addMessage(result, "bot");

    } catch (error) {
        addMessage(`Unable to view cart: ${error.message}`, "bot");
    }
}

// -------------------------------
// PREVIEW ORDER
// -------------------------------

async function previewOrder() {
    try {
        pendingConfirmationId = null;
        pendingApprovalRequired = false;

        const data = await apiRequest(
            "/api/orders/preview",
            "POST",
            {
                max_total: DEFAULT_BUDGET
            },
            true
        );

        if (!data.confirmation_id) {
            throw new Error("The API did not return a confirmation ID.");
        }

        pendingConfirmationId = data.confirmation_id;
        pendingApprovalRequired = Boolean(data.approval_required);

        const cart = data.cart || {};
        const items = cart.items || [];
        const receipt = data.receipt || {};

        let result = "Your order preview is ready!\n\n";

        items.forEach((item, index) => {
            result += `${index + 1}. ${item.name || item.dish_id}\n`;
            result += `Quantity: ${item.quantity}\n`;
            result += `Price: ₹${item.price ?? 0}\n`;
            result += `Subtotal: ₹${item.subtotal ?? (item.price || 0) * (item.quantity || 0)}\n\n`;
        });

        result += `Subtotal: ₹${cart.subtotal ?? 0}\n`;
        result += `Delivery fee: ₹${cart.delivery_fee ?? 0}\n`;
        result += `Total: ₹${cart.total ?? receipt.total ?? 0}\n`;
        result += `Estimated delivery: ${cart.eta_min ?? receipt.eta_min ?? "Not available"} minutes\n\n`;

        if (receipt.allergens_unchecked?.length) {
            result += `Unverified allergens: ${receipt.allergens_unchecked.join(", ")}\n`;
        }

        if (data.approval_reasons?.length) {
            result += `Approval reasons:\n${data.approval_reasons.join("\n")}\n\n`;
        }

        result += `Confirmation ID: ${data.confirmation_id}\n\n`;

        if (pendingApprovalRequired) {
            result += "This order requires explicit approval.\n";
        }

        result += "Type YES to approve and continue, or NO to cancel.";

        addMessage(result, "bot");

    } catch (error) {
        pendingConfirmationId = null;
        addMessage(`Unable to preview order: ${error.message}`, "bot");
    }
}

// -------------------------------
// PLACE ORDER
// -------------------------------

async function placeOrder() {
    try {
        if (!pendingConfirmationId) {
            addMessage(
                "There is no active order confirmation. Please preview your order first.",
                "bot"
            );
            return;
        }

        const confirmationId = pendingConfirmationId;

        // Explicitly approve if the preview requires it.
        if (pendingApprovalRequired) {
            await apiRequest(
                `/api/approvals/${encodeURIComponent(confirmationId)}`,
                "POST",
                {},
                true
            );
        }

        const data = await apiRequest(
            "/api/orders",
            "POST",
            {
                confirmation_id: confirmationId
            },
            true
        );

        pendingConfirmationId = null;
        pendingApprovalRequired = false;

        addMessage(
            `Your order has been placed successfully!\n\nOrder ID: ${data.order_id}\nRestaurant: ${data.restaurant || "Not available"}\nTotal: ₹${data.total ?? "Not available"}\nStatus: ${data.status}\nEstimated delivery: ${data.eta_min ?? "Not available"} minutes\n\nThank you for ordering with Twiggy Genie!`,
            "bot"
        );

    } catch (error) {
        addMessage(
            `Order placement failed: ${error.message}\n\nIf approval or confirmation expired, please preview your order again.`,
            "bot"
        );
    }
}

// -------------------------------
// TRACK ORDER
// -------------------------------

async function trackOrder(orderId) {
    try {
        const data = await apiRequest(
            `/api/orders/${encodeURIComponent(orderId)}`,
            "GET",
            null,
            true
        );

        let result = "Order tracking details:\n\n";

        result += `Order ID: ${data.order_id}\n`;
        result += `Status: ${data.status}\n`;
        result += `Restaurant: ${data.restaurant || "Not available"}\n`;
        result += `Total: ₹${data.total ?? "Not available"}\n`;
        result += `Estimated delivery: ${data.eta_min ?? "Not available"} minutes\n`;

        if (data.timeline?.length) {
            result += "\nOrder timeline:\n";

            data.timeline.forEach(event => {
                result += `${JSON.stringify(event)}\n`;
            });
        }

        addMessage(result, "bot");

    } catch (error) {
        addMessage(`Tracking failed: ${error.message}`, "bot");
    }
}

// -------------------------------
// CANCEL ORDER
// -------------------------------

async function cancelOrder(orderId) {
    try {
        const data = await apiRequest(
            `/api/orders/${encodeURIComponent(orderId)}/cancel`,
            "POST",
            {},
            true
        );

        addMessage(
            `Order cancellation result:\n\nOrder ID: ${data.order_id ?? orderId}\nStatus: ${data.status ?? "Request completed"}\n${data.message || ""}`,
            "bot"
        );

    } catch (error) {
        addMessage(`Cancellation failed: ${error.message}`, "bot");
    }
}

// -------------------------------
// CITY DETECTION
// -------------------------------

function detectCity(text) {
    const cities = {
        bengaluru: "Bengaluru",
        bangalore: "Bengaluru",
        mumbai: "Mumbai",
        delhi: "Delhi",
        hyderabad: "Hyderabad",
        chennai: "Chennai",
        pune: "Pune"
    };

    for (const city in cities) {
        if (text.includes(city)) {
            return cities[city];
        }
    }

    return null;
}

// -------------------------------
// PROCESS USER MESSAGE
// -------------------------------

async function getBotResponse(message) {
    console.log("USER MESSAGE:", message);

    const text = message.toLowerCase().trim();

    // Cancel a pending confirmation.
    if (["no", "nope", "cancel"].includes(text)) {
        if (pendingConfirmationId) {
            pendingConfirmationId = null;
            pendingApprovalRequired = false;

            addMessage(
                "Order confirmation cancelled. Your cart has not been cleared.",
                "bot"
            );
        } else {
            addMessage("There is no pending order confirmation.", "bot");
        }

        return;
    }

    // Track an order.
    const trackMatch = text.match(
        /\btrack\s+(ORD-[A-Z0-9-]+|\d+)\b/i
    );

    if (trackMatch) {
        await trackOrder(trackMatch[1].toUpperCase());
        return;
    }

    // Cancel a specific order.
    const cancelMatch = text.match(
        /\bcancel\s+(ORD-[A-Z0-9-]+|\d+)\b/i
    );

    if (cancelMatch) {
        await cancelOrder(cancelMatch[1].toUpperCase());
        return;
    }

    // Confirm or approve an order.
    if (
        ["yes", "yes place my order", "confirm", "confirm order", "approve"].includes(text)
    ) {
        if (pendingConfirmationId) {
            await placeOrder();
        } else {
            addMessage(
                "Please preview your order before confirming it.",
                "bot"
            );
        }

        return;
    }

    // Detect a city.
    const detectedCity = detectCity(text);

    if (detectedCity && detectedCity !== selectedCity) {
        selectedCity = detectedCity;

        const tokenCreated = await createUserToken(true);

        if (!tokenCreated) return;

        allDishes = [];
        pendingConfirmationId = null;
        pendingApprovalRequired = false;
    }

    // Add dish.
    const addMatch = text.match(
        /^add\s+(d\d+)(?:\s+(?:quantity\s+)?(\d+))?$/
    );

    if (addMatch) {
        const dishId = addMatch[1].toUpperCase();
        const quantity = Number(addMatch[2] || 1);

        await addToCart(dishId, quantity);
        return;
    }

    // Preview order.
    if (
        text.includes("preview") ||
        text.includes("checkout") ||
        text.includes("place order") ||
        text.includes("order summary")
    ) {
        await previewOrder();
        return;
    }

    // View cart.
    if (
        text.includes("cart") ||
        text.includes("view my order")
    ) {
        await viewCart();
        return;
    }

    // Search restaurants.
    if (/restauran|restuar|resturant/.test(text)) {
        if (detectedCity || text.includes(selectedCity.toLowerCase())) {
            await searchRestaurants(selectedCity);
        } else {
            await searchRestaurants(selectedCity);
        }

        return;
    }

    // City entered separately.
    if (detectedCity) {
        await searchRestaurants(selectedCity);
        return;
    }

    // Vegetarian food.
    if (
        text.includes("vegetarian") ||
        text.includes("veg food") ||
        text.includes("veg dishes") ||
        text === "veg"
    ) {
        await searchDishes(selectedCity, true);
        return;
    }

    // All dishes.
    if (
        text.includes("show dishes") ||
        text.includes("all dishes")
    ) {
        await searchDishes(selectedCity, false);
        return;
    }

    // Menu.
    if (text.includes("menu")) {
        addMessage(
            "Send a restaurant ID such as R001 to see its menu.",
            "bot"
        );
        return;
    }

    // Restaurant ID.
    if (/^r\d+$/i.test(text)) {
        selectedRestaurant = text.toUpperCase();
        await showMenu(selectedRestaurant);
        return;
    }

    // Greeting.
    if (["hi", "hello", "hey"].includes(text)) {
        addMessage(
            "Hello! Welcome to Twiggy Genie.\n\nYou can find restaurants, explore menus, add dishes to your cart and place orders.",
            "bot"
        );
        return;
    }

    // Help.
    addMessage(
        "Here are some commands you can try:\n\nFind restaurants in Bengaluru\nShow vegetarian food\nShow all dishes\nR001\nAdd D0001 quantity 2\nView my cart\nPreview my order\nYES\nTrack 123\nCancel 123",
        "bot"
    );
}

// -------------------------------
// SEND MESSAGE
// -------------------------------

async function sendMessage() {
    const message = userInput.value.trim();

    if (!message) return;

    addMessage(message, "user");

    userInput.value = "";
    sendButton.disabled = true;

    try {
        await getBotResponse(message);
    } catch (error) {
        console.error(error);
        addMessage(`Something went wrong: ${error.message}`, "bot");
    } finally {
        sendButton.disabled = false;
        userInput.focus();
    }
}

// -------------------------------
// EVENT LISTENERS
// -------------------------------

sendButton.addEventListener("click", sendMessage);

userInput.addEventListener("keydown", event => {
    if (event.key === "Enter") {
        sendMessage();
    }
});

// -------------------------------
// QUICK SUGGESTIONS
// -------------------------------

suggestions.forEach(button => {
    button.addEventListener("click", () => {
        userInput.value = button.textContent;
        sendMessage();
    });
});

// -------------------------------
// NEW CHAT
// -------------------------------

newChatButton.addEventListener("click", async () => {
    chatMessages.innerHTML = "";

    selectedRestaurant = null;
    pendingConfirmationId = null;
    pendingApprovalRequired = false;

    try {
        if (userToken) {
            await apiRequest(
                "/api/chat",
                "DELETE",
                null,
                true
            );
        }
    } catch (error) {
        console.error("Could not clear server chat history:", error);
    }

    addMessage(
        "New chat started! Your existing cart remains saved in this session.",
        "bot"
    );
});

// -------------------------------
// INITIALIZE
// -------------------------------

async function initializeApp() {
    addMessage("Connecting to Twiggy Genie...", "bot");

    const tokenCreated = await createUserToken();

    if (tokenCreated) {
        await searchRestaurants(selectedCity);
    }
}

initializeApp();
