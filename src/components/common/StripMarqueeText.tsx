import React, { useEffect, useRef, useState } from 'react';

interface StripMarqueeTextProps {
  text: string;
}

/**
 * Renders text centered inside a fixed-size corner strip.
 * If the text is wider than the strip box, it automatically scrolls as a smooth seamless marquee.
 */
const StripMarqueeText: React.FC<StripMarqueeTextProps> = ({ text }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const measureRef = useRef<HTMLSpanElement>(null);
  const [overflows, setOverflows] = useState(false);

  useEffect(() => {
    const checkOverflow = () => {
      const box = containerRef.current;
      const span = measureRef.current;
      if (!box || !span) return;
      setOverflows(span.scrollWidth > box.clientWidth + 1);
    };

    checkOverflow();
    const timer = window.setTimeout(checkOverflow, 120);
    window.addEventListener('resize', checkOverflow);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('resize', checkOverflow);
    };
  }, [text]);

  return (
    <div ref={containerRef} className="match-strip-viewport">
      {/* Hidden/static width probe when animating, or direct label when centered */}
      {!overflows ? (
        <span ref={measureRef} className="match-strip-static">
          {text}
        </span>
      ) : (
        <>
          <span
            ref={measureRef}
            aria-hidden="true"
            className="match-strip-probe"
          >
            {text}
          </span>
          <div className="match-strip-marquee-track">
            <span>{text}</span>
            <span className="match-strip-dot">•</span>
            <span>{text}</span>
            <span className="match-strip-dot">•</span>
          </div>
        </>
      )}
    </div>
  );
};

export default StripMarqueeText;
