import type { CartApiResponse, CartItem } from './types';

/**
 * Cart API service layer.
 * In production these would hit a real backend; here they are designed
 * to be easily stubbed/mocked in tests.
 */

const BASE_URL = '/api/cart';

/** Fetch the full cart from the server */
export async function fetchCartApi(): Promise<CartApiResponse> {
    const response = await fetch(BASE_URL);
    if (!response.ok) {
        throw new Error(`Failed to fetch cart: ${response.statusText}`);
    }
    return response.json();
}

/** Add an item to the cart on the server */
export async function addItemApi(item: CartItem): Promise<CartApiResponse> {
    const response = await fetch(`${BASE_URL}/items`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(item),
    });
    if (!response.ok) {
        throw new Error(`Failed to add item: ${response.statusText}`);
    }
    return response.json();
}

/** Update item quantity on the server */
export async function updateItemQuantityApi(
    itemId: string,
    quantity: number,
): Promise<CartApiResponse> {
    const response = await fetch(`${BASE_URL}/items/${itemId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ quantity }),
    });
    if (!response.ok) {
        throw new Error(`Failed to update item quantity: ${response.statusText}`);
    }
    return response.json();
}

/** Remove an item from the cart on the server */
export async function removeItemApi(itemId: string): Promise<CartApiResponse> {
    const response = await fetch(`${BASE_URL}/items/${itemId}`, {
        method: 'DELETE',
    });
    if (!response.ok) {
        throw new Error(`Failed to remove item: ${response.statusText}`);
    }
    return response.json();
}

/** Apply a discount code on the server */
export async function applyDiscountCodeApi(
    code: string,
): Promise<{ discountCode: string; discountPercent: number }> {
    const response = await fetch(`${BASE_URL}/discount`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code }),
    });
    if (!response.ok) {
        throw new Error(`Invalid discount code: ${response.statusText}`);
    }
    return response.json();
}

/** Clear the entire cart on the server */
export async function clearCartApi(): Promise<void> {
    const response = await fetch(BASE_URL, {
        method: 'DELETE',
    });
    if (!response.ok) {
        throw new Error(`Failed to clear cart: ${response.statusText}`);
    }
}
