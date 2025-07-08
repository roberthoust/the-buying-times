import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import NavBar from './components/NavBar';
import Footer from './components/Footer';
import Layout from './components/Layout';
import ScrollToTop from './components/ScrollToTop'; // ✅ Add this

import Home from './pages/Home';
import Products from './pages/Products';
import Reviews from './pages/Reviews';
import FullReview from './pages/FullReview';
import CategoryPage from './pages/CategoryPage';

import Guides from './pages/Guides';
  import UltimateHomeOffice2025 from './pages/guides/UltimateHomeOffice2025';

import Blog from './pages/Blog';
  import WhatMakesAGoodAirFryer from './pages/blog/WhatMakesAGoodAirFryer';
  import HowToChooseABlender from './pages/blog/HowToChooseABlender';
  import HowToChooseBestSSD from './pages/blog/HowToChooseBestSSD';

import Contact from './pages/Contact';
import About from './pages/About';




function App() {
  return (
    <Router>
      <ScrollToTop /> 
      <NavBar />

      <div style={{ paddingTop: '2rem' }}>
        <Layout>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/products" element={<Products />} />
            <Route path="/reviews" element={<Reviews />} />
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
            <Route path="*" element={<h2>404 Not Found</h2>} />
          </Routes>
        </Layout>
      </div>
      <Footer /> {/* ✅ Renders after all page content, outside Layout */}
    </Router>
  );
}

export default App;