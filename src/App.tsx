import { lazy, Suspense } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { StoreProvider } from './store/StoreProvider';
import { CartProvider } from './store/CartProvider';
import { Spinner, ToastProvider } from './components/ui/Feedback';
import { PwaPrompt } from './components/menu/PwaPrompt';
import MenuPage from './pages/public/MenuPage';

// Code splitting: cada página pública e todo o painel carregam sob demanda.
const ProductPage = lazy(() => import('./pages/public/ProductPage'));
const CartPage = lazy(() => import('./pages/public/CartPage'));
const CheckoutPage = lazy(() => import('./pages/public/CheckoutPage'));
const OrderTrackingPage = lazy(() => import('./pages/public/OrderTrackingPage'));
const NotFoundPage = lazy(() => import('./pages/public/NotFoundPage'));
const AdminLogin = lazy(() => import('./pages/admin/AdminLogin'));
const AdminApp = lazy(() => import('./pages/admin/AdminApp'));

export default function App() {
  return (
    <ToastProvider>
      <StoreProvider>
        <CartProvider>
          <BrowserRouter>
            <Suspense fallback={<Spinner />}>
              <Routes>
                <Route path="/" element={<MenuPage />} />
                <Route path="/produto/:slug" element={<ProductPage />} />
                <Route path="/carrinho" element={<CartPage />} />
                <Route path="/checkout" element={<CheckoutPage />} />
                <Route path="/pedido/:token" element={<OrderTrackingPage />} />
                <Route path="/admin/login" element={<AdminLogin />} />
                <Route path="/admin/*" element={<AdminApp />} />
                <Route path="*" element={<NotFoundPage />} />
              </Routes>
            </Suspense>
            <PwaPrompt />
          </BrowserRouter>
        </CartProvider>
      </StoreProvider>
    </ToastProvider>
  );
}
