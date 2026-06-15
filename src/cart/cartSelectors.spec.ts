import { expect } from 'chai';
import {
    selectCartItems,
    selectTotalQuantity,
    selectSubtotal,
    selectDiscountAmount,
    selectTotal,
    selectIsCartEmpty,
    selectCartLoading,
    selectCartError,
    selectDiscountCode,
    selectDiscountPercent,
    selectItemById,
} from './cartSelectors';
import type { CartState } from './types';
import { emptyCartState, populatedCartState } from './testHelpers';

interface TestRootState {
    cart: CartState;
}

describe('cartSelectors', () => {
    // ── selectCartItems ──────────────────────────

    describe('selectCartItems', () => {
        it('should return empty array for empty cart', () => {
            const state: TestRootState = { cart: emptyCartState() };
            expect(selectCartItems(state)).to.deep.equal([]);
        });

        it('should return items in insertion order', () => {
            const state: TestRootState = { cart: populatedCartState() };
            const items = selectCartItems(state);
            expect(items).to.have.length(2);
            expect(items[0].id).to.equal('item-1');
            expect(items[1].id).to.equal('item-2');
        });

        it('should filter out items referenced by itemIds but missing from items map', () => {
            const state: TestRootState = {
                cart: {
                    ...emptyCartState(),
                    items: {},
                    itemIds: ['ghost-id'],
                },
            };
            expect(selectCartItems(state)).to.deep.equal([]);
        });
    });

    // ── selectTotalQuantity ──────────────────────

    describe('selectTotalQuantity', () => {
        it('should return 0 for empty cart', () => {
            const state: TestRootState = { cart: emptyCartState() };
            expect(selectTotalQuantity(state)).to.equal(0);
        });

        it('should sum all item quantities', () => {
            const state: TestRootState = { cart: populatedCartState() };
            // item-1 has quantity 2, item-2 has quantity 1 → total = 3
            expect(selectTotalQuantity(state)).to.equal(3);
        });
    });

    // ── selectSubtotal ───────────────────────────

    describe('selectSubtotal', () => {
        it('should return 0 for empty cart', () => {
            const state: TestRootState = { cart: emptyCartState() };
            expect(selectSubtotal(state)).to.equal(0);
        });

        it('should calculate correct subtotal', () => {
            const state: TestRootState = { cart: populatedCartState() };
            // item-1: 1000 * 2 = 2000, item-2: 2500 * 1 = 2500 → subtotal = 4500
            expect(selectSubtotal(state)).to.equal(4500);
        });
    });

    // ── selectDiscountAmount ─────────────────────

    describe('selectDiscountAmount', () => {
        it('should return 0 when no discount', () => {
            const state: TestRootState = { cart: populatedCartState() };
            expect(selectDiscountAmount(state)).to.equal(0);
        });

        it('should calculate discount amount correctly', () => {
            const state: TestRootState = {
                cart: {
                    ...populatedCartState(),
                    discountPercent: 20,
                },
            };
            // subtotal = 4500, 20% of 4500 = 900
            expect(selectDiscountAmount(state)).to.equal(900);
        });

        it('should round to nearest integer', () => {
            const state: TestRootState = {
                cart: {
                    items: { 'p1': { id: 'p1', name: 'X', price: 999, quantity: 1 } },
                    itemIds: ['p1'],
                    loading: false,
                    error: null,
                    discountCode: 'ODD',
                    discountPercent: 33,
                },
            };
            // 999 * 0.33 = 329.67 → rounds to 330
            expect(selectDiscountAmount(state)).to.equal(330);
        });
    });

    // ── selectTotal ──────────────────────────────

    describe('selectTotal', () => {
        it('should equal subtotal when no discount', () => {
            const state: TestRootState = { cart: populatedCartState() };
            expect(selectTotal(state)).to.equal(4500);
        });

        it('should subtract discount from subtotal', () => {
            const state: TestRootState = {
                cart: {
                    ...populatedCartState(),
                    discountPercent: 10,
                },
            };
            // subtotal = 4500, discount = 450 → total = 4050
            expect(selectTotal(state)).to.equal(4050);
        });

        it('should return 0 for 100% discount', () => {
            const state: TestRootState = {
                cart: {
                    ...populatedCartState(),
                    discountPercent: 100,
                },
            };
            expect(selectTotal(state)).to.equal(0);
        });
    });

    // ── selectIsCartEmpty ────────────────────────

    describe('selectIsCartEmpty', () => {
        it('should return true for empty cart', () => {
            const state: TestRootState = { cart: emptyCartState() };
            expect(selectIsCartEmpty(state)).to.be.true;
        });

        it('should return false for populated cart', () => {
            const state: TestRootState = { cart: populatedCartState() };
            expect(selectIsCartEmpty(state)).to.be.false;
        });
    });

    // ── Simple selectors ─────────────────────────

    describe('selectCartLoading', () => {
        it('should return loading state', () => {
            const state: TestRootState = { cart: { ...emptyCartState(), loading: true } };
            expect(selectCartLoading(state)).to.be.true;
        });
    });

    describe('selectCartError', () => {
        it('should return error message', () => {
            const state: TestRootState = { cart: { ...emptyCartState(), error: 'oops' } };
            expect(selectCartError(state)).to.equal('oops');
        });

        it('should return null when no error', () => {
            const state: TestRootState = { cart: emptyCartState() };
            expect(selectCartError(state)).to.be.null;
        });
    });

    describe('selectDiscountCode', () => {
        it('should return discount code', () => {
            const state: TestRootState = {
                cart: { ...emptyCartState(), discountCode: 'SAVE20' },
            };
            expect(selectDiscountCode(state)).to.equal('SAVE20');
        });
    });

    describe('selectDiscountPercent', () => {
        it('should return discount percent', () => {
            const state: TestRootState = {
                cart: { ...emptyCartState(), discountPercent: 15 },
            };
            expect(selectDiscountPercent(state)).to.equal(15);
        });
    });

    // ── selectItemById ───────────────────────────

    describe('selectItemById', () => {
        it('should return the item when it exists', () => {
            const state: TestRootState = { cart: populatedCartState() };
            const item = selectItemById(state, 'item-1');
            expect(item).to.deep.include({ id: 'item-1', name: 'Widget' });
        });

        it('should return undefined for non-existent item', () => {
            const state: TestRootState = { cart: populatedCartState() };
            const item = selectItemById(state, 'nonexistent');
            expect(item).to.be.undefined;
        });
    });

    // ── Memoization ──────────────────────────────

    describe('memoization', () => {
        it('should return same array reference for same state', () => {
            const state: TestRootState = { cart: populatedCartState() };
            const result1 = selectCartItems(state);
            const result2 = selectCartItems(state);
            expect(result1).to.equal(result2);
        });

        it('should recompute when state changes', () => {
            const state1: TestRootState = { cart: populatedCartState() };
            const state2: TestRootState = {
                cart: {
                    ...populatedCartState(),
                    items: {
                        ...populatedCartState().items,
                        'item-3': { id: 'item-3', name: 'Doohickey', price: 500, quantity: 1 },
                    },
                    itemIds: ['item-1', 'item-2', 'item-3'],
                },
            };
            const result1 = selectCartItems(state1);
            const result2 = selectCartItems(state2);
            expect(result1).to.not.equal(result2);
            expect(result2).to.have.length(3);
        });
    });
});
