import { expect } from 'chai';
import { createSandbox, type SinonSandbox } from 'sinon';
import { createAppStore } from './store';
import {
    addItem,
    removeItem,
    updateQuantity,
    clearCart,
    setDiscount,
    removeDiscount,
    fetchCart,
} from './cartSlice';
import {
    selectCartItems,
    selectTotalQuantity,
    selectSubtotal,
    selectTotal,
    selectDiscountAmount,
    selectIsCartEmpty,
} from './cartSelectors';
import * as cartApi from './cartApi';
import { installMockLocalStorage } from './testHelpers';

describe('store – integration tests', () => {
    let restore: () => void;
    let sandbox: SinonSandbox;

    beforeEach(() => {
        const ls = installMockLocalStorage();
        restore = ls.restore;
        sandbox = createSandbox();
    });

    afterEach(() => {
        restore();
        sandbox.restore();
    });

    it('should create a store with correct initial state', () => {
        const store = createAppStore();
        const state = store.getState();
        expect(state.cart).to.deep.include({
            loading: false,
            error: null,
            discountCode: null,
            discountPercent: 0,
        });
        expect(state.cart.items).to.deep.equal({});
        expect(state.cart.itemIds).to.deep.equal([]);
    });

    it('should accept preloaded state', () => {
        const store = createAppStore({
            cart: {
                items: { 'p1': { id: 'p1', name: 'Preloaded', price: 999, quantity: 3 } },
                itemIds: ['p1'],
                loading: false,
                error: null,
                discountCode: 'PRESET',
                discountPercent: 15,
            },
        });
        const state = store.getState();
        expect(state.cart.items['p1'].name).to.equal('Preloaded');
        expect(state.cart.discountCode).to.equal('PRESET');
    });

    // ── Full workflow ────────────────────────────

    describe('full cart workflow', () => {
        it('add → update quantity → apply discount → check totals → remove → clear', () => {
            const store = createAppStore();

            // 1. Add items
            store.dispatch(addItem({ id: 'shirt', name: 'T-Shirt', price: 2000 }));
            store.dispatch(addItem({ id: 'pants', name: 'Jeans', price: 5000 }));

            expect(selectCartItems(store.getState())).to.have.length(2);
            expect(selectTotalQuantity(store.getState())).to.equal(2);
            expect(selectSubtotal(store.getState())).to.equal(7000);

            // 2. Update quantity
            store.dispatch(updateQuantity({ id: 'shirt', quantity: 3 }));

            expect(selectTotalQuantity(store.getState())).to.equal(4);
            // shirt: 2000 * 3 = 6000, pants: 5000 * 1 = 5000
            expect(selectSubtotal(store.getState())).to.equal(11000);

            // 3. Apply discount
            store.dispatch(setDiscount({ code: 'VIP20', percent: 20 }));

            // discount = 20% of 11000 = 2200
            expect(selectDiscountAmount(store.getState())).to.equal(2200);
            // total = 11000 - 2200 = 8800
            expect(selectTotal(store.getState())).to.equal(8800);

            // 4. Remove an item
            store.dispatch(removeItem('pants'));

            expect(selectCartItems(store.getState())).to.have.length(1);
            // subtotal now = 2000 * 3 = 6000
            expect(selectSubtotal(store.getState())).to.equal(6000);
            // discount = 20% of 6000 = 1200
            expect(selectDiscountAmount(store.getState())).to.equal(1200);
            // total = 6000 - 1200 = 4800
            expect(selectTotal(store.getState())).to.equal(4800);

            // 5. Clear cart
            store.dispatch(clearCart());

            expect(selectIsCartEmpty(store.getState())).to.be.true;
            expect(selectTotal(store.getState())).to.equal(0);
        });
    });

    // ── Discount workflow ────────────────────────

    describe('discount workflow', () => {
        it('should apply and remove discount correctly', () => {
            const store = createAppStore();

            store.dispatch(addItem({ id: 'a', name: 'A', price: 1000, quantity: 2 }));

            store.dispatch(setDiscount({ code: 'SAVE50', percent: 50 }));
            expect(store.getState().cart.discountCode).to.equal('SAVE50');
            expect(selectTotal(store.getState())).to.equal(1000); // 2000 - 1000

            store.dispatch(removeDiscount());
            expect(store.getState().cart.discountCode).to.be.null;
            expect(selectTotal(store.getState())).to.equal(2000); // back to full price
        });
    });

    // ── Async integration ────────────────────────

    describe('async integration', () => {
        it('should fetch cart and update state + localStorage', async () => {
            sandbox.stub(cartApi, 'fetchCartApi').resolves({
                items: [
                    { id: 'server-1', name: 'Remote Widget', price: 350, quantity: 4 },
                ],
                discountCode: null,
                discountPercent: 0,
            });

            const store = createAppStore();
            await store.dispatch(fetchCart());

            const state = store.getState();
            expect(state.cart.items['server-1'].name).to.equal('Remote Widget');
            expect(selectSubtotal(state)).to.equal(1400);

            // localStorage should be synced
            const stored = JSON.parse(localStorage.getItem('shopping-cart')!);
            expect(stored.items['server-1']).to.exist;
        });
    });

    // ── localStorage hydration ───────────────────

    describe('localStorage hydration', () => {
        it('should hydrate initial state from localStorage', () => {
            // Pre-populate localStorage
            localStorage.setItem(
                'shopping-cart',
                JSON.stringify({
                    items: { 'h1': { id: 'h1', name: 'Hydrated', price: 777, quantity: 1 } },
                    itemIds: ['h1'],
                    discountCode: 'HYDRATE',
                    discountPercent: 5,
                }),
            );

            // Creating a new store should pick up persisted state
            // Note: the cartSlice module's initialState reads from localStorage at import time.
            // For true per-test hydration we test the loadCartFromLocalStorage function directly.
            // Here we verify the contract: if localStorage has data, loadCartFromLocalStorage returns it.
            const { loadCartFromLocalStorage } = require('./cartLocalStorage');
            const persisted = loadCartFromLocalStorage();
            expect(persisted).to.not.be.null;
            expect(persisted.items['h1'].name).to.equal('Hydrated');
            expect(persisted.discountCode).to.equal('HYDRATE');
        });
    });

    // ── Error handling ───────────────────────────

    describe('error handling', () => {
        it('should recover from error via clearError', () => {
            const store = createAppStore();

            // Simulate a failed async operation by checking the reducer directly
            const errorState = {
                ...store.getState().cart,
                error: 'Something went wrong',
            };
            // Re-dispatch to get into a known error state
            store.dispatch({ type: 'cart/fetchCart/rejected', error: { message: 'fail' } } as any);

            // After a rejected thunk, error should be set
            expect(store.getState().cart.error).to.not.be.null;

            // Clear it
            const { clearError } = require('./cartSlice');
            store.dispatch(clearError());
            expect(store.getState().cart.error).to.be.null;
        });
    });

    // ── Price calculation edge cases ─────────────

    describe('price calculation edge cases', () => {
        it('should handle items with price 0', () => {
            const store = createAppStore();
            store.dispatch(addItem({ id: 'free', name: 'Free Item', price: 0, quantity: 5 }));
            expect(selectSubtotal(store.getState())).to.equal(0);
            expect(selectTotal(store.getState())).to.equal(0);
        });

        it('should handle large quantities', () => {
            const store = createAppStore();
            store.dispatch(addItem({ id: 'bulk', name: 'Bulk', price: 100, quantity: 10000 }));
            // 100 * 10000 = 1,000,000 cents = $10,000
            expect(selectSubtotal(store.getState())).to.equal(1000000);
        });

        it('should handle odd discount percentages correctly', () => {
            const store = createAppStore();
            store.dispatch(addItem({ id: 'x', name: 'X', price: 333, quantity: 3 }));
            store.dispatch(setDiscount({ code: 'ODD', percent: 7 }));

            // subtotal = 333 * 3 = 999
            // discount = round(999 * 0.07) = round(69.93) = 70
            expect(selectSubtotal(store.getState())).to.equal(999);
            expect(selectDiscountAmount(store.getState())).to.equal(70);
            expect(selectTotal(store.getState())).to.equal(929);
        });

        it('should handle multiple items with different prices', () => {
            const store = createAppStore();
            store.dispatch(addItem({ id: 'a', name: 'A', price: 199, quantity: 2 }));
            store.dispatch(addItem({ id: 'b', name: 'B', price: 499, quantity: 1 }));
            store.dispatch(addItem({ id: 'c', name: 'C', price: 1299, quantity: 3 }));

            // a: 199 * 2 = 398
            // b: 499 * 1 = 499
            // c: 1299 * 3 = 3897
            // subtotal = 398 + 499 + 3897 = 4794
            expect(selectSubtotal(store.getState())).to.equal(4794);
            expect(selectTotalQuantity(store.getState())).to.equal(6);
        });
    });
});
