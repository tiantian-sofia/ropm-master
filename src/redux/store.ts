import { configureStore } from '@reduxjs/toolkit';
import cartReducer from './slices/cartSlice';
import type { CartState } from './slices/cartSlice';

export interface RootState {
    cart: CartState;
}

export function createStore(preloadedState?: Partial<RootState>) {
    return configureStore({
        reducer: {
            cart: cartReducer,
        },
        preloadedState: preloadedState as RootState | undefined,
    });
}

export type AppStore = ReturnType<typeof createStore>;
export type AppDispatch = AppStore['dispatch'];
