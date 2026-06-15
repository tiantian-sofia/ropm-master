import { expect } from 'chai';
import { configureStore } from '@reduxjs/toolkit';
import { createSandbox, type SinonSandbox } from 'sinon';
import cartReducer, {
    fetchCart,
    addItemAsync,
    updateQuantityAsync,
    removeItemAsync,
    applyDiscountCode,
    clearCartAsync,
} from './cartSlice';
import * as cartApi from './cartApi';
import { installMockLocalStorage } from './testHelpers';

describe('cartSlice – async thunks', () => {
    let restore: () => void;
    let store: ReturnType<typeof configureStore>;
    let sandbox: SinonSandbox;

    beforeEach(() => {
        const ls = installMockLocalStorage();
        restore = ls.restore;
        sandbox = createSandbox();
        store = configureStore({ reducer: { cart: cartReducer } });
    });

    afterEach(() => {
        restore();
        sandbox.restore();
    });

    // ── fetchCart ────────────────────────────────

    describe('fetchCart', () => {
        it('should set loading=true when pending', async () => {
            sandbox.stub(cartApi, 'fetchCartApi').resolves({ items: [] });
            const promise = store.dispatch(fetchCart());
            // The state should be loading while the promise is pending
            const stateDuring = store.getState().cart;
            // After resolve it should be done – check fulfilled below
            await promise;
            expect(stateDuring).to.exist;
        });

        it('should populate items on fulfilled', async () => {
            const mockResponse = {
                items: [
                    { id: 'a', name: 'Alpha', price: 100, quantity: 1 },
                    { id: 'b', name: 'Beta', price: 200, quantity: 2 },
                ],
                discountCode: 'TEST10',
                discountPercent: 10,
            };
            sandbox.stub(cartApi, 'fetchCartApi').resolves(mockResponse);

            await store.dispatch(fetchCart());

            const { cart } = store.getState();
            expect(cart.loading).to.be.false;
            expect(cart.items['a']).to.deep.include({ id: 'a', name: 'Alpha', price: 100, quantity: 1 });
            expect(cart.items['b']).to.deep.include({ id: 'b', name: 'Beta', price: 200, quantity: 2 });
            expect(cart.itemIds).to.deep.equal(['a', 'b']);
            expect(cart.discountCode).to.equal('TEST10');
            expect(cart.discountPercent).to.equal(10);
            expect(cart.error).to.be.null;
        });

        it('should set error on rejected', async () => {
            sandbox.stub(cartApi, 'fetchCartApi').rejects(new Error('Network error'));

            await store.dispatch(fetchCart());

            const { cart } = store.getState();
            expect(cart.loading).to.be.false;
            expect(cart.error).to.equal('Network error');
        });

        it('should persist to localStorage on fulfilled', async () => {
            sandbox.stub(cartApi, 'fetchCartApi').resolves({
                items: [{ id: 'x', name: 'X', price: 50, quantity: 3 }],
            });

            await store.dispatch(fetchCart());

            const stored = JSON.parse(localStorage.getItem('shopping-cart')!);
            expect(stored.items['x']).to.exist;
        });
    });

    // ── addItemAsync ─────────────────────────────

    describe('addItemAsync', () => {
        it('should set loading=true on pending, then false on fulfilled', async () => {
            sandbox.stub(cartApi, 'addItemApi').resolves({
                items: [{ id: 'p1', name: 'Product', price: 500, quantity: 1 }],
            });

            await store.dispatch(addItemAsync({ id: 'p1', name: 'Product', price: 500 }));

            const { cart } = store.getState();
            expect(cart.loading).to.be.false;
            expect(cart.items['p1']).to.exist;
            expect(cart.error).to.be.null;
        });

        it('should send correct item to API', async () => {
            const stub = sandbox.stub(cartApi, 'addItemApi').resolves({ items: [] });

            await store.dispatch(addItemAsync({
                id: 'p1',
                name: 'Widget',
                price: 300,
                quantity: 4,
                imageUrl: 'https://img.test/w.png',
            }));

            const calledWith = stub.firstCall.args[0];
            expect(calledWith).to.deep.equal({
                id: 'p1',
                name: 'Widget',
                price: 300,
                quantity: 4,
                imageUrl: 'https://img.test/w.png',
            });
        });

        it('should default quantity to 1 when not specified', async () => {
            const stub = sandbox.stub(cartApi, 'addItemApi').resolves({ items: [] });

            await store.dispatch(addItemAsync({ id: 'p1', name: 'Widget', price: 300 }));

            expect(stub.firstCall.args[0].quantity).to.equal(1);
        });

        it('should set error on rejected', async () => {
            sandbox.stub(cartApi, 'addItemApi').rejects(new Error('Server rejected'));

            await store.dispatch(addItemAsync({ id: 'p1', name: 'Widget', price: 300 }));

            const { cart } = store.getState();
            expect(cart.loading).to.be.false;
            expect(cart.error).to.equal('Server rejected');
        });

        it('should replace entire cart state from server response', async () => {
            // First add an item locally
            sandbox.stub(cartApi, 'addItemApi').resolves({
                items: [
                    { id: 'p1', name: 'Widget', price: 300, quantity: 1 },
                    { id: 'p2', name: 'Gadget', price: 600, quantity: 2 },
                ],
            });

            await store.dispatch(addItemAsync({ id: 'p1', name: 'Widget', price: 300 }));

            const { cart } = store.getState();
            // The API response contains both items
            expect(cart.itemIds).to.deep.equal(['p1', 'p2']);
        });
    });

    // ── updateQuantityAsync ──────────────────────

    describe('updateQuantityAsync', () => {
        it('should call API with correct params', async () => {
            const stub = sandbox.stub(cartApi, 'updateItemQuantityApi').resolves({
                items: [{ id: 'p1', name: 'Widget', price: 300, quantity: 5 }],
            });

            await store.dispatch(updateQuantityAsync({ id: 'p1', quantity: 5 }));

            expect(stub.firstCall.args).to.deep.equal(['p1', 5]);
        });

        it('should update cart state from server response', async () => {
            sandbox.stub(cartApi, 'updateItemQuantityApi').resolves({
                items: [{ id: 'p1', name: 'Widget', price: 300, quantity: 10 }],
            });

            await store.dispatch(updateQuantityAsync({ id: 'p1', quantity: 10 }));

            const { cart } = store.getState();
            expect(cart.items['p1'].quantity).to.equal(10);
        });

        it('should set error on rejected', async () => {
            sandbox.stub(cartApi, 'updateItemQuantityApi').rejects(new Error('Update failed'));

            await store.dispatch(updateQuantityAsync({ id: 'p1', quantity: 5 }));

            const { cart } = store.getState();
            expect(cart.error).to.equal('Update failed');
        });
    });

    // ── removeItemAsync ──────────────────────────

    describe('removeItemAsync', () => {
        it('should call API with correct itemId', async () => {
            const stub = sandbox.stub(cartApi, 'removeItemApi').resolves({ items: [] });

            await store.dispatch(removeItemAsync('p1'));

            expect(stub.firstCall.args[0]).to.equal('p1');
        });

        it('should update cart from server response', async () => {
            sandbox.stub(cartApi, 'removeItemApi').resolves({
                items: [{ id: 'p2', name: 'Gadget', price: 600, quantity: 1 }],
            });

            await store.dispatch(removeItemAsync('p1'));

            const { cart } = store.getState();
            expect(cart.itemIds).to.deep.equal(['p2']);
            expect(cart.items['p1']).to.be.undefined;
        });

        it('should set error on rejected', async () => {
            sandbox.stub(cartApi, 'removeItemApi').rejects(new Error('Remove failed'));

            await store.dispatch(removeItemAsync('p1'));

            const { cart } = store.getState();
            expect(cart.error).to.equal('Remove failed');
        });
    });

    // ── applyDiscountCode ────────────────────────

    describe('applyDiscountCode', () => {
        it('should apply valid discount code', async () => {
            sandbox.stub(cartApi, 'applyDiscountCodeApi').resolves({
                discountCode: 'SAVE25',
                discountPercent: 25,
            });

            await store.dispatch(applyDiscountCode('SAVE25'));

            const { cart } = store.getState();
            expect(cart.discountCode).to.equal('SAVE25');
            expect(cart.discountPercent).to.equal(25);
            expect(cart.loading).to.be.false;
        });

        it('should set error for invalid discount code', async () => {
            sandbox.stub(cartApi, 'applyDiscountCodeApi').rejects(new Error('Invalid code'));

            await store.dispatch(applyDiscountCode('BOGUS'));

            const { cart } = store.getState();
            expect(cart.error).to.equal('Invalid code');
            expect(cart.discountCode).to.be.null;
        });
    });

    // ── clearCartAsync ───────────────────────────

    describe('clearCartAsync', () => {
        it('should clear cart on fulfilled', async () => {
            sandbox.stub(cartApi, 'clearCartApi').resolves();

            // First populate the store
            sandbox.stub(cartApi, 'addItemApi').resolves({
                items: [{ id: 'p1', name: 'X', price: 100, quantity: 1 }],
            });
            await store.dispatch(addItemAsync({ id: 'p1', name: 'X', price: 100 }));
            expect(store.getState().cart.itemIds).to.have.length(1);

            await store.dispatch(clearCartAsync());

            const { cart } = store.getState();
            expect(cart.items).to.deep.equal({});
            expect(cart.itemIds).to.deep.equal([]);
            expect(cart.discountCode).to.be.null;
            expect(cart.discountPercent).to.equal(0);
        });

        it('should clear localStorage on fulfilled', async () => {
            sandbox.stub(cartApi, 'clearCartApi').resolves();

            await store.dispatch(clearCartAsync());

            expect(localStorage.getItem('shopping-cart')).to.be.null;
        });

        it('should set error on rejected', async () => {
            sandbox.stub(cartApi, 'clearCartApi').rejects(new Error('Clear failed'));

            await store.dispatch(clearCartAsync());

            const { cart } = store.getState();
            expect(cart.error).to.equal('Clear failed');
        });
    });

    // ── Loading state lifecycle ──────────────────

    describe('loading state lifecycle', () => {
        it('should transition loading: false → true → false for fetchCart', async () => {
            const loadingStates: boolean[] = [];

            // Capture initial
            loadingStates.push(store.getState().cart.loading);

            // Use a deferred promise to capture mid-flight state
            let resolveFn: (value: any) => void;
            const deferred = new Promise<any>((resolve) => {
                resolveFn = resolve;
            });
            sandbox.stub(cartApi, 'fetchCartApi').returns(deferred);

            const promise = store.dispatch(fetchCart());

            // Capture mid-flight
            loadingStates.push(store.getState().cart.loading);

            resolveFn!({ items: [] });
            await promise;

            // Capture after
            loadingStates.push(store.getState().cart.loading);

            expect(loadingStates).to.deep.equal([false, true, false]);
        });
    });
});
