import { expect } from 'chai';
import * as sinon from 'sinon';
import { configureStore } from '@reduxjs/toolkit';

import * as cartApi from '../../api/cartApi';
import * as storage from '../../utils/localStorage';
import cartReducer, {
    CartItem,
    CartState,
    addToCart,
    removeFromCart,
    updateQuantity,
    applyDiscount,
    clearCart,
    clearError,
    fetchCart,
    addItemToCart,
    updateCartItem,
    removeCartItem,
    syncCart,
    selectCartItems,
    selectCartTotalAmount,
    selectCartTotalQuantity,
    selectCartLoading,
    selectCartError,
    selectCartItemById,
    calculateItemSubtotal,
    calculateTotals,
} from './cartSlice';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function makeItem(overrides: Partial<CartItem> = {}): CartItem {
    return {
        id: 'item-1',
        name: 'Test Item',
        price: 100,
        quantity: 1,
        discount: 0,
        ...overrides,
    };
}

function emptyState(): CartState {
    return {
        items: [],
        totalQuantity: 0,
        totalAmount: 0,
        loading: false,
        error: null,
    };
}

function stateWith(items: CartItem[]): CartState {
    const totals = calculateTotals(items);
    return {
        items,
        ...totals,
        loading: false,
        error: null,
    };
}

function createTestStore(preloadedCart?: Partial<CartState>) {
    return configureStore({
        reducer: { cart: cartReducer },
        preloadedState: preloadedCart ? { cart: { ...emptyState(), ...preloadedCart } as CartState } : undefined,
    });
}

// ---------------------------------------------------------------------------
// Mock localStorage globally (Node.js has no localStorage)
// ---------------------------------------------------------------------------

