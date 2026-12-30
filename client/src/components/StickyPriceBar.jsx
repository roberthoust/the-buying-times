import { useEffect, useState } from 'react';
import CheckPriceButton from './CheckPriceButton';
import { VerdictLabel } from './ScoreBadge';
import styles from './StickyPriceBar.module.css';

// A slim bar at the bottom of the screen on phones, shown once the main
// "Check price" button has scrolled out of view, so the next step is always
// one tap away. Hidden on wide screens, where the sidebar button stays visible.
// While it is out of sight, inert keeps the keyboard and screen readers off it.
export default function StickyPriceBar({ v, watchId }) {
  const [show, setShow] = useState(false);

  useEffect(() => {
    const target = document.getElementById(watchId);
    if (!target || typeof IntersectionObserver === 'undefined') return undefined;
    const observer = new IntersectionObserver(([entry]) => setShow(!entry.isIntersecting && entry.boundingClientRect.top < 0));
    observer.observe(target);
    return () => observer.disconnect();
  }, [watchId]);

  if (!v.amazon?.asin && !v.amazon?.url) return null;
  return (
    <div className={`${styles.bar} ${show ? styles.visible : ''}`} inert={!show}>
      <div className={styles.text}>
        <span className={styles.name}>{v.productName}</span>
        <VerdictLabel label={v.computed.label} />
      </div>
      <CheckPriceButton amazon={v.amazon} slug={v.slug} placement="sticky_bar" small label="Check price" />
    </div>
  );
}
