/**
 * Minimal ambient declarations for browser globals used by the cart module.
 * This allows the cart code to compile under the Node.js tsconfig without
 * pulling in the full `dom` lib (which conflicts with @types/node).
 */

// Minimal fetch subset
declare function fetch(input: string, init?: RequestInit): Promise<Response>;

interface RequestInit {
    method?: string;
    headers?: Record<string, string>;
    body?: string;
}

interface Response {
    ok: boolean;
    statusText: string;
    json(): Promise<any>;
}

// Minimal localStorage subset
declare const localStorage: {
    getItem(key: string): string | null;
    setItem(key: string, value: string): void;
    removeItem(key: string): void;
};
