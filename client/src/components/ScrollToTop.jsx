import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

// Opens each page at the top, or at the part of it the address points to
// (/best/air-fryers#air-fryers-for-quiet).
export default function ScrollToTop() {
  const { pathname, hash } = useLocation();

  useEffect(() => {
    const target = hash && document.getElementById(hash.slice(1));
    if (target) target.scrollIntoView();
    else if (!hash) window.scrollTo(0, 0);
  }, [pathname, hash]);

  return null;
}
