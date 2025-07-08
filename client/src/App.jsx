import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import NavBar from './components/NavBar';
import Footer from './components/Footer';
import ScrollToTop from './components/ScrollToTop';

import Home from './pages/Home';
import Products from './pages/Products';
import FullReview from './pages/FullReview';
import CategoryPage from './pages/CategoryPage';
import PageNotFound from './pages/PageNotFound';

import Guides from './pages/Guides';
import UltimateHomeOffice2025 from './pages/guides/UltimateHomeOffice2025';

import Blog from './pages/Blog';
import WhatMakesAGoodAirFryer from './pages/blog/WhatMakesAGoodAirFryer';
import HowToChooseABlender from './pages/blog/HowToChooseABlender';
import HowToChooseBestSSD from './pages/blog/HowToChooseBestSSD';

import Contact from './pages/Contact';
import About from './pages/About';
import Privacy from './pages/Privacy';

function App() {
  return (
    <>
      {/* ✅ Global Helmet scripts for AdSense + Google Analytics */}
      <Helmet>
        {/* AdSense script */}
        <script
          async
          src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-4924106151383166"
          crossOrigin="anonymous"
        ></script>

        {/* Google Analytics (GA4) script */}
        <script async src="https://www.googletagmanager.com/gtag/js?id=G-PT301DEC01"></script>
        <script>
          {`
            window.dataLayer = window.dataLayer || [];
            function gtag(){dataLayer.push(arguments);}
            gtag('js', new Date());
            gtag('config', 'G-PT301DEC01');
          `}
        </script>
      </Helmet>

      <Router>
        <ScrollToTop />
        <NavBar />

        <div style={{ paddingTop: '2rem' }}>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/products" element={<Products />} />
            <Route path="/reviews/:id" element={<FullReview />} />
            <Route path="/products/:category" element={<CategoryPage />} />
            <Route path="/products/:category/:subcategory" element={<CategoryPage />} />

            <Route path="/guides" element={<Guides />} />
            <Route path="/guides/ultimate-home-office-2025" element={<UltimateHomeOffice2025 />} />

            <Route path="/blog" element={<Blog />} />
            <Route path="/blog/what-makes-a-good-air-fryer" element={<WhatMakesAGoodAirFryer />} />
            <Route path="/blog/how-to-choose-a-blender" element={<HowToChooseABlender />} />
            <Route path="/blog/how-to-choose-best-ssd" element={<HowToChooseBestSSD />} />

            <Route path="/contact" element={<Contact />} />
            <Route path="/about" element={<About />} />
            <Route path="/privacy" element={<Privacy />} />

            {/* 404 fallback route */}
            <Route path="*" element={<PageNotFound />} />
          </Routes>
        </div>

        <Footer />
      </Router>
    </>
  );
}

export default App;