console.log("TWIGGY SCRIPT LOADED");
const chatMessages = document.getElementById("chat-messages");
const userInput = document.getElementById("user-input");
const sendButton = document.getElementById("send-button");
const newChatButton = document.getElementById("new-chat");
const suggestions = document.querySelectorAll(".suggestion");

const API_URL = "https://twiggy-genie-api.onrender.com";

let selectedCity = "Bengaluru";
let selectedRestaurant = null;
let userToken = null;
let allDishes = [];

let pendingConfirmationId = null;
let pendingBudgetConfirmation = false;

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

async function apiRequest(path, method = "GET", body = null, authenticated = false) {
    const headers = {};

    if (body !== null) {
        headers["Content-Type"] = "application/json";
    }

    if (authenticated) {
        if (!userToken) {
            throw new Error("Authentication token is not available. Refresh the page.");
        }

        headers["Authorization"] = `Bearer ${userToken}`;
    }

    const response = await fetch(`${API_URL}${path}`, {
        method,
        headers,
        body: body !== null ? JSON.stringify(body) : null
    });

    const data = await response.json();

    if (!response.ok) {
        throw new Error(data.detail || data.error || "API request failed");
    }

    return data;
}

// -------------------------------
// CREATE DEMO USER
// -------------------------------

async function createUserToken() {
    try {
        const data = await apiRequest(
            "/api/eval/token",
            "POST",
            {
                diet: "nonveg",
                allergens: [],
                city: selectedCity,
                budget: 500
            }
        );

        userToken = data.token;

        addMessage(
            "Your demo session is ready! You can now order food.",
            "bot"
        );

    } catch (error) {
        console.error(error);
        addMessage(
            `Unable to create your session: ${error.message}`,
            "bot"
        );
    }
}

// -------------------------------
// LOAD DISHES
// -------------------------------

async function loadDishes() {
    try {
        const data = await apiRequest("/dishes");
        allDishes = data.dishes || [];
    } catch (error) {
        console.error(error);
    }
}

// -------------------------------
// SEARCH RESTAURANTS
// -------------------------------

async function searchRestaurants(city) {
    try {
        const data = await apiRequest("/restaurants");
        const restaurants = data.restaurants || [];

        const matches = restaurants.filter(restaurant =>
            restaurant.city?.trim().toLowerCase() === city.toLowerCase()
        );

        if (!matches.length) {
            addMessage(`No restaurants found in ${city}.`, "bot");
            return;
        }

        let result = `Found ${matches.length} restaurants in ${city}!\n\n`;

        matches.slice(0, 10).forEach((restaurant, index) => {
            result += `${index + 1}. ${restaurant.name}\n`;
            result += `Cuisine: ${restaurant.cuisine || "Not specified"}\n`;
            result += `Restaurant ID: ${restaurant.id}\n\n`;
        });

        result += "Send a restaurant ID such as R001 to see its menu.";

        addMessage(result, "bot");

    } catch (error) {
        addMessage(`Restaurant search failed: ${error.message}`, "bot");
    }
}

// -------------------------------
// SHOW MENU
// -------------------------------

