/**
 * Shopping cart type definitions
 */

/** A single product in the cart */
export interface CartItem {
    /** Unique product ID */
    id: string;
    /** Product name */
    name: string;
    /** Unit price in cents (integer) to avoid floating-point issues */
    price: number;
    /** Quantity in cart */
    quantity: number;
    /** Optional product image URL */
    imageUrl?: string;
}

/** Cart state shape in the Redux store */
export interface CartState {
    /** Cart items keyed by product ID for O(1) lookups */
    items: Record<string, CartItem>;
    /** Ordered list of product IDs to preserve insertion order */
    itemIds: string[];
    /** Whether a cart API operation is in progress */
    loading: boolean;
    /** Last error message, if any */
    error: string | null;
    /** Discount code currently applied */
    discountCode: string | null;
    /** Discount percentage (0-100) */
    discountPercent: number;
}

/** API response when fetching cart from backend */
export interface CartApiResponse {
    items: CartItem[];
    discountCode?: string | null;
    discountPercent?: number;
}

/** Payload for adding an item to the cart */
export interface AddItemPayload {
    id: string;
    name: string;
    price: number;
    quantity?: number;
    imageUrl?: string;
}

/** Payload for updating item quantity */
export interface UpdateQuantityPayload {
    id: string;
    quantity: number;
}
