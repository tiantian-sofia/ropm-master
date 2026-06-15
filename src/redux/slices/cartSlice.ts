import { createSlice, createAsyncThunk, PayloadAction } from '@reduxjs/toolkit';
import { fetchCartApi, addCartItemApi, updateCartItemApi, removeCartItemApi, syncCartApi } from '../../api/cartApi';
import { loadCartFromStorage, saveCartToStorage, clearCartStorage } from '../../utils/localStorage';

export interface CartItem {
    id: string;
    name: string;
    price: number;
    quantity: number;
    discount: number; // percentage 0-100
}

export interface CartState {
    items: CartItem[];
    totalQuantity: number;
    totalAmount: number;
    loading: boolean;
    error: string | null;
}

export function calculateItemSubtotal(item: CartItem): number {
    const discountMultiplier = 1 - item.discount / 100;
    return Math.round(item.price * item.quantity * discountMultiplier * 100) / 100;
}

export function calculateTotals(items: CartItem[]): { totalQuantity: number; totalAmount: number } {
    const totalQuantity = items.reduce((sum, item) => sum + item.quantity, 0);
    const totalAmount = items.reduce((sum, item) => sum + calculateItemSubtotal(item), 0);
    return {
        totalQuantity,
        totalAmount: Math.round(totalAmount * 100) / 100,
    };
}

function getInitialState(): CartState {
    const saved = loadCartFromStorage();
    if (saved) {
        return saved;
    }
    return {
        items: [],
        totalQuantity: 0,
        totalAmount: 0,
        loading: false,
        error: null,
    };
}

// Async Thunks
export const fetchCart = createAsyncThunk(
    'cart/fetchCart',
    async () => {
        const response = await fetchCartApi();
        return response.items as CartItem[];
    }
);

export const addItemToCart = createAsyncThunk(
    'cart/addItemToCart',
    async (item: Omit<CartItem, 'id'>) => {
        const response = await addCartItemApi(item);
        return response as CartItem;
    }
);

export const updateCartItem = createAsyncThunk(
    'cart/updateCartItem',
    async ({ id, quantity, discount }: { id: string; quantity?: number; discount?: number }) => {
        const updates: Partial<Pick<CartItem, 'quantity' | 'discount'>> = {};
        if (quantity !== undefined) {
            updates.quantity = quantity;
        }
        if (discount !== undefined) {
            updates.discount = discount;
        }
        const response = await updateCartItemApi(id, updates);
        return response as CartItem;
    }
);

export const removeCartItem = createAsyncThunk(
    'cart/removeCartItem',
    async (id: string) => {
        await removeCartItemApi(id);
        return id;
    }
);

export const syncCart = createAsyncThunk(
    'cart/syncCart',
    async (_, { getState }) => {
        const state = getState() as { cart: CartState };
        const response = await syncCartApi(state.cart.items);
        return response.items as CartItem[];
    }
);

