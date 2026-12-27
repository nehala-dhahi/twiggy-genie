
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
let selectedDiet = "veg";
let selectedAllergens = [];

let selectedRestaurant = null;
let userToken = null;
let allDishes = [];

let pendingConfirmationId = null;
let pendingOverBudgetConfirmation = false;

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

        headers.Authorization = `Bearer ${userToken}`;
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
            "Could not connect to the backend. Please check your internet connection or backend deployment."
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

        if (typeof errorMessage === "object") {
            errorMessage = JSON.stringify(errorMessage);
        }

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

async function createUserToken(silent = false, preferences = {}) {
    try {
        const diet = preferences.diet ?? selectedDiet;
        const allergens = preferences.allergens ?? selectedAllergens;

        const data = await apiRequest(
            "/api/eval/token",
            "POST",
            {
                diet: diet,
                allergens: allergens,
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
                `Your demo session is ready!\nCity: ${selectedCity}\nDiet: ${diet}\nAllergens: ${allergens.length ? allergens.join(", ") : "None"}\nBudget: ₹${DEFAULT_BUDGET}\n\nYou can now explore restaurants and order food.`,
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
// CHANGE DIET
// -------------------------------

async function changeDiet(diet) {
    const allowedDiets = [
        "veg",
        "nonveg",
        "jain",
        "eggetarian"
    ];

    if (!allowedDiets.includes(diet)) {
        addMessage(
            "Invalid diet. Choose veg, nonveg, jain or eggetarian.",
            "bot"
        );
        return;
    }

    if (diet === selectedDiet) {
        addMessage(`Your diet is already set to ${diet}.`, "bot");
        return;
    }

    const oldDiet = selectedDiet;

    const tokenCreated = await createUserToken(true, {
        diet: diet,
        allergens: selectedAllergens
    });

    if (!tokenCreated) {
        addMessage(
            "Unable to change your diet. Your previous preferences are unchanged.",
            "bot"
        );
        return;
    }

    selectedDiet = diet;

    allDishes = [];
    pendingConfirmationId = null;
    pendingOverBudgetConfirmation = false;

    addMessage(
        `Your diet has been changed successfully!\n\nSelected diet: ${selectedDiet}\nAllergens: ${selectedAllergens.length ? selectedAllergens.join(", ") : "None"}\n\nA new session has been created. Your previous session's cart is not transferred.`,
        "bot"
    );
}

// -------------------------------
// CHANGE ALLERGENS
// -------------------------------

async function changeAllergens(allergens) {
    const newAllergens = allergens
        .split(",")
        .map(item => item.trim().toLowerCase())
        .filter(item => item.length > 0);

    const uniqueAllergens = [...new Set(newAllergens)];

    const tokenCreated = await createUserToken(true, {
        diet: selectedDiet,
        allergens: uniqueAllergens
    });

    if (!tokenCreated) {
        addMessage(
            "Unable to update allergens. Your previous preferences are unchanged.",
            "bot"
        );
        return;
    }

    selectedAllergens = uniqueAllergens;

    allDishes = [];
    pendingConfirmationId = null;
    pendingOverBudgetConfirmation = false;

    addMessage(
        `Allergen preferences updated successfully!\n\nDiet: ${selectedDiet}\nAllergens: ${selectedAllergens.length ? selectedAllergens.join(", ") : "None"}\n\nA new session has been created. Your previous session's cart is not transferred.`,
        "bot"
    );
}

// -------------------------------
// SHOW PREFERENCES
// -------------------------------

function showPreferences() {
    addMessage(
        `Your current food preferences:\n\nDiet: ${selectedDiet}\nAllergens: ${selectedAllergens.length ? selectedAllergens.join(", ") : "None"}\nCity: ${selectedCity}\nBudget: ₹${DEFAULT_BUDGET}`,
        "bot"
    );
}

// -------------------------------
// NORMALIZE AND SAVE DISHES
// -------------------------------

function normalizeDish(dish, restaurantId = null) {
    return {
        id: dish.dish_id || dish.id,
        name: dish.name || "Unknown dish",
        price: Number(dish.price || 0),
        restaurant_id: dish.restaurant_id || restaurantId,
        food_type: dish.food_type || dish.veg_type || "unknown",
        allergens: dish.allergens || [],
        spice: dish.spice ?? dish.spice_level ?? 0,
        jain_friendly: dish.jain_friendly ?? false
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
// LOAD ALL DISHES
// -------------------------------

async function loadAllDishes() {
    const data = await apiRequest("/dishes");

    saveDishes(data.dishes || []);

    return allDishes;
}

// -------------------------------
// SEARCH RESTAURANTS
// -------------------------------

async function searchRestaurants(city = selectedCity) {
    try {
        const data = await apiRequest(
            `/restaurants?city=${encodeURIComponent(city)}`
        );

        const restaurants = data.restaurants || [];

        if (!restaurants.length) {
            addMessage(`No restaurants found in ${city}.`, "bot");
            return;
        }

        let result = `Restaurants available in ${city}:\n\n`;

        restaurants.slice(0, 20).forEach((restaurant, index) => {
            result += `${index + 1}. ${restaurant.name}\n`;
            result += `Restaurant ID: ${restaurant.id}\n`;
            result += `Cuisine: ${restaurant.cuisine || "Not specified"}\n\n`;
        });

        result += "Send a restaurant ID, such as R001, to see its menu.";

        addMessage(result, "bot");

    } catch (error) {
        console.error("Restaurant search:", error);

        addMessage(
            `Restaurant search failed: ${error.message}`,
            "bot"
        );
    }
}

// -------------------------------
// SHOW RESTAURANT MENU
// -------------------------------

async function showMenu(restaurantId) {
    try {
        const data = await apiRequest(
            `/restaurants/${encodeURIComponent(restaurantId)}/menu`
        );

        const menu = data.menu || [];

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

async function searchDishes(city = selectedCity, vegOnly = false) {
    try {
        const restaurantData = await apiRequest(
            `/restaurants?city=${encodeURIComponent(city)}`
        );

        const restaurants = restaurantData.restaurants || [];

        if (!restaurants.length) {
            addMessage(`No restaurants found in ${city}.`, "bot");
            return;
        }

        const restaurantIds = new Set(
            restaurants.map(restaurant => restaurant.id)
        );

        const path = vegOnly
            ? "/dishes?veg_type=veg"
            : "/dishes";

        const data = await apiRequest(path);

        const cityDishes = (data.dishes || []).filter(
            dish => restaurantIds.has(dish.restaurant_id)
        );

        saveDishes(cityDishes);

        if (!cityDishes.length) {
            addMessage(
                `No ${vegOnly ? "vegetarian " : ""}dishes found in ${city}.`,
                "bot"
            );
            return;
        }

        let result =
            `Found ${cityDishes.length} ${vegOnly ? "vegetarian " : ""}dishes in ${city}:\n\n`;

        cityDishes.slice(0, 30).forEach((dish, index) => {
            const normalized = normalizeDish(dish);

            result += `${index + 1}. ${normalized.name}\n`;
            result += `Price: ₹${normalized.price}\n`;
            result += `Dish ID: ${normalized.id}\n\n`;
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

async function addToCart(dishId, quantity = 1) {
    try {
        if (!Number.isSafeInteger(quantity) || quantity < 1) {
            throw new Error("Please enter a valid quantity.");
        }

        dishId = dishId.toUpperCase();

        let dish = allDishes.find(
            item => String(item.id).toUpperCase() === dishId
        );

        if (!dish) {
            await loadAllDishes();

            dish = allDishes.find(
                item => String(item.id).toUpperCase() === dishId
            );
        }

        if (!dish) {
            addMessage(
                `Dish ${dishId} was not found. Please check the dish ID.`,
                "bot"
            );
            return;
        }

        const data = await apiRequest(
            "/cart/add",
            "POST",
            {
                dish_id: dishId,
                quantity: quantity
            },
            true
        );

        pendingConfirmationId = null;
        pendingOverBudgetConfirmation = false;

        addMessage(
            `${dish.name} added to your cart!\nQuantity added: ${quantity}\n\n${data.message || "Item added successfully."}`,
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
            "/cart",
            "GET",
            null,
            true
        );

        const cart = data.cart || [];

        if (!cart.length) {
            addMessage(
                "Your cart is empty. Add some dishes first!",
                "bot"
            );
            return;
        }

        await loadAllDishes();

        let total = 0;
        let result = "Your shopping cart:\n\n";

        cart.forEach((item, index) => {
            const dish = allDishes.find(
                d => d.id === item.dish_id
            );

            if (!dish) {
                result += `${index + 1}. ${item.dish_id}\n`;
                result += `Quantity: ${item.quantity}\n`;
                result += "Dish details unavailable.\n\n";
                return;
            }

            const quantity = Number(item.quantity);
            const price = Number(dish.price);
            const subtotal = price * quantity;

            total += subtotal;

            result += `${index + 1}. ${dish.name}\n`;
            result += `Dish ID: ${dish.id}\n`;
            result += `Quantity: ${quantity}\n`;
            result += `Price: ₹${price}\n`;
            result += `Subtotal: ₹${subtotal}\n\n`;
        });

        result += `Cart total: ₹${total}\n`;
        result += `Budget reference: ₹${DEFAULT_BUDGET}\n\n`;

        if (total > DEFAULT_BUDGET) {
            result += "Your cart exceeds the demo budget.\n";
        }

        result += "\nType Preview my order to continue.";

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
        pendingOverBudgetConfirmation = false;

        const data = await apiRequest(
            "/orders/preview",
            "POST",
            {
                confirm_over_budget: confirmOverBudget
            },
            true
        );

        if (data.confirmation_required) {
            pendingOverBudgetConfirmation = true;

            addMessage(
                `Your order total is ₹${data.total}.\n\n${data.message}\n\nIf you want to continue, type YES. Otherwise type NO.`,
                "bot"
            );

            return;
        }

        if (!data.confirmation_id) {
            throw new Error("The API did not return a confirmation ID.");
        }

        pendingConfirmationId = data.confirmation_id;

        const items = data.cart || [];

        let result = "Your order preview is ready!\n\n";

        items.forEach((item, index) => {
            result += `${index + 1}. ${item.name}\n`;
            result += `Dish ID: ${item.dish_id}\n`;
            result += `Quantity: ${item.quantity}\n`;
            result += `Price: ₹${item.price}\n`;
            result += `Subtotal: ₹${item.subtotal}\n\n`;
        });

        result += `Total: ₹${data.total}\n`;
        result += `Confirmation expires in: ${data.expires_in_seconds} seconds\n\n`;

        result += "Type YES to place your order, or NO to cancel.";

        addMessage(result, "bot");

    } catch (error) {
        pendingConfirmationId = null;

        addMessage(
            `Unable to preview order: ${error.message}`,
            "bot"
        );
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
        pendingOverBudgetConfirmation = false;

        addMessage(
            `Your order has been placed successfully!\n\nOrder ID: ${data.order_id}\nTotal: ₹${data.total}\nStatus: ${data.status}\n\nYou can track your order by typing:\nTrack ${data.order_id}\n\nThank you for ordering with Twiggy Genie!`,
            "bot"
        );

    } catch (error) {
        pendingConfirmationId = null;

        addMessage(
            `Order placement failed: ${error.message}\n\nPlease preview your order again if the confirmation expired or your cart changed.`,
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
            `/orders/${encodeURIComponent(orderId)}/track`,
            "GET",
            null,
            true
        );

        addMessage(
            `Order tracking details:\n\nOrder ID: ${data.order_id}\nStatus: ${data.status}\n\nYou can type "Simulate ${data.order_id}" to move the demo order to its next status.`,
            "bot"
        );

    } catch (error) {
        addMessage(`Tracking failed: ${error.message}`, "bot");
    }
}

// -------------------------------
// SIMULATE ORDER PROGRESS
// -------------------------------

async function simulateOrder(orderId) {
    try {
        const data = await apiRequest(
            `/orders/${encodeURIComponent(orderId)}/simulate`,
            "POST",
            null,
            true
        );

        addMessage(
            `Order status updated!\n\nOrder ID: ${data.order_id}\nNew status: ${data.status}`,
            "bot"
        );

    } catch (error) {
        addMessage(
            `Unable to update order status: ${error.message}`,
            "bot"
        );
    }
}

// -------------------------------
// CANCEL ORDER
// -------------------------------

async function cancelOrder(orderId) {
    try {
        const data = await apiRequest(
            `/orders/${encodeURIComponent(orderId)}/cancel`,
            "POST",
            null,
            true
        );

        addMessage(
            `Order cancellation result:\n\nOrder ID: ${data.order_id}\nStatus: ${data.status}\n${data.message || ""}`,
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

    // Show food preferences.
    if (
        text === "show my preferences" ||
        text === "my preferences" ||
        text === "preferences"
    ) {
        showPreferences();
        return;
    }

    // Change diet.
    const dietMatch = text.match(
        /^(?:set\s+)?diet\s+(veg|nonveg|jain|eggetarian)$/
    );

    if (dietMatch) {
        await changeDiet(dietMatch[1]);
        return;
    }

    // Set allergens.
    if (text.startsWith("set allergens ")) {
        const allergenText = message.substring(
            message.toLowerCase().indexOf("set allergens ") + 14
        );

        if (!allergenText.trim()) {
            addMessage(
                "Please enter allergens separated by commas. Example: Set allergens peanut, soy",
                "bot"
            );
            return;
        }

        await changeAllergens(allergenText);
        return;
    }

    // Clear allergens.
    if (
        text === "clear allergens" ||
        text === "remove allergens"
    ) {
        await changeAllergens("");
        return;
    }

    // Cancel a pending confirmation.
    if (["no", "nope", "cancel"].includes(text)) {
        if (pendingConfirmationId || pendingOverBudgetConfirmation) {
            pendingConfirmationId = null;
            pendingOverBudgetConfirmation = false;

            addMessage(
                "Order confirmation cancelled. Your cart has not been cleared.",
                "bot"
            );
        } else {
            addMessage(
                "There is no pending order confirmation.",
                "bot"
            );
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

    // Simulate order progress.
    const simulateMatch = text.match(
        /\bsimulate\s+(ORD-[A-Z0-9-]+|\d+)\b/i
    );

    if (simulateMatch) {
        await simulateOrder(simulateMatch[1].toUpperCase());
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

    // Confirm or approve.
    if (
        ["yes", "yes place my order", "confirm", "confirm order", "approve"].includes(text)
    ) {
        if (pendingOverBudgetConfirmation) {
            await previewOrder(true);
            return;
        }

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
        const previousCity = selectedCity;
        selectedCity = detectedCity;

        const tokenCreated = await createUserToken(true);

        if (!tokenCreated) {
            selectedCity = previousCity;
            addMessage(
                "Unable to change city. Your previous city remains selected.",
                "bot"
            );
            return;
        }

        allDishes = [];
        selectedRestaurant = null;
        pendingConfirmationId = null;
        pendingOverBudgetConfirmation = false;

        addMessage(
            `Your demo session is now set to ${selectedCity}.\nDiet: ${selectedDiet}\nAllergens: ${selectedAllergens.length ? selectedAllergens.join(", ") : "None"}\n\nThis is a new session, so the previous session's cart is not transferred.`,
            "bot"
        );

        await searchRestaurants(selectedCity);
        return;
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
        await searchRestaurants(selectedCity);
        return;
    }

    // City entered separately.
    if (detectedCity) {
        await searchRestaurants(selectedCity);
        return;
    }

    // Vegetarian dishes.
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
            "Hello! Welcome to Twiggy Genie.\n\nYou can:\n\nFind restaurants\nExplore restaurant menus\nSearch vegetarian dishes\nSet diet veg/nonveg/jain/eggetarian\nSet allergens peanut, soy\nShow my preferences\nAdd dishes to your cart\nPreview and place orders\nTrack and simulate orders\nCancel eligible orders",
            "bot"
        );
        return;
    }

    // Help.
    addMessage(
        "Here are some commands you can try:\n\nFind restaurants in Bengaluru\nSet diet veg\nSet diet nonveg\nSet diet jain\nSet diet eggetarian\nSet allergens peanut, soy\nClear allergens\nShow my preferences\nShow vegetarian food\nShow all dishes\nR001\nAdd D0001 quantity 2\nView my cart\nPreview my order\nYES\nTrack ORD-12345678\nSimulate ORD-12345678\nCancel ORD-12345678",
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

        addMessage(
            `Something went wrong: ${error.message}`,
            "bot"
        );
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

newChatButton.addEventListener("click", () => {
    chatMessages.innerHTML = "";

    selectedRestaurant = null;
    pendingConfirmationId = null;
    pendingOverBudgetConfirmation = false;

    addMessage(
        "New chat started! Your existing cart and food preferences remain saved in this session.",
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
