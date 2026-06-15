import type { CartState } from '../redux/slices/cartSlice';

const CART_STORAGE_KEY = 'redux_cart';

export function loadCartFromStorage(): CartState | undefined {
    try {
        const serialized = localStorage.getItem(CART_STORAGE_KEY);
        if (serialized === null) {
            return undefined;
        }
        return JSON.parse(serialized) as CartState;
    } catch {
        return undefined;
    }
}

export function saveCartToStorage(state: CartState): void {
    try {
        const serialized = JSON.stringify(state);
        localStorage.setItem(CART_STORAGE_KEY, serialized);
    } catch {
        // Silently fail if localStorage is unavailable or full
    }
}

export function clearCartStorage(): void {
    try {
        localStorage.removeItem(CART_STORAGE_KEY);
    } catch {
        // Silently fail
    }
}
