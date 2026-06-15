import { createSelector } from '@reduxjs/toolkit';
import type { CartItem } from './types';
import type { RootState } from './store';

// ──────────────────────────────────────────────
// Basic selectors
// ──────────────────────────────────────────────

/** Select all items as an ordered array */
export const selectCartItems = createSelector(
    [(state: RootState) => state.cart.items, (state: RootState) => state.cart.itemIds],
    (items, itemIds): CartItem[] => itemIds.map((id) => items[id]).filter(Boolean),
);

/** Total number of items (sum of quantities) */
export const selectTotalQuantity = createSelector(
    [selectCartItems],
    (items): number => items.reduce((sum, item) => sum + item.quantity, 0),
);

/** Subtotal before discount (in cents) */
export const selectSubtotal = createSelector(
    [selectCartItems],
    (items): number => items.reduce((sum, item) => sum + item.price * item.quantity, 0),
);

/** Discount amount (in cents) */
export const selectDiscountAmount = createSelector(
    [selectSubtotal, (state: RootState) => state.cart.discountPercent],
    (subtotal, percent): number => Math.round(subtotal * (percent / 100)),
);

/** Final total after discount (in cents) */
export const selectTotal = createSelector(
    [selectSubtotal, selectDiscountAmount],
    (subtotal, discount): number => subtotal - discount,
);

/** Whether the cart is empty */
export const selectIsCartEmpty = createSelector(
    [selectCartItems],
    (items): boolean => items.length === 0,
);

/** Loading state */
export const selectCartLoading = (state: RootState) => state.cart.loading;

/** Error state */
export const selectCartError = (state: RootState) => state.cart.error;

/** Applied discount code */
export const selectDiscountCode = (state: RootState) => state.cart.discountCode;

/** Applied discount percent */
export const selectDiscountPercent = (state: RootState) => state.cart.discountPercent;

/** Get a specific item by ID */
export const selectItemById = (state: RootState, itemId: string): CartItem | undefined =>
    state.cart.items[itemId];
