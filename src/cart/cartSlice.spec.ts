import { expect } from 'chai';
import cartReducer, {
    addItem,
    removeItem,
    updateQuantity,
    clearCart,
    setDiscount,
    removeDiscount,
    clearError,
} from './cartSlice';
import type { CartState } from './types';
import { installMockLocalStorage, emptyCartState } from './testHelpers';

describe('cartSlice – synchronous reducers', () => {
    let restore: () => void;

    beforeEach(() => {
        const ls = installMockLocalStorage();
        restore = ls.restore;
    });

    afterEach(() => restore());

    // ── addItem ──────────────────────────────────

    describe('addItem', () => {
        it('should add a new item to an empty cart', () => {
            const state = cartReducer(undefined, addItem({
                id: 'p1',
                name: 'Apple',
                price: 150,
            }));
            expect(state.items['p1']).to.deep.include({
                id: 'p1',
                name: 'Apple',
                price: 150,
                quantity: 1,
            });
            expect(state.itemIds).to.deep.equal(['p1']);
        });

        it('should default quantity to 1 when not specified', () => {
            const state = cartReducer(undefined, addItem({
                id: 'p1',
                name: 'Apple',
                price: 150,
            }));
            expect(state.items['p1'].quantity).to.equal(1);
        });

        it('should use the specified quantity', () => {
            const state = cartReducer(undefined, addItem({
                id: 'p1',
                name: 'Apple',
                price: 150,
                quantity: 5,
            }));
            expect(state.items['p1'].quantity).to.equal(5);
        });

        it('should increment quantity for existing item', () => {
            let state = cartReducer(undefined, addItem({
                id: 'p1',
                name: 'Apple',
                price: 150,
                quantity: 2,
            }));
            state = cartReducer(state, addItem({
                id: 'p1',
                name: 'Apple',
                price: 150,
                quantity: 3,
            }));
            expect(state.items['p1'].quantity).to.equal(5);
            // itemIds should not have duplicates
            expect(state.itemIds).to.deep.equal(['p1']);
        });

        it('should preserve imageUrl when provided', () => {
            const state = cartReducer(undefined, addItem({
                id: 'p1',
                name: 'Apple',
                price: 150,
                imageUrl: 'https://example.com/apple.png',
            }));
            expect(state.items['p1'].imageUrl).to.equal('https://example.com/apple.png');
        });

        it('should add multiple distinct items', () => {
            let state = cartReducer(undefined, addItem({
                id: 'p1', name: 'Apple', price: 150,
            }));
            state = cartReducer(state, addItem({
                id: 'p2', name: 'Banana', price: 80,
            }));
            expect(state.itemIds).to.deep.equal(['p1', 'p2']);
            expect(Object.keys(state.items)).to.have.length(2);
        });

        it('should clear any existing error on add', () => {
            const errorState: CartState = {
                ...emptyCartState(),
                error: 'Some previous error',
            };
            const state = cartReducer(errorState, addItem({
                id: 'p1', name: 'Apple', price: 150,
            }));
            expect(state.error).to.be.null;
        });

        it('should persist to localStorage after adding', () => {
            const state = cartReducer(undefined, addItem({
                id: 'p1', name: 'Apple', price: 150,
            }));
            const stored = JSON.parse(localStorage.getItem('shopping-cart')!);
            expect(stored.items['p1'].id).to.equal('p1');
            expect(stored.items['p1'].name).to.equal('Apple');
            expect(stored.items['p1'].price).to.equal(150);
            expect(stored.items['p1'].quantity).to.equal(1);
        });
    });

    // ── removeItem ───────────────────────────────

    describe('removeItem', () => {
        it('should remove an existing item', () => {
            let state = cartReducer(undefined, addItem({ id: 'p1', name: 'Apple', price: 150 }));
            state = cartReducer(state, addItem({ id: 'p2', name: 'Banana', price: 80 }));
            state = cartReducer(state, removeItem('p1'));
            expect(state.items['p1']).to.be.undefined;
            expect(state.itemIds).to.deep.equal(['p2']);
        });

        it('should handle removing a non-existent item gracefully', () => {
            const state = cartReducer(undefined, addItem({ id: 'p1', name: 'Apple', price: 150 }));
            const result = cartReducer(state, removeItem('nonexistent'));
            expect(result.itemIds).to.deep.equal(['p1']);
            expect(Object.keys(result.items)).to.have.length(1);
        });

        it('should result in empty cart when last item is removed', () => {
            let state = cartReducer(undefined, addItem({ id: 'p1', name: 'Apple', price: 150 }));
            state = cartReducer(state, removeItem('p1'));
            expect(state.itemIds).to.deep.equal([]);
            expect(Object.keys(state.items)).to.have.length(0);
        });

        it('should clear error on remove', () => {
            let state = cartReducer(undefined, addItem({ id: 'p1', name: 'Apple', price: 150 }));
            const errorState: CartState = { ...state, error: 'Some error' };
            const result = cartReducer(errorState, removeItem('p1'));
            expect(result.error).to.be.null;
        });
    });

    // ── updateQuantity ───────────────────────────

    describe('updateQuantity', () => {
        it('should update quantity of an existing item', () => {
            let state = cartReducer(undefined, addItem({ id: 'p1', name: 'Apple', price: 150 }));
            state = cartReducer(state, updateQuantity({ id: 'p1', quantity: 10 }));
            expect(state.items['p1'].quantity).to.equal(10);
        });

        it('should remove item when quantity is set to 0', () => {
            let state = cartReducer(undefined, addItem({ id: 'p1', name: 'Apple', price: 150 }));
            state = cartReducer(state, updateQuantity({ id: 'p1', quantity: 0 }));
            expect(state.items['p1']).to.be.undefined;
            expect(state.itemIds).to.not.include('p1');
        });

        it('should remove item when quantity is negative', () => {
            let state = cartReducer(undefined, addItem({ id: 'p1', name: 'Apple', price: 150 }));
            state = cartReducer(state, updateQuantity({ id: 'p1', quantity: -1 }));
            expect(state.items['p1']).to.be.undefined;
            expect(state.itemIds).to.not.include('p1');
        });

        it('should do nothing for non-existent item', () => {
            const state = cartReducer(undefined, updateQuantity({ id: 'nonexistent', quantity: 5 }));
            expect(Object.keys(state.items)).to.have.length(0);
        });

        it('should not create duplicate itemIds when removing via quantity 0', () => {
            let state = cartReducer(undefined, addItem({ id: 'p1', name: 'Apple', price: 150 }));
            state = cartReducer(state, addItem({ id: 'p2', name: 'Banana', price: 80 }));
            state = cartReducer(state, updateQuantity({ id: 'p1', quantity: 0 }));
            expect(state.itemIds).to.deep.equal(['p2']);
        });

        it('should persist to localStorage after updating', () => {
            let state = cartReducer(undefined, addItem({ id: 'p1', name: 'Apple', price: 150 }));
            state = cartReducer(state, updateQuantity({ id: 'p1', quantity: 7 }));
            const stored = JSON.parse(localStorage.getItem('shopping-cart')!);
            expect(stored.items['p1'].quantity).to.equal(7);
        });
    });

    // ── clearCart ────────────────────────────────

    describe('clearCart', () => {
        it('should remove all items', () => {
            let state = cartReducer(undefined, addItem({ id: 'p1', name: 'Apple', price: 150 }));
            state = cartReducer(state, addItem({ id: 'p2', name: 'Banana', price: 80 }));
            state = cartReducer(state, clearCart());
            expect(state.items).to.deep.equal({});
            expect(state.itemIds).to.deep.equal([]);
        });

        it('should reset discount', () => {
            let state = cartReducer(undefined, setDiscount({ code: 'SAVE10', percent: 10 }));
            state = cartReducer(state, clearCart());
            expect(state.discountCode).to.be.null;
            expect(state.discountPercent).to.equal(0);
        });

        it('should clear localStorage', () => {
            let state = cartReducer(undefined, addItem({ id: 'p1', name: 'Apple', price: 150 }));
            expect(localStorage.getItem('shopping-cart')).to.not.be.null;
            state = cartReducer(state, clearCart());
            expect(localStorage.getItem('shopping-cart')).to.be.null;
        });

        it('should clear error', () => {
            const errorState: CartState = { ...emptyCartState(), error: 'oops' };
            const state = cartReducer(errorState, clearCart());
            expect(state.error).to.be.null;
        });
    });

    // ── setDiscount / removeDiscount ─────────────

    describe('setDiscount', () => {
        it('should set discount code and percent', () => {
            const state = cartReducer(undefined, setDiscount({ code: 'SAVE20', percent: 20 }));
            expect(state.discountCode).to.equal('SAVE20');
            expect(state.discountPercent).to.equal(20);
        });

        it('should persist discount to localStorage', () => {
            cartReducer(undefined, setDiscount({ code: 'HALF', percent: 50 }));
            const stored = JSON.parse(localStorage.getItem('shopping-cart')!);
            expect(stored.discountCode).to.equal('HALF');
            expect(stored.discountPercent).to.equal(50);
        });
    });

    describe('removeDiscount', () => {
        it('should clear discount code and percent', () => {
            let state = cartReducer(undefined, setDiscount({ code: 'SAVE20', percent: 20 }));
            state = cartReducer(state, removeDiscount());
            expect(state.discountCode).to.be.null;
            expect(state.discountPercent).to.equal(0);
        });
    });

    // ── clearError ───────────────────────────────

    describe('clearError', () => {
        it('should set error to null', () => {
            const errorState: CartState = { ...emptyCartState(), error: 'fail' };
            const state = cartReducer(errorState, clearError());
            expect(state.error).to.be.null;
        });

        it('should be a no-op when error is already null', () => {
            const state = cartReducer(undefined, clearError());
            expect(state.error).to.be.null;
        });
    });

    // ── Initial state ────────────────────────────

    describe('initial state', () => {
        it('should have correct default values', () => {
            const state = cartReducer(undefined, { type: '@@INIT' } as any);
            expect(state.items).to.deep.equal({});
            expect(state.itemIds).to.deep.equal([]);
            expect(state.loading).to.be.false;
            expect(state.error).to.be.null;
            expect(state.discountCode).to.be.null;
            expect(state.discountPercent).to.equal(0);
        });
    });
});
