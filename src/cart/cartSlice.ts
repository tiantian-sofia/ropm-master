import { createSlice, createAsyncThunk, type PayloadAction } from '@reduxjs/toolkit';
import type { CartState, AddItemPayload, UpdateQuantityPayload, CartItem } from './types';
import * as cartApi from './cartApi';
import { loadCartFromLocalStorage, saveCartToLocalStorage, clearCartLocalStorage } from './cartLocalStorage';

// ──────────────────────────────────────────────
// Initial state – try to hydrate from localStorage
// ──────────────────────────────────────────────
const persisted = loadCartFromLocalStorage();

const initialState: CartState = {
    items: persisted?.items ?? {},
    itemIds: persisted?.itemIds ?? [],
    loading: false,
    error: null,
    discountCode: persisted?.discountCode ?? null,
    discountPercent: persisted?.discountPercent ?? 0,
};

// ──────────────────────────────────────────────
// Async thunks – backend API interactions
// ──────────────────────────────────────────────

/** Fetch the full cart from the server */
export const fetchCart = createAsyncThunk('cart/fetchCart', async () => {
    return cartApi.fetchCartApi();
});

/** Add an item (or increment quantity) via the API */
export const addItemAsync = createAsyncThunk(
    'cart/addItemAsync',
    async (payload: AddItemPayload) => {
        const item: CartItem = {
            id: payload.id,
            name: payload.name,
            price: payload.price,
            quantity: payload.quantity ?? 1,
            imageUrl: payload.imageUrl,
        };
        return cartApi.addItemApi(item);
    },
);

/** Update item quantity via the API */
export const updateQuantityAsync = createAsyncThunk(
    'cart/updateQuantityAsync',
    async (payload: UpdateQuantityPayload) => {
        return cartApi.updateItemQuantityApi(payload.id, payload.quantity);
    },
);

/** Remove an item via the API */
export const removeItemAsync = createAsyncThunk(
    'cart/removeItemAsync',
    async (itemId: string) => {
        return cartApi.removeItemApi(itemId);
    },
);

/** Apply a discount code via the API */
export const applyDiscountCode = createAsyncThunk(
    'cart/applyDiscountCode',
    async (code: string) => {
        return cartApi.applyDiscountCodeApi(code);
    },
);

/** Clear the entire cart via the API */
export const clearCartAsync = createAsyncThunk('cart/clearCartAsync', async () => {
    await cartApi.clearCartApi();
});

// ──────────────────────────────────────────────
// Helper: rebuild items map + itemIds from a server response
// ──────────────────────────────────────────────
function rebuildFromApiItems(
    state: CartState,
    items: CartItem[],
    discountCode?: string | null,
    discountPercent?: number,
) {
    const newItems: Record<string, CartItem> = {};
    const newItemIds: string[] = [];
    for (const item of items) {
        newItems[item.id] = item;
        newItemIds.push(item.id);
    }
    state.items = newItems;
    state.itemIds = newItemIds;
    if (discountCode !== undefined) {
        state.discountCode = discountCode;
    }
    if (discountPercent !== undefined) {
        state.discountPercent = discountPercent;
    }
}

