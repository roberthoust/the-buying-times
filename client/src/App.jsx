import { lazy, Suspense } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import NavBar from './components/NavBar';
import Footer from './components/Footer';
import ScrollToTop from './components/ScrollToTop';

import Home from './pages/Home';
import VerdictsList from './pages/VerdictsList';
import Verdict from './pages/Verdict';
import Compare from './pages/Compare';
import Problems from './pages/Problems';
import Search from './pages/Search';
import Finder from './pages/Finder';
import Best from './pages/Best';
import HowWeMakeVerdicts from './pages/HowWeMakeVerdicts';
import PageNotFound from './pages/PageNotFound';

import Guides from './pages/Guides';


import Contact from './pages/Contact';
import About from './pages/About';
import Privacy from './pages/Privacy';
import Terms from './pages/Terms';
import Disclosure from './pages/Disclosure';

// The editor page is only for the site owner, so it loads on its own.
const Admin = lazy(() => import('./pages/Admin'));
function App() {
  return (
    <>
      {/* Google Analytics (GA4) */}
      <Helmet>
        <script async src="https://www.googletagmanager.com/gtag/js?id=G-PT301DEC01"></script>
        <script src="/analytics.js"></script>
      </Helmet>

      {/* The router comes from main.jsx (browser) or entry-server.jsx (prerender). */}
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
            <Route path="/problems/:slug" element={<Problems />} />
            <Route path="/search" element={<Search />} />
            <Route path="/finder" element={<Finder />} />
            <Route path="/best/:slug" element={<Best />} />
            <Route path="/how-we-make-verdicts" element={<HowWeMakeVerdicts />} />

            <Route path="/guides" element={<Guides />} />

            <Route path="/contact" element={<Contact />} />
            <Route path="/about" element={<About />} />
            <Route path="/privacy" element={<Privacy />} />
            <Route path="/terms" element={<Terms />} />
            <Route path="/disclosure" element={<Disclosure />} />
            <Route path="/admin" element={<Suspense fallback={null}><Admin /></Suspense>} />

            <Route path="/products/*" element={<Navigate to="/reviews" replace />} />
            <Route path="*" element={<PageNotFound />} />
          </Routes>
        </main>

        <Footer />
    </>
  );
}

export default App;