const localStorageMap: Record<string, string> = {};
const localStorageMock = {
    getItem: (key: string) => localStorageMap[key] ?? null,
    setItem: (key: string, value: string) => { localStorageMap[key] = value; },
    removeItem: (key: string) => { delete localStorageMap[key]; },
    clear: () => { Object.keys(localStorageMap).forEach(k => delete localStorageMap[k]); },
};
(global as any).localStorage = localStorageMock;

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('Cart State Management', () => {
    let sandbox: sinon.SinonSandbox;
    let saveStub: sinon.SinonStub;
    let loadStub: sinon.SinonStub;
    let clearStorageStub: sinon.SinonStub;

    beforeEach(() => {
        sandbox = sinon.createSandbox();
        // Stub localStorage utilities so slice calls don't interfere
        saveStub = sandbox.stub(storage, 'saveCartToStorage');
        loadStub = sandbox.stub(storage, 'loadCartFromStorage').returns(undefined);
        clearStorageStub = sandbox.stub(storage, 'clearCartStorage');
    });

    afterEach(() => {
        sandbox.restore();
        localStorageMock.clear();
    });

    // -----------------------------------------------------------------------
    // 1. Pure calculation functions
    // -----------------------------------------------------------------------
    describe('calculateItemSubtotal', () => {
        it('should compute price * quantity with no discount', () => {
            const item = makeItem({ price: 29.99, quantity: 3, discount: 0 });
            expect(calculateItemSubtotal(item)).to.equal(89.97);
        });

        it('should apply percentage discount', () => {
            const item = makeItem({ price: 200, quantity: 1, discount: 25 });
            // 200 * 1 * 0.75 = 150
            expect(calculateItemSubtotal(item)).to.equal(150);
        });

        it('should return 0 when discount is 100%', () => {
            const item = makeItem({ price: 50, quantity: 5, discount: 100 });
            expect(calculateItemSubtotal(item)).to.equal(0);
        });

        it('should return full price when discount is 0%', () => {
            const item = makeItem({ price: 10.5, quantity: 2, discount: 0 });
            expect(calculateItemSubtotal(item)).to.equal(21);
        });

        it('should handle fractional cent rounding', () => {
            // 33.33 * 3 * 0.9 = 89.991 → rounds to 89.99
            const item = makeItem({ price: 33.33, quantity: 3, discount: 10 });
            expect(calculateItemSubtotal(item)).to.equal(89.99);
        });

        it('should return 0 for quantity 0', () => {
            const item = makeItem({ price: 100, quantity: 0, discount: 0 });
            expect(calculateItemSubtotal(item)).to.equal(0);
        });
    });

    describe('calculateTotals', () => {
        it('should return zeros for empty array', () => {
            const totals = calculateTotals([]);
            expect(totals.totalQuantity).to.equal(0);
            expect(totals.totalAmount).to.equal(0);
        });

        it('should sum quantities and amounts across items', () => {
            const items = [
                makeItem({ id: 'a', price: 10, quantity: 2, discount: 0 }),  // 20
                makeItem({ id: 'b', price: 50, quantity: 1, discount: 10 }), // 45
            ];
            const totals = calculateTotals(items);
            expect(totals.totalQuantity).to.equal(3);
            expect(totals.totalAmount).to.equal(65);
        });

        it('should round total amount to 2 decimals', () => {
            const items = [
                makeItem({ id: 'a', price: 33.33, quantity: 1, discount: 0 }),
                makeItem({ id: 'b', price: 33.33, quantity: 1, discount: 0 }),
                makeItem({ id: 'c', price: 33.33, quantity: 1, discount: 0 }),
            ];
            // 33.33 * 3 = 99.99
            const totals = calculateTotals(items);
            expect(totals.totalAmount).to.equal(99.99);
        });
    });

    // -----------------------------------------------------------------------
    // 2. Synchronous reducers
    // -----------------------------------------------------------------------
    describe('addToCart reducer', () => {
        it('should add a new item to an empty cart', () => {
            const item = makeItem();
            const state = cartReducer(emptyState(), addToCart(item));
            expect(state.items).to.have.length(1);
            expect(state.items[0]).to.deep.equal(item);
            expect(state.totalQuantity).to.equal(1);
            expect(state.totalAmount).to.equal(100);
        });

        it('should increment quantity when adding existing item', () => {
            const initial = stateWith([makeItem({ quantity: 2 })]);
            const state = cartReducer(initial, addToCart(makeItem({ quantity: 3 })));
            expect(state.items).to.have.length(1);
            expect(state.items[0].quantity).to.equal(5);
            expect(state.totalQuantity).to.equal(5);
        });

        it('should add multiple distinct items', () => {
            let state = emptyState();
            state = cartReducer(state, addToCart(makeItem({ id: 'a', price: 10 })));
            state = cartReducer(state, addToCart(makeItem({ id: 'b', price: 20 })));
            expect(state.items).to.have.length(2);
            expect(state.totalAmount).to.equal(30);
        });

        it('should persist to localStorage after add', () => {
            cartReducer(emptyState(), addToCart(makeItem()));
            expect(saveStub.calledOnce).to.be.true;
        });
    });

    describe('removeFromCart reducer', () => {
        it('should remove an item by id', () => {
            const initial = stateWith([
                makeItem({ id: 'a', price: 10 }),
                makeItem({ id: 'b', price: 20 }),
            ]);
            const state = cartReducer(initial, removeFromCart('a'));
            expect(state.items).to.have.length(1);
            expect(state.items[0].id).to.equal('b');
            expect(state.totalAmount).to.equal(20);
        });

        it('should do nothing if id not found', () => {
            const initial = stateWith([makeItem({ id: 'a' })]);
            const state = cartReducer(initial, removeFromCart('nonexistent'));
            expect(state.items).to.have.length(1);
        });

        it('should result in empty cart when last item removed', () => {
            const initial = stateWith([makeItem({ id: 'a' })]);
            const state = cartReducer(initial, removeFromCart('a'));
            expect(state.items).to.have.length(0);
            expect(state.totalQuantity).to.equal(0);
            expect(state.totalAmount).to.equal(0);
        });

        it('should persist to localStorage after remove', () => {
            const initial = stateWith([makeItem()]);
            cartReducer(initial, removeFromCart('item-1'));
            expect(saveStub.called).to.be.true;
        });
    });

    describe('updateQuantity reducer', () => {
        it('should update an item quantity', () => {
            const initial = stateWith([makeItem({ id: 'a', price: 50, quantity: 1 })]);
            const state = cartReducer(initial, updateQuantity({ id: 'a', quantity: 5 }));
            expect(state.items[0].quantity).to.equal(5);
            expect(state.totalAmount).to.equal(250);
        });

        it('should remove item when quantity set to 0', () => {
            const initial = stateWith([makeItem({ id: 'a', quantity: 3 })]);
            const state = cartReducer(initial, updateQuantity({ id: 'a', quantity: 0 }));
            expect(state.items).to.have.length(0);
        });

        it('should remove item when quantity set to negative', () => {
            const initial = stateWith([makeItem({ id: 'a', quantity: 1 })]);
            const state = cartReducer(initial, updateQuantity({ id: 'a', quantity: -1 }));
            expect(state.items).to.have.length(0);
        });

        it('should do nothing if item not found', () => {
            const initial = stateWith([makeItem({ id: 'a', quantity: 2 })]);
            const state = cartReducer(initial, updateQuantity({ id: 'nonexistent', quantity: 10 }));
            expect(state.items[0].quantity).to.equal(2);
        });
    });

    describe('applyDiscount reducer', () => {
        it('should set discount on an item', () => {
            const initial = stateWith([makeItem({ id: 'a', price: 100, quantity: 1, discount: 0 })]);
            const state = cartReducer(initial, applyDiscount({ id: 'a', discount: 20 }));
            expect(state.items[0].discount).to.equal(20);
            expect(state.totalAmount).to.equal(80);
        });

        it('should clamp discount to 0 minimum', () => {
            const initial = stateWith([makeItem({ id: 'a' })]);
            const state = cartReducer(initial, applyDiscount({ id: 'a', discount: -10 }));
            expect(state.items[0].discount).to.equal(0);
        });

        it('should clamp discount to 100 maximum', () => {
            const initial = stateWith([makeItem({ id: 'a' })]);
            const state = cartReducer(initial, applyDiscount({ id: 'a', discount: 150 }));
            expect(state.items[0].discount).to.equal(100);
        });

        it('should not modify state if item not found', () => {
            const initial = stateWith([makeItem({ id: 'a', discount: 5 })]);
            const state = cartReducer(initial, applyDiscount({ id: 'missing', discount: 50 }));
            expect(state.items[0].discount).to.equal(5);
        });
    });

    describe('clearCart reducer', () => {
        it('should remove all items', () => {
            const initial = stateWith([
                makeItem({ id: 'a' }),
                makeItem({ id: 'b' }),
            ]);
            const state = cartReducer(initial, clearCart());
            expect(state.items).to.have.length(0);
            expect(state.totalQuantity).to.equal(0);
            expect(state.totalAmount).to.equal(0);
        });

        it('should clear localStorage', () => {
            const initial = stateWith([makeItem()]);
            cartReducer(initial, clearCart());
            expect(clearStorageStub.calledOnce).to.be.true;
        });

        it('should work on already-empty cart', () => {
            const state = cartReducer(emptyState(), clearCart());
            expect(state.items).to.have.length(0);
        });
    });

    describe('clearError reducer', () => {
        it('should clear the error field', () => {
            const initial: CartState = { ...emptyState(), error: 'something broke' };
            const state = cartReducer(initial, clearError());
            expect(state.error).to.be.null;
        });
    });

    // -----------------------------------------------------------------------
    // 3. Async thunks
    // -----------------------------------------------------------------------
    describe('fetchCart thunk', () => {
        let fetchCartStub: sinon.SinonStub;

        beforeEach(() => {
            fetchCartStub = sandbox.stub(cartApi, 'fetchCartApi');
        });

        it('should set loading then populate items on success', async () => {
            const items: CartItem[] = [
                makeItem({ id: 'srv-1', price: 42, quantity: 2 }),
            ];
            fetchCartStub.resolves({ items });

            const store = createTestStore();
            const promise = store.dispatch(fetchCart());

            // While pending
            expect(store.getState().cart.loading).to.be.true;

            await promise;

            const state = store.getState().cart;
            expect(state.loading).to.be.false;
            expect(state.items).to.deep.equal(items);
            expect(state.totalQuantity).to.equal(2);
            expect(state.totalAmount).to.equal(84);
            expect(state.error).to.be.null;
        });

        it('should set error on failure', async () => {
            fetchCartStub.rejects(new Error('Network error'));

            const store = createTestStore();
            await store.dispatch(fetchCart());

            const state = store.getState().cart;
            expect(state.loading).to.be.false;
            expect(state.error).to.equal('Network error');
            expect(state.items).to.have.length(0);
        });

        it('should save to localStorage on success', async () => {
            fetchCartStub.resolves({ items: [makeItem()] });
            const store = createTestStore();
            await store.dispatch(fetchCart());
            expect(saveStub.called).to.be.true;
        });
    });

    describe('addItemToCart thunk', () => {
        let addStub: sinon.SinonStub;

        beforeEach(() => {
            addStub = sandbox.stub(cartApi, 'addCartItemApi');
        });

        it('should add item returned by API', async () => {
            const serverItem = makeItem({ id: 'server-123', price: 75, quantity: 1 });
            addStub.resolves(serverItem);

            const store = createTestStore();
            await store.dispatch(addItemToCart({ name: 'Test', price: 75, quantity: 1, discount: 0 }));

            const state = store.getState().cart;
            expect(state.items).to.have.length(1);
            expect(state.items[0].id).to.equal('server-123');
            expect(state.totalAmount).to.equal(75);
        });

        it('should update existing item if API returns same id', async () => {
            const existing = makeItem({ id: 'x', quantity: 1 });
            const updated = makeItem({ id: 'x', quantity: 3 });
            addStub.resolves(updated);

            const store = createTestStore({ items: [existing], totalQuantity: 1, totalAmount: 100 });
            await store.dispatch(addItemToCart({ name: 'Test', price: 100, quantity: 2, discount: 0 }));

            const state = store.getState().cart;
            expect(state.items).to.have.length(1);
            expect(state.items[0].quantity).to.equal(3);
        });

        it('should set error on failure', async () => {
            addStub.rejects(new Error('Server error'));

            const store = createTestStore();
            await store.dispatch(addItemToCart({ name: 'X', price: 10, quantity: 1, discount: 0 }));

            expect(store.getState().cart.error).to.equal('Server error');
        });
    });

    describe('updateCartItem thunk', () => {
        let updateStub: sinon.SinonStub;

        beforeEach(() => {
            updateStub = sandbox.stub(cartApi, 'updateCartItemApi');
        });

        it('should update item with API response', async () => {
            const original = makeItem({ id: 'u1', price: 30, quantity: 1 });
            const updated = makeItem({ id: 'u1', price: 30, quantity: 5 });
            updateStub.resolves(updated);

            const store = createTestStore({ items: [original], totalQuantity: 1, totalAmount: 30 });
            await store.dispatch(updateCartItem({ id: 'u1', quantity: 5 }));

            const state = store.getState().cart;
            expect(state.items[0].quantity).to.equal(5);
            expect(state.totalAmount).to.equal(150);
        });

        it('should handle non-existent item gracefully', async () => {
            const serverItem = makeItem({ id: 'unknown' });
            updateStub.resolves(serverItem);

            const store = createTestStore({ items: [makeItem({ id: 'other' })] });
            await store.dispatch(updateCartItem({ id: 'unknown', quantity: 2 }));

            // Item not in state → nothing changes (findIndex returns -1)
            expect(store.getState().cart.items).to.have.length(1);
            expect(store.getState().cart.items[0].id).to.equal('other');
        });

        it('should set error on API failure', async () => {
            updateStub.rejects(new Error('Conflict'));

            const store = createTestStore({ items: [makeItem()] });
            await store.dispatch(updateCartItem({ id: 'item-1', quantity: 2 }));

            expect(store.getState().cart.error).to.equal('Conflict');
            expect(store.getState().cart.loading).to.be.false;
        });
    });

    describe('removeCartItem thunk', () => {
        let removeStub: sinon.SinonStub;

        beforeEach(() => {
            removeStub = sandbox.stub(cartApi, 'removeCartItemApi');
        });

        it('should remove item after successful API call', async () => {
            removeStub.resolves();
            const items = [makeItem({ id: 'r1' }), makeItem({ id: 'r2', price: 50 })];

            const store = createTestStore(stateWith(items));
            await store.dispatch(removeCartItem('r1'));

            const state = store.getState().cart;
            expect(state.items).to.have.length(1);
            expect(state.items[0].id).to.equal('r2');
        });

        it('should keep item if API call fails', async () => {
            removeStub.rejects(new Error('Delete failed'));
            const store = createTestStore(stateWith([makeItem({ id: 'keep-me' })]));
            await store.dispatch(removeCartItem('keep-me'));

            expect(store.getState().cart.items).to.have.length(1);
            expect(store.getState().cart.error).to.equal('Delete failed');
        });
    });

    describe('syncCart thunk', () => {
        let syncStub: sinon.SinonStub;

        beforeEach(() => {
            syncStub = sandbox.stub(cartApi, 'syncCartApi');
        });

        it('should replace items with server response', async () => {
            const localItems = [makeItem({ id: 'local-1', price: 10 })];
            const serverItems = [
                makeItem({ id: 'srv-1', price: 20, quantity: 2 }),
                makeItem({ id: 'srv-2', price: 30, quantity: 1 }),
            ];
            syncStub.resolves({ items: serverItems });

            const store = createTestStore(stateWith(localItems));
            await store.dispatch(syncCart());

            const state = store.getState().cart;
            expect(state.items).to.deep.equal(serverItems);
            expect(state.totalQuantity).to.equal(3);
            expect(state.totalAmount).to.equal(70);
        });

        it('should send current items to API', async () => {
            const localItems = [makeItem({ id: 'x', price: 5 })];
            syncStub.resolves({ items: localItems });

            const store = createTestStore(stateWith(localItems));
            await store.dispatch(syncCart());

            expect(syncStub.calledOnce).to.be.true;
            const sentItems = syncStub.firstCall.args[0];
            expect(sentItems).to.deep.equal(localItems);
        });

        it('should set error on failure', async () => {
            syncStub.rejects(new Error('Sync failed'));
            const store = createTestStore();
            await store.dispatch(syncCart());
            expect(store.getState().cart.error).to.equal('Sync failed');
        });
    });

    // -----------------------------------------------------------------------
    // 4. localStorage integration
    // -----------------------------------------------------------------------
    describe('localStorage integration', () => {
        it('saveCartToStorage should call localStorage.setItem', () => {
            sandbox.restore(); // remove stubs for this block
            const spy = sandbox.spy(localStorageMock, 'setItem');
            const state = stateWith([makeItem()]);
            storage.saveCartToStorage(state);
            expect(spy.calledOnce).to.be.true;
            expect(spy.firstCall.args[0]).to.equal('redux_cart');
            const parsed = JSON.parse(spy.firstCall.args[1]);
            expect(parsed.items).to.have.length(1);
        });

        it('loadCartFromStorage should return parsed state', () => {
            sandbox.restore();
            const state = stateWith([makeItem({ id: 'ls-1', price: 42 })]);
            localStorageMock.setItem('redux_cart', JSON.stringify(state));
            const loaded = storage.loadCartFromStorage();
            expect(loaded).to.deep.equal(state);
        });

        it('loadCartFromStorage should return undefined for missing key', () => {
            sandbox.restore();
            localStorageMock.clear();
            const loaded = storage.loadCartFromStorage();
            expect(loaded).to.be.undefined;
        });

        it('loadCartFromStorage should return undefined for malformed JSON', () => {
            sandbox.restore();
            localStorageMock.setItem('redux_cart', 'not-json!!!');
            const loaded = storage.loadCartFromStorage();
            expect(loaded).to.be.undefined;
        });

        it('clearCartStorage should remove the key', () => {
            sandbox.restore();
            localStorageMock.setItem('redux_cart', '{}');
            storage.clearCartStorage();
            expect(localStorageMock.getItem('redux_cart')).to.be.null;
        });

        it('reducers should trigger saveCartToStorage', () => {
            const store = createTestStore();
            store.dispatch(addToCart(makeItem()));
            expect(saveStub.called).to.be.true;
        });

        it('clearCart reducer should trigger clearCartStorage', () => {
            const store = createTestStore(stateWith([makeItem()]));
            store.dispatch(clearCart());
            expect(clearStorageStub.calledOnce).to.be.true;
        });
    });

    // -----------------------------------------------------------------------
    // 5. Selectors
    // -----------------------------------------------------------------------
    describe('selectors', () => {
        const items = [
            makeItem({ id: 's1', price: 10, quantity: 2, discount: 0 }),
            makeItem({ id: 's2', price: 50, quantity: 1, discount: 20 }),
        ];
        const rootState = {
            cart: {
                ...stateWith(items),
                loading: true,
                error: 'oops',
            },
        };

        it('selectCartItems returns items array', () => {
            expect(selectCartItems(rootState)).to.equal(rootState.cart.items);
        });

        it('selectCartTotalAmount returns totalAmount', () => {
            // 10*2 + 50*1*0.8 = 20 + 40 = 60
            expect(selectCartTotalAmount(rootState)).to.equal(60);
        });

        it('selectCartTotalQuantity returns totalQuantity', () => {
            expect(selectCartTotalQuantity(rootState)).to.equal(3);
        });

        it('selectCartLoading returns loading flag', () => {
            expect(selectCartLoading(rootState)).to.be.true;
        });

        it('selectCartError returns error string', () => {
            expect(selectCartError(rootState)).to.equal('oops');
        });

        it('selectCartItemById returns matching item', () => {
            const selector = selectCartItemById('s2');
            expect(selector(rootState)!.id).to.equal('s2');
        });

        it('selectCartItemById returns undefined for missing id', () => {
            const selector = selectCartItemById('nonexistent');
            expect(selector(rootState)).to.be.undefined;
        });
    });

    // -----------------------------------------------------------------------
    // 6. Integration / scenario tests
    // -----------------------------------------------------------------------
    describe('integration scenarios', () => {
        let fetchCartStub: sinon.SinonStub;
        let addStub: sinon.SinonStub;
        let removeStub: sinon.SinonStub;

        beforeEach(() => {
            fetchCartStub = sandbox.stub(cartApi, 'fetchCartApi');
            addStub = sandbox.stub(cartApi, 'addCartItemApi');
            removeStub = sandbox.stub(cartApi, 'removeCartItemApi');
        });

        it('full shopping flow: add items, update quantity, apply discount, remove, clear', () => {
            const store = createTestStore();

            // Add two items
            store.dispatch(addToCart(makeItem({ id: 'p1', name: 'Shirt', price: 39.99, quantity: 1, discount: 0 })));
            store.dispatch(addToCart(makeItem({ id: 'p2', name: 'Pants', price: 59.99, quantity: 2, discount: 0 })));

            let state = store.getState().cart;
            expect(state.items).to.have.length(2);
            expect(state.totalQuantity).to.equal(3);
            expect(state.totalAmount).to.equal(159.97); // 39.99 + 119.98

            // Update quantity
            store.dispatch(updateQuantity({ id: 'p1', quantity: 3 }));
            state = store.getState().cart;
            expect(state.totalAmount).to.equal(239.95); // 119.97 + 119.98

            // Apply discount
            store.dispatch(applyDiscount({ id: 'p2', discount: 50 }));
            state = store.getState().cart;
            // 119.97 + (59.99 * 2 * 0.5 = 59.99) = 179.96
            expect(state.totalAmount).to.equal(179.96);

            // Remove one item
            store.dispatch(removeFromCart('p1'));
            state = store.getState().cart;
            expect(state.items).to.have.length(1);
            expect(state.totalAmount).to.equal(59.99);

            // Clear cart
            store.dispatch(clearCart());
            state = store.getState().cart;
            expect(state.items).to.have.length(0);
            expect(state.totalAmount).to.equal(0);
        });

        it('fetch from server then add locally', async () => {
            const serverItems = [makeItem({ id: 'srv', price: 25, quantity: 1 })];
            fetchCartStub.resolves({ items: serverItems });

            const store = createTestStore();
            await store.dispatch(fetchCart());
            store.dispatch(addToCart(makeItem({ id: 'local', price: 15, quantity: 2 })));

            const state = store.getState().cart;
            expect(state.items).to.have.length(2);
            expect(state.totalQuantity).to.equal(3);
            expect(state.totalAmount).to.equal(55); // 25 + 30
        });

        it('API add followed by API remove', async () => {
            addStub.resolves(makeItem({ id: 'api-1', price: 100, quantity: 1 }));
            removeStub.resolves();

            const store = createTestStore();
            await store.dispatch(addItemToCart({ name: 'A', price: 100, quantity: 1, discount: 0 }));
            expect(store.getState().cart.items).to.have.length(1);

            await store.dispatch(removeCartItem('api-1'));
            expect(store.getState().cart.items).to.have.length(0);
            expect(store.getState().cart.totalAmount).to.equal(0);
        });

        it('adding same item twice via reducer increments quantity', () => {
            const store = createTestStore();
            store.dispatch(addToCart(makeItem({ id: 'dup', price: 10, quantity: 1 })));
            store.dispatch(addToCart(makeItem({ id: 'dup', price: 10, quantity: 4 })));

            const state = store.getState().cart;
            expect(state.items).to.have.length(1);
            expect(state.items[0].quantity).to.equal(5);
            expect(state.totalAmount).to.equal(50);
        });

        it('error state can be cleared and new operations proceed', async () => {
            fetchCartStub.rejects(new Error('Timeout'));
            const store = createTestStore();

            await store.dispatch(fetchCart());
            expect(store.getState().cart.error).to.equal('Timeout');

            store.dispatch(clearError());
            expect(store.getState().cart.error).to.be.null;

            // Subsequent local operation succeeds
            store.dispatch(addToCart(makeItem({ id: 'ok', price: 5 })));
            expect(store.getState().cart.items).to.have.length(1);
        });

        it('concurrent thunks set loading flag correctly', async () => {
            fetchCartStub.resolves({ items: [] });
            const store = createTestStore();

            const p1 = store.dispatch(fetchCart());
            expect(store.getState().cart.loading).to.be.true;
            await p1;
            expect(store.getState().cart.loading).to.be.false;
        });
    });

    // -----------------------------------------------------------------------
    // 7. Edge cases
    // -----------------------------------------------------------------------
    describe('edge cases', () => {
        it('handles item with very large quantity', () => {
            const item = makeItem({ price: 0.01, quantity: 1_000_000 });
            const state = cartReducer(emptyState(), addToCart(item));
            expect(state.totalAmount).to.equal(10000);
        });

        it('handles item with 0 price', () => {
            const item = makeItem({ price: 0, quantity: 5 });
            const state = cartReducer(emptyState(), addToCart(item));
            expect(state.totalAmount).to.equal(0);
        });

        it('multiple rapid addToCart calls produce correct totals', () => {
            let state = emptyState();
            for (let i = 0; i < 100; i++) {
                state = cartReducer(state, addToCart(makeItem({ id: `item-${i}`, price: 1, quantity: 1, discount: 0 })));
            }
            expect(state.items).to.have.length(100);
            expect(state.totalQuantity).to.equal(100);
            expect(state.totalAmount).to.equal(100);
        });

        it('discount boundary: exactly 0 and exactly 100', () => {
            const zero = makeItem({ price: 100, quantity: 1, discount: 0 });
            const full = makeItem({ price: 100, quantity: 1, discount: 100 });
            expect(calculateItemSubtotal(zero)).to.equal(100);
            expect(calculateItemSubtotal(full)).to.equal(0);
        });
    });
});
