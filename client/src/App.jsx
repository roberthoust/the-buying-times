import { lazy, Suspense } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import NavBar from './components/NavBar';
import Footer from './components/Footer';
import ScrollToTop from './components/ScrollToTop';

import Home from './pages/Home';
import VerdictsList from './pages/VerdictsList';
import Verdict from './pages/Verdict';
import Compare from './pages/Compare';
import HowWeMakeVerdicts from './pages/HowWeMakeVerdicts';
import PageNotFound from './pages/PageNotFound';

import Guides from './pages/Guides';
import GuidePage from './pages/guides/GuidePage';

import Blog from './pages/Blog';
import WhatMakesAGoodAirFryer from './pages/blog/WhatMakesAGoodAirFryer';
import HowToChooseABlender from './pages/blog/HowToChooseABlender';
import HowToChooseBestSSD from './pages/blog/HowToChooseBestSSD';

import Contact from './pages/Contact';
import About from './pages/About';
import Privacy from './pages/Privacy';

// The editor page is only for the site owner, so it loads on its own.
const Admin = lazy(() => import('./pages/Admin'));
function App() {
  return (
    <>
      {/* Google Analytics (GA4) */}
      <Helmet>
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

        <main>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/reviews" element={<VerdictsList />} />
            <Route path="/reviews/:slug" element={<Verdict />} />
            <Route path="/category/:category" element={<VerdictsList />} />
            <Route path="/category/:category/:subcategory" element={<VerdictsList />} />
            <Route path="/compare" element={<Compare />} />
            <Route path="/compare/:pair" element={<Compare />} />
            <Route path="/how-we-make-verdicts" element={<HowWeMakeVerdicts />} />

            {/* Guides and blog posts (linked from the footer) */}
            <Route path="/guides" element={<Guides />} />
            <Route path="/guides/:slug" element={<GuidePage />} />
            <Route path="/blog" element={<Blog />} />
            <Route path="/blog/what-makes-a-good-air-fryer" element={<WhatMakesAGoodAirFryer />} />
            <Route path="/blog/how-to-choose-a-blender" element={<HowToChooseABlender />} />
            <Route path="/blog/how-to-choose-best-ssd" element={<HowToChooseBestSSD />} />

            <Route path="/contact" element={<Contact />} />
            <Route path="/about" element={<About />} />
            <Route path="/privacy" element={<Privacy />} />
            <Route path="/admin" element={<Suspense fallback={null}><Admin /></Suspense>} />

            <Route path="/products/*" element={<Navigate to="/reviews" replace />} />
            <Route path="*" element={<PageNotFound />} />
          </Routes>
        </main>

        <Footer />
      </Router>
    </>
  );
}

export default App;