import { expect } from 'chai';
import { createSandbox, type SinonStub, type SinonSandbox } from 'sinon';
import {
    fetchCartApi,
    addItemApi,
    updateItemQuantityApi,
    removeItemApi,
    applyDiscountCodeApi,
    clearCartApi,
} from './cartApi';

describe('cartApi', () => {
    let sandbox: SinonSandbox;
    let fetchStub: SinonStub;

    beforeEach(() => {
        sandbox = createSandbox();
        // Ensure global.fetch exists before stubbing
        (global as any).fetch = (global as any).fetch || (() => Promise.resolve({ ok: true, json: () => Promise.resolve({}) }));
        fetchStub = sandbox.stub(global as any, 'fetch');
    });

    afterEach(() => {
        sandbox.restore();
    });

    /** Helper to create a mock Response */
    function mockResponse(body: any, ok = true, statusText = 'OK') {
        return {
            ok,
            statusText,
            json: () => Promise.resolve(body),
        };
    }

    // ── fetchCartApi ─────────────────────────────

    describe('fetchCartApi', () => {
        it('should call fetch with correct URL', async () => {
            fetchStub.resolves(mockResponse({ items: [] }));
            await fetchCartApi();
            expect(fetchStub.firstCall.args[0]).to.equal('/api/cart');
        });

        it('should return parsed JSON on success', async () => {
            const data = { items: [{ id: 'p1', name: 'X', price: 100, quantity: 1 }] };
            fetchStub.resolves(mockResponse(data));
            const result = await fetchCartApi();
            expect(result).to.deep.equal(data);
        });

        it('should throw on non-ok response', async () => {
            fetchStub.resolves(mockResponse(null, false, 'Not Found'));
            try {
                await fetchCartApi();
                expect.fail('should have thrown');
            } catch (e: any) {
                expect(e.message).to.include('Failed to fetch cart');
                expect(e.message).to.include('Not Found');
            }
        });
    });

    // ── addItemApi ───────────────────────────────

    describe('addItemApi', () => {
        it('should POST to /api/cart/items', async () => {
            fetchStub.resolves(mockResponse({ items: [] }));
            const item = { id: 'p1', name: 'Widget', price: 300, quantity: 1 };
            await addItemApi(item);

            const [url, init] = fetchStub.firstCall.args;
            expect(url).to.equal('/api/cart/items');
            expect(init.method).to.equal('POST');
            expect(init.headers['Content-Type']).to.equal('application/json');
            expect(JSON.parse(init.body)).to.deep.equal(item);
        });

        it('should throw on failure', async () => {
            fetchStub.resolves(mockResponse(null, false, 'Bad Request'));
            try {
                await addItemApi({ id: 'p1', name: 'X', price: 1, quantity: 1 });
                expect.fail('should have thrown');
            } catch (e: any) {
                expect(e.message).to.include('Failed to add item');
            }
        });
    });

    // ── updateItemQuantityApi ────────────────────

    describe('updateItemQuantityApi', () => {
        it('should PATCH to /api/cart/items/:id', async () => {
            fetchStub.resolves(mockResponse({ items: [] }));
            await updateItemQuantityApi('p1', 5);

            const [url, init] = fetchStub.firstCall.args;
            expect(url).to.equal('/api/cart/items/p1');
            expect(init.method).to.equal('PATCH');
            expect(JSON.parse(init.body)).to.deep.equal({ quantity: 5 });
        });

        it('should throw on failure', async () => {
            fetchStub.resolves(mockResponse(null, false, 'Internal Server Error'));
            try {
                await updateItemQuantityApi('p1', 5);
                expect.fail('should have thrown');
            } catch (e: any) {
                expect(e.message).to.include('Failed to update item quantity');
            }
        });
    });

    // ── removeItemApi ────────────────────────────

    describe('removeItemApi', () => {
        it('should DELETE to /api/cart/items/:id', async () => {
            fetchStub.resolves(mockResponse({ items: [] }));
            await removeItemApi('p1');

            const [url, init] = fetchStub.firstCall.args;
            expect(url).to.equal('/api/cart/items/p1');
            expect(init.method).to.equal('DELETE');
        });

        it('should throw on failure', async () => {
            fetchStub.resolves(mockResponse(null, false, 'Server Error'));
            try {
                await removeItemApi('p1');
                expect.fail('should have thrown');
            } catch (e: any) {
                expect(e.message).to.include('Failed to remove item');
            }
        });
    });

    // ── applyDiscountCodeApi ─────────────────────

    describe('applyDiscountCodeApi', () => {
        it('should POST to /api/cart/discount', async () => {
            fetchStub.resolves(mockResponse({ discountCode: 'SAVE10', discountPercent: 10 }));
            await applyDiscountCodeApi('SAVE10');

            const [url, init] = fetchStub.firstCall.args;
            expect(url).to.equal('/api/cart/discount');
            expect(init.method).to.equal('POST');
            expect(JSON.parse(init.body)).to.deep.equal({ code: 'SAVE10' });
        });

        it('should return discount details', async () => {
            fetchStub.resolves(mockResponse({ discountCode: 'HALF', discountPercent: 50 }));
            const result = await applyDiscountCodeApi('HALF');
            expect(result.discountCode).to.equal('HALF');
            expect(result.discountPercent).to.equal(50);
        });

        it('should throw on invalid code', async () => {
            fetchStub.resolves(mockResponse(null, false, 'Bad Request'));
            try {
                await applyDiscountCodeApi('BOGUS');
                expect.fail('should have thrown');
            } catch (e: any) {
                expect(e.message).to.include('Invalid discount code');
            }
        });
    });

    // ── clearCartApi ─────────────────────────────

    describe('clearCartApi', () => {
        it('should DELETE to /api/cart', async () => {
            fetchStub.resolves(mockResponse(null));
            await clearCartApi();

            const [url, init] = fetchStub.firstCall.args;
            expect(url).to.equal('/api/cart');
            expect(init.method).to.equal('DELETE');
        });

        it('should throw on failure', async () => {
            fetchStub.resolves(mockResponse(null, false, 'Server Error'));
            try {
                await clearCartApi();
                expect.fail('should have thrown');
            } catch (e: any) {
                expect(e.message).to.include('Failed to clear cart');
            }
        });
    });
});
