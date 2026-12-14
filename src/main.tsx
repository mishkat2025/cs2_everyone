import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { MotionConfig } from 'motion/react';
import '@fontsource-variable/atkinson-hyperlegible-next';
import '@fontsource-variable/atkinson-hyperlegible-next/wght-italic.css';
import '@fontsource-variable/atkinson-hyperlegible-mono';
import App from './App';
import { useMotionPreference } from './motion';
import './index.css';

/**
 * Passes the visitor's motion choice to the animated pictures. "Full" animates everything. "Reduced" and
 * "off" stop things travelling; "off" also ends every animation at once (set in motion.ts).
 */
function Root() {
  const motion = useMotionPreference();
  return (
    <MotionConfig reducedMotion={motion === 'full' ? 'never' : 'always'}>
      <App />
    </MotionConfig>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Root />
  </StrictMode>,
);
