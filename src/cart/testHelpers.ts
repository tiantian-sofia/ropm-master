/**
 * Test utilities for the cart module.
 * Provides localStorage mock and common test helpers.
 */

/** In-memory localStorage mock for Node.js test environment */
export class MockLocalStorage {
    private store = new Map<string, string>();

    getItem(key: string): string | null {
        return this.store.get(key) ?? null;
    }

    setItem(key: string, value: string): void {
        this.store.set(key, value);
    }

    removeItem(key: string): void {
        this.store.delete(key);
    }

    clear(): void {
        this.store.clear();
    }
}

/** Install mock as global localStorage and return cleanup function */
export function installMockLocalStorage(): { mock: MockLocalStorage; restore: () => void } {
    const mock = new MockLocalStorage();
    const original = (global as any).localStorage;
    (global as any).localStorage = mock;
    return {
        mock,
        restore: () => {
            if (original === undefined) {
                delete (global as any).localStorage;
            } else {
                (global as any).localStorage = original;
            }
        },
    };
}

/** Default empty cart state for tests */
export function emptyCartState() {
    return {
        items: {} as Record<string, any>,
        itemIds: [] as string[],
        loading: false,
        error: null as string | null,
        discountCode: null as string | null,
        discountPercent: 0,
    };
}

/** Create a cart state with some items pre-populated */
export function populatedCartState() {
    return {
        items: {
            'item-1': { id: 'item-1', name: 'Widget', price: 1000, quantity: 2 },
            'item-2': { id: 'item-2', name: 'Gadget', price: 2500, quantity: 1 },
        } as Record<string, any>,
        itemIds: ['item-1', 'item-2'],
        loading: false,
        error: null as string | null,
        discountCode: null as string | null,
        discountPercent: 0,
    };
}