async function showMenu(restaurantId) {
    try {
        const data = await apiRequest(
            `/restaurants/${restaurantId}/menu`
        );

        const menu = data.menu || [];

        if (!menu.length) {
            addMessage("No dishes available.", "bot");
            return;
        }

        let result = `Menu of ${data.restaurant}:\n\n`;

        menu.forEach((dish, index) => {
            result += `${index + 1}. ${dish.name}\n`;
            result += `Price: ₹${dish.price}\n`;
            result += `Dish ID: ${dish.id}\n\n`;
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
        const [dishData, restaurantData] = await Promise.all([
            apiRequest("/dishes"),
            apiRequest("/restaurants")
        ]);

        let dishes = dishData.dishes || [];
        const restaurants = restaurantData.restaurants || [];

        const cityRestaurantIds = new Set(
            restaurants
                .filter(r => r.city?.toLowerCase() === city.toLowerCase())
                .map(r => r.id)
        );

        dishes = dishes.filter(dish =>
            cityRestaurantIds.has(dish.restaurant_id)
        );

        if (vegOnly) {
            dishes = dishes.filter(dish =>
                dish.veg_type?.toLowerCase() === "veg"
            );
        }

        if (!dishes.length) {
            addMessage(`No matching dishes found in ${city}.`, "bot");
            return;
        }

        let result = `Found ${dishes.length} ${vegOnly ? "vegetarian " : ""}dishes in ${city}!\n\n`;

        dishes.slice(0, 15).forEach((dish, index) => {
            result += `${index + 1}. ${dish.name}\n`;
            result += `Price: ₹${dish.price}\n`;
            result += `Dish ID: ${dish.id}\n\n`;
        });

        result += "Type Add followed by a dish ID to order.";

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
        if (!userToken) {
            throw new Error("Please refresh the page to start your session.");
        }

        const dish = allDishes.find(item =>
            item.id.toUpperCase() === dishId.toUpperCase()
        );

        if (!dish) {
            addMessage(`Dish ${dishId} was not found.`, "bot");
            return;
        }

        const data = await apiRequest(
            "/cart/add",
            "POST",
            {
                dish_id: dishId.toUpperCase(),
                quantity: quantity
            },
            true
        );

        pendingConfirmationId = null;
        pendingBudgetConfirmation = false;

        addMessage(
            `${dish.name} added to your cart!\nQuantity: ${quantity}\nPrice: ₹${dish.price}\n${data.message || "Item added successfully."}`,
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
        const data = await apiRequest("/cart", "GET", null, true);
        const cart = Array.isArray(data) ? data : (data.cart || []);

        if (!cart.length) {
            addMessage("Your cart is empty. Add some dishes first!", "bot");
            return;
        }

        let total = 0;
        let result = "Your shopping cart:\n\n";

        cart.forEach((item, index) => {
            const dish = allDishes.find(d => d.id === item.dish_id);

            if (!dish) return;

            const subtotal = Number(dish.price) * item.quantity;
            total += subtotal;

            result += `${index + 1}. ${dish.name}\n`;
            result += `Quantity: ${item.quantity}\n`;
            result += `Price: ₹${dish.price}\n`;
            result += `Subtotal: ₹${subtotal}\n\n`;
        });

        result += `Total: ₹${total}`;

        addMessage(result, "bot");

    } catch (error) {
        addMessage(`Unable to view cart: ${error.message}`, "bot");
    }
}

// -------------------------------
// PREVIEW ORDER
// -------------------------------

async function previewOrder(confirmOverBudget = false) {
    try {
        pendingConfirmationId = null;

        const data = await apiRequest(
            "/orders/preview",
            "POST",
            {
                confirm_over_budget: confirmOverBudget
            },
            true
        );

        if (data.confirmation_required) {
            pendingBudgetConfirmation = true;

            addMessage(
                `${data.message}\n\nOrder total: ₹${data.total}\n\nDo you explicitly approve this amount? Type YES to continue or NO to cancel.`,
                "bot"
            );

            return;
        }

        pendingBudgetConfirmation = false;

        if (!data.confirmation_id) {
            throw new Error("The API did not return a confirmation ID.");
        }

        pendingConfirmationId = data.confirmation_id;

        let result = "Your order preview is ready!\n\n";

        (data.cart || []).forEach((item, index) => {
            result += `${index + 1}. ${item.name}\n`;
            result += `Quantity: ${item.quantity}\n`;
            result += `Subtotal: ₹${item.subtotal}\n\n`;
        });

        result += `Total: ₹${data.total}\n\n`;
        result += `Confirmation ID: ${data.confirmation_id}\n`;
        result += `Valid for: ${data.expires_in_seconds} seconds\n\n`;
        result += "Would you like to place this order?\n";
        result += "Type YES to place the order or NO to cancel.";

        addMessage(result, "bot");

    } catch (error) {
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

        const data = await apiRequest(
            "/orders/place",
            "POST",
            {
                confirmation_id: confirmationId
            },
            true
        );

        pendingConfirmationId = null;
        pendingBudgetConfirmation = false;

        addMessage(
            `Your order has been placed successfully!\n\nOrder ID: ${data.order_id}\nTotal: ₹${data.total ?? "See order details"}\nStatus: ${data.status}\n\nThank you for ordering with Twiggy Genie!`,
            "bot"
        );

    } catch (error) {
        pendingConfirmationId = null;
        addMessage(`Order placement failed: ${error.message}`, "bot");
    }
}

// -------------------------------
// TRACK ORDER
// -------------------------------

async function trackOrder(orderId) {
    try {
        const data = await apiRequest(
            `/orders/${orderId}/track`,
            "GET",
            null,
            true
        );

        addMessage(
            `Order tracking details:\n\nOrder ID: ${data.order_id}\nStatus: ${data.status}`,
            "bot"
        );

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
            `/orders/${orderId}/cancel`,
            "POST",
            null,
            true
        );

        addMessage(
            `Order cancellation result:\n\nOrder ID: ${data.order_id}\nStatus: ${data.status}\n${data.message || "Request completed."}`,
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

    // Cancel pending confirmation
    if (["no", "nope"].includes(text)) {
        if (pendingBudgetConfirmation || pendingConfirmationId) {
            pendingBudgetConfirmation = false;
            pendingConfirmationId = null;

            addMessage(
                "Order confirmation cancelled. Your cart has not been cleared.",
                "bot"
            );
        } else {
            addMessage("There is no pending order confirmation.", "bot");
        }

        return;
    }

    // Track order - FIXED
    const trackMatch = text.match(/\btrack\s+(ORD-[A-Z0-9-]+)\b/i);

    if (trackMatch) {
        await trackOrder(trackMatch[1].toUpperCase());
        return;
    }

    // Cancel a specific order - FIXED
    const cancelMatch = text.match(/\bcancel\s+(ORD-[A-Z0-9-]+)\b/i);

    if (cancelMatch) {
        await cancelOrder(cancelMatch[1].toUpperCase());
        return;
    }

    // Confirm order
    if (["yes", "yes place my order", "confirm", "confirm order"].includes(text)) {
        if (pendingBudgetConfirmation) {
            await previewOrder(true);
            return;
        }

        if (pendingConfirmationId) {
            await placeOrder();
            return;
        }

        addMessage(
            "Please preview your order before confirming it.",
            "bot"
        );

        return;
    }

    const detectedCity = detectCity(text);

    if (detectedCity) {
        selectedCity = detectedCity;
    }

    // Add dish
    const addMatch = text.match(
        /^add\s+(d\d+)(?:\s+quantity\s+(\d+))?$/
    );

    if (addMatch) {
        const dishId = addMatch[1].toUpperCase();
        const quantity = Number(addMatch[2] || 1);

        if (!Number.isSafeInteger(quantity) || quantity < 1) {
            addMessage("Please enter a valid quantity.", "bot");
            return;
        }

        await addToCart(dishId, quantity);
        return;
    }

    // Preview order
    if (
        text.includes("preview") ||
        text.includes("checkout") ||
        text.includes("place order") ||
        text.includes("order summary")
    ) {
        await previewOrder();
        return;
    }

    // View cart
    if (text.includes("cart")) {
        await viewCart();
        return;
    }

    // Search restaurants
    if (/restauran|restuar|resturant/.test(text)) {
        if (detectedCity) {
            await searchRestaurants(selectedCity);
        } else {
            addMessage(
                "Which city should I search in? Try Bengaluru, Mumbai, Delhi, Hyderabad, Chennai or Pune.",
                "bot"
            );
        }

        return;
    }

    // City entered separately
    if (detectedCity) {
        await searchRestaurants(selectedCity);
        return;
    }

    // Vegetarian food
    if (
        text.includes("vegetarian") ||
        text.includes("veg food") ||
        text.includes("veg dishes") ||
        text === "veg"
    ) {
        await searchDishes(selectedCity, true);
        return;
    }

    // All dishes
    if (text.includes("show dishes") || text.includes("all dishes")) {
        await searchDishes(selectedCity, false);
        return;
    }

    // Menu
    if (text.includes("menu")) {
        addMessage(
            "Send a restaurant ID such as R001 to see its menu.",
            "bot"
        );
        return;
    }

    // Restaurant ID
    if (/^r\d+$/i.test(text)) {
        selectedRestaurant = text.toUpperCase();
        await showMenu(selectedRestaurant);
        return;
    }

    // Greeting
    if (["hi", "hello", "hey"].includes(text)) {
        addMessage(
            "Hello! Welcome to Twiggy Genie. Find restaurants, explore menus or order food!",
            "bot"
        );
        return;
    }

    addMessage(
        "Try these commands:\n\nFind restaurants in Bengaluru\nShow vegetarian food\nR001\nAdd D0001 quantity 2\nView my cart\nPreview my order\nTrack ORD-7C1CF81E\nCancel ORD-7C1CF81E",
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
    } finally {
        sendButton.disabled = false;
        userInput.focus();
    }
}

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

newChatButton.addEventListener("click", () => {
    chatMessages.innerHTML = "";

    selectedRestaurant = null;
    pendingConfirmationId = null;
    pendingBudgetConfirmation = false;

    addMessage(
        "New chat started! Your existing cart remains saved in this demo session.",
        "bot"
    );
});

// -------------------------------
// INITIALIZE
// -------------------------------

async function initializeApp() {
    await loadDishes();
    await createUserToken();
}

initializeApp();
