const API_BASE = '/api/cart';

export interface ApiCartItem {
    id: string;
    name: string;
    price: number;
    quantity: number;
    discount: number;
}

export interface CartResponse {
    items: ApiCartItem[];
}

async function handleResponse<T>(response: Response): Promise<T> {
    if (!response.ok) {
        const message = await response.text().catch(() => response.statusText);
        throw new Error(message || `Request failed with status ${response.status}`);
    }
    return response.json() as Promise<T>;
}

export async function fetchCartApi(): Promise<CartResponse> {
    const response = await fetch(API_BASE);
    return handleResponse<CartResponse>(response);
}

export async function addCartItemApi(item: Omit<ApiCartItem, 'id'>): Promise<ApiCartItem> {
    const response = await fetch(`${API_BASE}/items`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(item),
    });
    return handleResponse<ApiCartItem>(response);
}

export async function updateCartItemApi(id: string, updates: Partial<Pick<ApiCartItem, 'quantity' | 'discount'>>): Promise<ApiCartItem> {
    const response = await fetch(`${API_BASE}/items/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updates),
    });
    return handleResponse<ApiCartItem>(response);
}

export async function removeCartItemApi(id: string): Promise<void> {
    const response = await fetch(`${API_BASE}/items/${id}`, {
        method: 'DELETE',
    });
    if (!response.ok) {
        const message = await response.text().catch(() => response.statusText);
        throw new Error(message || `Request failed with status ${response.status}`);
    }
}

export async function syncCartApi(items: ApiCartItem[]): Promise<CartResponse> {
    const response = await fetch(API_BASE, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items }),
    });
    return handleResponse<CartResponse>(response);
}
