import { useEffect } from 'react';
import { Route, Routes, useLocation } from 'react-router-dom';
import Layout, { RequireAuth } from './components/Layout.jsx';
import Home from './pages/Home.jsx';
import Login from './pages/Login.jsx';
import Register from './pages/Register.jsx';
import Scan from './pages/Scan.jsx';
import Market from './pages/Market.jsx';
import Officer from './pages/Officer.jsx';
import FarmerPortal from './pages/FarmerPortal.jsx';
import BuyerPortal from './pages/BuyerPortal.jsx';
import NotFound from './pages/NotFound.jsx';

export default function App() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route
        path="/*"
        element={
          <Layout>
            <Routes>
              <Route path="/" element={<Home />} />
              <Route path="/scan" element={<Scan />} />
              <Route path="/scan/:id" element={<Scan />} />
              <Route path="/market" element={<Market />} />
              <Route path="/outbreak-map" element={<Officer publicView />} />
              <Route path="/officer" element={<Officer />} />
              <Route
                path="/farmer"
                element={
                  <RequireAuth>
                    <FarmerPortal />
                  </RequireAuth>
                }
              />
              <Route
                path="/buyer"
                element={
                  <RequireAuth>
                    <BuyerPortal />
                  </RequireAuth>
                }
              />
              <Route path="*" element={<NotFound />} />
            </Routes>
          </Layout>
        }
      />
    </Routes>
  );
}
