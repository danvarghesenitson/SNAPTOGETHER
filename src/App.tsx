import React, { useEffect } from 'react';
import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom';
import { StudioProvider } from './context/StudioContext';
import { Navbar } from './components/layout/Navbar';
import { Footer } from './components/layout/Footer';
import { AuthModal } from './components/auth/AuthModal';
import { ToastContainer } from './components/ui/ToastContainer';
import { HomePage } from './pages/HomePage';
import { BoothPage } from './pages/BoothPage';
import { RemoteBoothPage } from './pages/RemoteBoothPage';
import { EditorPage } from './pages/EditorPage';
import { TemplatesPage } from './pages/TemplatesPage';
import { CreationsPage } from './pages/CreationsPage';
import { AboutPage } from './pages/AboutPage';
import { SharedPhotoPage } from './pages/SharedPhotoPage';

const ScrollToTop: React.FC = () => {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
};

const AppShell: React.FC = () => {
  const location = useLocation();
  const hideFooter = location.pathname === '/booth' || location.pathname === '/remote';

  return (
    <div className="flex min-h-screen flex-col bg-cream-100">
      <ScrollToTop />
      <Navbar />
      <main className="flex-1">
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/booth" element={<BoothPage />} />
          <Route path="/remote" element={<RemoteBoothPage />} />
          <Route path="/editor" element={<EditorPage />} />
          <Route path="/templates" element={<TemplatesPage />} />
          <Route path="/creations" element={<CreationsPage />} />
          <Route path="/about" element={<AboutPage />} />
          <Route path="/p/:shareId" element={<SharedPhotoPage />} />
          <Route path="*" element={<HomePage />} />
        </Routes>
      </main>
      {!hideFooter && <Footer />}
      <AuthModal />
      <ToastContainer />
    </div>
  );
};

export default function App() {
  return (
    <BrowserRouter>
      <StudioProvider>
        <AppShell />
      </StudioProvider>
    </BrowserRouter>
  );
}
