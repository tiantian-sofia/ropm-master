import { expect } from 'chai';
import {
    saveCartToLocalStorage,
    loadCartFromLocalStorage,
    clearCartLocalStorage,
} from './cartLocalStorage';
import type { CartState } from './types';
import { installMockLocalStorage, emptyCartState } from './testHelpers';

describe('cartLocalStorage', () => {
    let restore: () => void;

    beforeEach(() => {
        const ls = installMockLocalStorage();
        restore = ls.restore;
    });

    afterEach(() => restore());

    // ── saveCartToLocalStorage ───────────────────

    describe('saveCartToLocalStorage', () => {
        it('should save items, itemIds, discountCode, and discountPercent', () => {
            const state: CartState = {
                items: {
                    'p1': { id: 'p1', name: 'Apple', price: 150, quantity: 2 },
                },
                itemIds: ['p1'],
                loading: false,
                error: null,
                discountCode: 'SAVE10',
                discountPercent: 10,
            };

            saveCartToLocalStorage(state);

            const stored = JSON.parse(localStorage.getItem('shopping-cart')!);
            expect(stored.items).to.deep.equal(state.items);
            expect(stored.itemIds).to.deep.equal(['p1']);
            expect(stored.discountCode).to.equal('SAVE10');
            expect(stored.discountPercent).to.equal(10);
        });

        it('should NOT persist loading and error fields', () => {
            const state: CartState = {
                ...emptyCartState(),
                loading: true,
                error: 'should not persist',
            };

            saveCartToLocalStorage(state);

            const stored = JSON.parse(localStorage.getItem('shopping-cart')!);
            expect(stored.loading).to.be.undefined;
            expect(stored.error).to.be.undefined;
        });

        it('should overwrite previous data', () => {
            const state1: CartState = {
                ...emptyCartState(),
                items: { 'p1': { id: 'p1', name: 'Apple', price: 150, quantity: 1 } },
                itemIds: ['p1'],
            };
            const state2: CartState = {
                ...emptyCartState(),
                items: { 'p2': { id: 'p2', name: 'Banana', price: 80, quantity: 3 } },
                itemIds: ['p2'],
            };

            saveCartToLocalStorage(state1);
            saveCartToLocalStorage(state2);

            const stored = JSON.parse(localStorage.getItem('shopping-cart')!);
            expect(stored.items['p1']).to.be.undefined;
            expect(stored.items['p2']).to.exist;
        });

        it('should handle empty cart', () => {
            saveCartToLocalStorage(emptyCartState() as CartState);

            const stored = JSON.parse(localStorage.getItem('shopping-cart')!);
            expect(stored.items).to.deep.equal({});
            expect(stored.itemIds).to.deep.equal([]);
        });

        it('should not throw if localStorage.setItem fails', () => {
            // Override setItem to throw
            const origSet = localStorage.setItem;
            (localStorage as any).setItem = () => { throw new Error('QuotaExceeded'); };

            expect(() => saveCartToLocalStorage(emptyCartState() as CartState)).to.not.throw();

            (localStorage as any).setItem = origSet;
        });
    });

    // ── loadCartFromLocalStorage ─────────────────

    describe('loadCartFromLocalStorage', () => {
        it('should return null when nothing is stored', () => {
            const result = loadCartFromLocalStorage();
            expect(result).to.be.null;
        });

        it('should load previously saved cart data', () => {
            const state: CartState = {
                items: { 'p1': { id: 'p1', name: 'Apple', price: 150, quantity: 2 } },
                itemIds: ['p1'],
                loading: false,
                error: null,
                discountCode: 'WELCOME',
                discountPercent: 5,
            };
            saveCartToLocalStorage(state);

            const loaded = loadCartFromLocalStorage();
            expect(loaded).to.not.be.null;
            expect(loaded!.items).to.deep.equal(state.items);
            expect(loaded!.itemIds).to.deep.equal(['p1']);
            expect(loaded!.discountCode).to.equal('WELCOME');
            expect(loaded!.discountPercent).to.equal(5);
        });

        it('should return null for corrupted JSON', () => {
            localStorage.setItem('shopping-cart', '{invalid json!!!');
            const result = loadCartFromLocalStorage();
            expect(result).to.be.null;
        });

        it('should provide defaults for missing fields', () => {
            localStorage.setItem('shopping-cart', JSON.stringify({}));
            const result = loadCartFromLocalStorage();
            expect(result).to.not.be.null;
            expect(result!.items).to.deep.equal({});
            expect(result!.itemIds).to.deep.equal([]);
            expect(result!.discountCode).to.be.null;
            expect(result!.discountPercent).to.equal(0);
        });

        it('should not throw if localStorage.getItem fails', () => {
            const origGet = localStorage.getItem;
            (localStorage as any).getItem = () => { throw new Error('SecurityError'); };

            expect(() => loadCartFromLocalStorage()).to.not.throw();
            const result = loadCartFromLocalStorage();
            expect(result).to.be.null;

            (localStorage as any).getItem = origGet;
        });
    });

    // ── clearCartLocalStorage ────────────────────

    describe('clearCartLocalStorage', () => {
        it('should remove the shopping-cart key', () => {
            localStorage.setItem('shopping-cart', '{"items":{}}');
            clearCartLocalStorage();
            expect(localStorage.getItem('shopping-cart')).to.be.null;
        });

        it('should not throw if key does not exist', () => {
            expect(() => clearCartLocalStorage()).to.not.throw();
        });

        it('should not throw if localStorage.removeItem fails', () => {
            const origRemove = localStorage.removeItem;
            (localStorage as any).removeItem = () => { throw new Error('SecurityError'); };

            expect(() => clearCartLocalStorage()).to.not.throw();

            (localStorage as any).removeItem = origRemove;
        });
    });
});
