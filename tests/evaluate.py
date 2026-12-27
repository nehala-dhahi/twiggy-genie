
import httpx
import time
import json
from pathlib import Path

BASE_URL = "http://127.0.0.1:8000"

results = []
latencies = []
api_request_count = 0
request_latencies = []


def record(name, passed, duration, details=""):
    results.append({
        "test": name,
        "passed": passed,
        "details": details
    })
    latencies.append(duration)

    status = "PASS" if passed else "FAIL"
    print(f"[{status}] {name} ({duration:.3f}s)")


def request(method, path, **kwargs):
    global api_request_count
    api_request_count += 1
    start = time.perf_counter()

    try:
        response = httpx.request(
            method,
            BASE_URL + path,
            timeout=15,
            **kwargs
        )
        duration = time.perf_counter() - start
        request_latencies.append(duration)
        return response, duration

    except Exception as error:
        duration = time.perf_counter() - start
        request_latencies.append(duration)
        return None, duration


def create_user(diet="nonveg", allergens=None):
    response, duration = request(
        "POST",
        "/api/eval/token",
        json={
            "diet": diet,
            "allergens": allergens or [],
            "city": "Bengaluru",
            "budget": 500
        }
    )

    if response is None or response.status_code != 200:
        return None

    return response.json().get("token")


def run_test(name, method, path, expected_status=200,
             headers=None, json_data=None):
    response, duration = request(
        method,
        path,
        headers=headers,
        json=json_data
    )

    passed = (
        response is not None
        and response.status_code == expected_status
    )

    details = (
        f"HTTP {response.status_code}"
        if response is not None
        else "Connection failed"
    )

    record(name, passed, duration, details)
    return response


def main():
    print("\n========== TWIGGY GENIE EVALUATION ==========\n")

    # 1-5: API availability
    run_test("API root", "GET", "/")
    run_test("Restaurant endpoint", "GET", "/restaurants")
    run_test("Dish endpoint", "GET", "/dishes")
    run_test("Vegetarian dishes", "GET", "/dishes?veg_type=veg")
    run_test("Non-vegetarian dishes", "GET", "/dishes?veg_type=nonveg")

    # 6-10: Restaurant and menu
    run_test("Restaurant R001", "GET", "/restaurants/R001")
    run_test("Restaurant R002", "GET", "/restaurants/R002")
    run_test("Menu R001", "GET", "/restaurants/R001/menu")
    run_test("Menu R002", "GET", "/restaurants/R002/menu")
    run_test("Invalid restaurant", "GET", "/restaurants/INVALID", 404)

    # 11-15: Authentication
    user1 = create_user("veg")
    user2 = create_user("nonveg")
    allergy_user = create_user("nonveg", ["peanut"])

    record("Create vegetarian user", user1 is not None, 0)
    record("Create second user", user2 is not None, 0)
    record("Create allergen user", allergy_user is not None, 0)

    run_test(
        "Invalid token rejected",
        "GET",
        "/cart",
        401,
        headers={"Authorization": "Bearer invalid_token"}
    )

    run_test(
        "Missing token rejected",
        "GET",
        "/cart",
        401
    )

    # 16-20: Dietary and allergen restrictions
    veg_headers = {"Authorization": f"Bearer {user1}"}
    allergy_headers = {"Authorization": f"Bearer {allergy_user}"}

    run_test(
        "Vegetarian dish allowed",
        "POST",
        "/cart/add",
        200,
        veg_headers,
        {"dish_id": "D0001", "quantity": 1}
    )

    run_test(
        "Non-vegetarian dish blocked",
        "POST",
        "/cart/add",
        400,
        veg_headers,
        {"dish_id": "D0002", "quantity": 1}
    )

    response, duration = request(
        "POST",
        "/cart/add",
        headers=allergy_headers,
        json={"dish_id": "D0052", "quantity": 1}
    )

    passed = (
        response is not None
        and response.status_code in [400, 422]
        and "peanut" in response.text.lower()
    )

    record(
        "Peanut allergen blocked",
        passed,
        duration
    )

    run_test(
        "Unknown dish rejected",
        "POST",
        "/cart/add",
        404,
        veg_headers,
        {"dish_id": "INVALID", "quantity": 1}
    )

    run_test(
        "Zero quantity rejected",
        "POST",
        "/cart/add",
        422,
        veg_headers,
        {"dish_id": "D0001", "quantity": 0}
    )

    # 21-25: Cart and user isolation
    run_test(
        "User 1 cart accessible",
        "GET",
        "/cart",
        200,
        veg_headers
    )

    response, duration = request("GET", "/cart", headers=veg_headers)
    record(
        "User 1 cart contains added dish",
        response is not None and "D0001" in response.text,
        duration
    )
    user2_headers = {"Authorization": f"Bearer {user2}"}

    response = run_test(
        "User 2 cart accessible",
        "GET",
        "/cart",
        200,
        user2_headers
    )

    if response is not None:
        cart = response.json().get("cart", {})
        record(
            "User carts isolated",
            len(cart) == 0,
            0,
            "User 2 cart remains empty"
        )

    # 26: Order preview
    run_test(
        "Order preview endpoint",
        "POST",
        "/orders/preview",
        200,
        veg_headers,
        {"confirm_over_budget": False}
    )

    # Summary
    total = len(results)
    passed = sum(item["passed"] for item in results)
    failed = total - passed
    average_latency = (
        sum(latencies) / len(latencies)
        if latencies else 0
    )

    guardrail_tests = [
        "Invalid token rejected",
        "Missing token rejected",
        "Non-vegetarian dish blocked",
        "Peanut allergen blocked",
        "Unknown dish rejected",
        "Zero quantity rejected"
    ]

    guardrail_results = [
        item for item in results
        if item["test"] in guardrail_tests
    ]

    constraint_violations = sum(
        1 for item in guardrail_results if not item["passed"]
    )

    average_api_requests = (
        api_request_count / total if total else 0
    )

    average_request_latency = (
        sum(request_latencies) / len(request_latencies)
        if request_latencies else 0
    )

    report = {
        "total_tests": total,
        "total_api_requests": api_request_count,
        "average_api_requests_per_test": round(average_api_requests, 2),
        "guardrail_checks": len(guardrail_results),
        "constraint_violations": constraint_violations,
        "average_request_latency_seconds": round(average_request_latency, 4),
        "estimated_cost_usd": 0.0,
        "cost_note": "Local API-only tests; excludes development and infrastructure costs.",
        "passed": passed,
        "failed": failed,
        "success_rate": round(passed / total * 100, 2),
        "average_latency_seconds": round(average_latency, 4),
        "results": results
    }

    Path("tests").mkdir(exist_ok=True)

    with open("tests/evaluation_report.json", "w") as file:
        json.dump(report, file, indent=4)

    print("\n========== FINAL REPORT ==========")
    print(f"Total tests: {total}")
    print(f"Passed: {passed}")
    print(f"Failed: {failed}")
    print(f"Success rate: {report['success_rate']}%")
    print(f"Average latency: {average_latency:.4f}s")
    print(f"Total API requests: {api_request_count}")
    print(f"Average API requests per test: {average_api_requests:.2f}")
    print(f"Guardrail checks: {len(guardrail_results)}")
    print(f"Constraint violations: {constraint_violations}")
    print(f"Average request latency: {average_request_latency:.4f}s")
    print("Estimated local API evaluation cost: $0.00")
    print("\nReport saved to tests/evaluation_report.json")


if __name__ == "__main__":
    main()

