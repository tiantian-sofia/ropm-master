import type { CartState } from './types';

const STORAGE_KEY = 'shopping-cart';

/**
 * LocalStorage sync utilities for the cart.
 * These functions are pure and can be used in any environment that
 * provides a `localStorage`-compatible API (including mocks in tests).
 */

/** Save the current cart state to localStorage */
export function saveCartToLocalStorage(state: CartState): void {
    try {
        const serialized = JSON.stringify({
            items: state.items,
            itemIds: state.itemIds,
            discountCode: state.discountCode,
            discountPercent: state.discountPercent,
        });
        localStorage.setItem(STORAGE_KEY, serialized);
    } catch {
        // Silently fail – localStorage might be full or unavailable
    }
}

/** Load cart state from localStorage, returning null if unavailable */
export function loadCartFromLocalStorage(): Partial<CartState> | null {
    try {
        const serialized = localStorage.getItem(STORAGE_KEY);
        if (!serialized) {
            return null;
        }
        const parsed = JSON.parse(serialized);
        return {
            items: parsed.items ?? {},
            itemIds: parsed.itemIds ?? [],
            discountCode: parsed.discountCode ?? null,
            discountPercent: parsed.discountPercent ?? 0,
        };
    } catch {
        return null;
    }
}

/** Clear the persisted cart from localStorage */
export function clearCartLocalStorage(): void {
    try {
        localStorage.removeItem(STORAGE_KEY);
    } catch {
        // Silently fail
    }
}