// ──────────────────────────────────────────────
// Slice
// ──────────────────────────────────────────────
const cartSlice = createSlice({
    name: 'cart',
    initialState,
    reducers: {
        /** Add an item locally (optimistic update, no API call) */
        addItem(state, action: PayloadAction<AddItemPayload>) {
            const { id, name, price, quantity = 1, imageUrl } = action.payload;
            if (state.items[id]) {
                state.items[id].quantity += quantity;
            } else {
                state.items[id] = { id, name, price, quantity, imageUrl };
                state.itemIds.push(id);
            }
            state.error = null;
            saveCartToLocalStorage(state);
        },

        /** Remove an item locally */
        removeItem(state, action: PayloadAction<string>) {
            const id = action.payload;
            delete state.items[id];
            state.itemIds = state.itemIds.filter((i) => i !== id);
            state.error = null;
            saveCartToLocalStorage(state);
        },

        /** Update quantity locally */
        updateQuantity(state, action: PayloadAction<UpdateQuantityPayload>) {
            const { id, quantity } = action.payload;
            if (quantity <= 0) {
                delete state.items[id];
                state.itemIds = state.itemIds.filter((i) => i !== id);
            } else if (state.items[id]) {
                state.items[id].quantity = quantity;
            }
            state.error = null;
            saveCartToLocalStorage(state);
        },

        /** Clear all items locally */
        clearCart(state) {
            state.items = {};
            state.itemIds = [];
            state.discountCode = null;
            state.discountPercent = 0;
            state.error = null;
            clearCartLocalStorage();
        },

        /** Apply a discount locally (without API validation) */
        setDiscount(
            state,
            action: PayloadAction<{ code: string; percent: number }>,
        ) {
            state.discountCode = action.payload.code;
            state.discountPercent = action.payload.percent;
            saveCartToLocalStorage(state);
        },

        /** Remove discount locally */
        removeDiscount(state) {
            state.discountCode = null;
            state.discountPercent = 0;
            saveCartToLocalStorage(state);
        },

        /** Clear any error */
        clearError(state) {
            state.error = null;
        },
    },
    extraReducers: (builder) => {
        // fetchCart
        builder.addCase(fetchCart.pending, (state) => {
            state.loading = true;
            state.error = null;
        });
        builder.addCase(fetchCart.fulfilled, (state, action) => {
            state.loading = false;
            rebuildFromApiItems(
                state,
                action.payload.items,
                action.payload.discountCode,
                action.payload.discountPercent,
            );
            saveCartToLocalStorage(state);
        });
        builder.addCase(fetchCart.rejected, (state, action) => {
            state.loading = false;
            state.error = action.error.message ?? 'Failed to fetch cart';
        });

        // addItemAsync
        builder.addCase(addItemAsync.pending, (state) => {
            state.loading = true;
            state.error = null;
        });
        builder.addCase(addItemAsync.fulfilled, (state, action) => {
            state.loading = false;
            rebuildFromApiItems(
                state,
                action.payload.items,
                action.payload.discountCode,
                action.payload.discountPercent,
            );
            saveCartToLocalStorage(state);
        });
        builder.addCase(addItemAsync.rejected, (state, action) => {
            state.loading = false;
            state.error = action.error.message ?? 'Failed to add item';
        });

        // updateQuantityAsync
        builder.addCase(updateQuantityAsync.pending, (state) => {
            state.loading = true;
            state.error = null;
        });
        builder.addCase(updateQuantityAsync.fulfilled, (state, action) => {
            state.loading = false;
            rebuildFromApiItems(
                state,
                action.payload.items,
                action.payload.discountCode,
                action.payload.discountPercent,
            );
            saveCartToLocalStorage(state);
        });
        builder.addCase(updateQuantityAsync.rejected, (state, action) => {
            state.loading = false;
            state.error = action.error.message ?? 'Failed to update quantity';
        });

        // removeItemAsync
        builder.addCase(removeItemAsync.pending, (state) => {
            state.loading = true;
            state.error = null;
        });
        builder.addCase(removeItemAsync.fulfilled, (state, action) => {
            state.loading = false;
            rebuildFromApiItems(
                state,
                action.payload.items,
                action.payload.discountCode,
                action.payload.discountPercent,
            );
            saveCartToLocalStorage(state);
        });
        builder.addCase(removeItemAsync.rejected, (state, action) => {
            state.loading = false;
            state.error = action.error.message ?? 'Failed to remove item';
        });

        // applyDiscountCode
        builder.addCase(applyDiscountCode.pending, (state) => {
            state.loading = true;
            state.error = null;
        });
        builder.addCase(applyDiscountCode.fulfilled, (state, action) => {
            state.loading = false;
            state.discountCode = action.payload.discountCode;
            state.discountPercent = action.payload.discountPercent;
            saveCartToLocalStorage(state);
        });
        builder.addCase(applyDiscountCode.rejected, (state, action) => {
            state.loading = false;
            state.error = action.error.message ?? 'Failed to apply discount';
        });

        // clearCartAsync
        builder.addCase(clearCartAsync.pending, (state) => {
            state.loading = true;
            state.error = null;
        });
        builder.addCase(clearCartAsync.fulfilled, (state) => {
            state.loading = false;
            state.items = {};
            state.itemIds = [];
            state.discountCode = null;
            state.discountPercent = 0;
            clearCartLocalStorage();
        });
        builder.addCase(clearCartAsync.rejected, (state, action) => {
            state.loading = false;
            state.error = action.error.message ?? 'Failed to clear cart';
        });
    },
});

export const {
    addItem,
    removeItem,
    updateQuantity,
    clearCart,
    setDiscount,
    removeDiscount,
    clearError,
} = cartSlice.actions;

export default cartSlice.reducer;