const cartSlice = createSlice({
    name: 'cart',
    initialState: getInitialState(),
    reducers: {
        addToCart(state, action: PayloadAction<CartItem>) {
            const existingItem = state.items.find(item => item.id === action.payload.id);
            if (existingItem) {
                existingItem.quantity += action.payload.quantity;
            } else {
                state.items.push(action.payload);
            }
            const totals = calculateTotals(state.items);
            state.totalQuantity = totals.totalQuantity;
            state.totalAmount = totals.totalAmount;
            saveCartToStorage(state as CartState);
        },
        removeFromCart(state, action: PayloadAction<string>) {
            state.items = state.items.filter(item => item.id !== action.payload);
            const totals = calculateTotals(state.items);
            state.totalQuantity = totals.totalQuantity;
            state.totalAmount = totals.totalAmount;
            saveCartToStorage(state as CartState);
        },
        updateQuantity(state, action: PayloadAction<{ id: string; quantity: number }>) {
            const item = state.items.find(i => i.id === action.payload.id);
            if (item) {
                item.quantity = action.payload.quantity;
                if (item.quantity <= 0) {
                    state.items = state.items.filter(i => i.id !== action.payload.id);
                }
            }
            const totals = calculateTotals(state.items);
            state.totalQuantity = totals.totalQuantity;
            state.totalAmount = totals.totalAmount;
            saveCartToStorage(state as CartState);
        },
        applyDiscount(state, action: PayloadAction<{ id: string; discount: number }>) {
            const item = state.items.find(i => i.id === action.payload.id);
            if (item) {
                item.discount = Math.max(0, Math.min(100, action.payload.discount));
            }
            const totals = calculateTotals(state.items);
            state.totalQuantity = totals.totalQuantity;
            state.totalAmount = totals.totalAmount;
            saveCartToStorage(state as CartState);
        },
        clearCart(state) {
            state.items = [];
            state.totalQuantity = 0;
            state.totalAmount = 0;
            clearCartStorage();
        },
        clearError(state) {
            state.error = null;
        },
    },
    extraReducers(builder) {
        // fetchCart
        builder.addCase(fetchCart.pending, (state) => {
            state.loading = true;
            state.error = null;
        });
        builder.addCase(fetchCart.fulfilled, (state, action) => {
            state.loading = false;
            state.items = action.payload;
            const totals = calculateTotals(state.items);
            state.totalQuantity = totals.totalQuantity;
            state.totalAmount = totals.totalAmount;
            saveCartToStorage(state as CartState);
        });
        builder.addCase(fetchCart.rejected, (state, action) => {
            state.loading = false;
            state.error = action.error.message || 'Failed to fetch cart';
        });

        // addItemToCart
        builder.addCase(addItemToCart.pending, (state) => {
            state.loading = true;
            state.error = null;
        });
        builder.addCase(addItemToCart.fulfilled, (state, action) => {
            state.loading = false;
            const existingItem = state.items.find(item => item.id === action.payload.id);
            if (existingItem) {
                existingItem.quantity = action.payload.quantity;
                existingItem.discount = action.payload.discount;
            } else {
                state.items.push(action.payload);
            }
            const totals = calculateTotals(state.items);
            state.totalQuantity = totals.totalQuantity;
            state.totalAmount = totals.totalAmount;
            saveCartToStorage(state as CartState);
        });
        builder.addCase(addItemToCart.rejected, (state, action) => {
            state.loading = false;
            state.error = action.error.message || 'Failed to add item';
        });

        // updateCartItem
        builder.addCase(updateCartItem.pending, (state) => {
            state.loading = true;
            state.error = null;
        });
        builder.addCase(updateCartItem.fulfilled, (state, action) => {
            state.loading = false;
            const index = state.items.findIndex(item => item.id === action.payload.id);
            if (index !== -1) {
                state.items[index] = action.payload;
            }
            const totals = calculateTotals(state.items);
            state.totalQuantity = totals.totalQuantity;
            state.totalAmount = totals.totalAmount;
            saveCartToStorage(state as CartState);
        });
        builder.addCase(updateCartItem.rejected, (state, action) => {
            state.loading = false;
            state.error = action.error.message || 'Failed to update item';
        });

        // removeCartItem
        builder.addCase(removeCartItem.pending, (state) => {
            state.loading = true;
            state.error = null;
        });
        builder.addCase(removeCartItem.fulfilled, (state, action) => {
            state.loading = false;
            state.items = state.items.filter(item => item.id !== action.payload);
            const totals = calculateTotals(state.items);
            state.totalQuantity = totals.totalQuantity;
            state.totalAmount = totals.totalAmount;
            saveCartToStorage(state as CartState);
        });
        builder.addCase(removeCartItem.rejected, (state, action) => {
            state.loading = false;
            state.error = action.error.message || 'Failed to remove item';
        });

        // syncCart
        builder.addCase(syncCart.pending, (state) => {
            state.loading = true;
            state.error = null;
        });
        builder.addCase(syncCart.fulfilled, (state, action) => {
            state.loading = false;
            state.items = action.payload;
            const totals = calculateTotals(state.items);
            state.totalQuantity = totals.totalQuantity;
            state.totalAmount = totals.totalAmount;
            saveCartToStorage(state as CartState);
        });
        builder.addCase(syncCart.rejected, (state, action) => {
            state.loading = false;
            state.error = action.error.message || 'Failed to sync cart';
        });
    },
});

export const { addToCart, removeFromCart, updateQuantity, applyDiscount, clearCart, clearError } = cartSlice.actions;

// Selectors
export const selectCartItems = (state: { cart: CartState }) => state.cart.items;
export const selectCartTotalAmount = (state: { cart: CartState }) => state.cart.totalAmount;
export const selectCartTotalQuantity = (state: { cart: CartState }) => state.cart.totalQuantity;
export const selectCartLoading = (state: { cart: CartState }) => state.cart.loading;
export const selectCartError = (state: { cart: CartState }) => state.cart.error;
export const selectCartItemById = (id: string) => (state: { cart: CartState }) =>
    state.cart.items.find(item => item.id === id);

export default cartSlice.reducer;
