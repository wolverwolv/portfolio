import { useEffect, useRef, useMemo } from 'react';
import { gsap } from 'gsap';
import './TargetCursor.css';

interface TargetCursorProps {
  targetSelector?: string;
  spinDuration?: number;
  hideDefaultCursor?: boolean;
  hoverDuration?: number;
  parallaxOn?: boolean;
}

const TargetCursor = ({
  targetSelector = '.cursor-target',
  spinDuration = 2,
  hideDefaultCursor = true,
  hoverDuration = 0.2,
  parallaxOn = true,
}: TargetCursorProps) => {
  const cursorRef = useRef<HTMLDivElement>(null);
  const cornersRef = useRef<NodeListOf<HTMLElement> | null>(null);
  const dotRef = useRef<HTMLDivElement>(null);

  const isMobile = useMemo(() => {
    if (typeof window === 'undefined') return false;
    const hasTouchScreen = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
    const isSmallScreen = window.innerWidth <= 768;
    const userAgent = navigator.userAgent || navigator.vendor || (window as any).opera;
    const mobileRegex = /android|webos|iphone|ipad|ipod|blackberry|iemobile|opera mini/i;
    return (hasTouchScreen && isSmallScreen) || mobileRegex.test(userAgent.toLowerCase());
  }, []);

  useEffect(() => {
    if (isMobile || !cursorRef.current) return;

    const originalCursor = document.body.style.cursor;
    if (hideDefaultCursor) {
      document.body.style.cursor = 'none';
    }

    const cursor = cursorRef.current;
    const corners = Array.from(cursor.querySelectorAll<HTMLElement>('.target-cursor-corner'));
    cornersRef.current = cursor.querySelectorAll<HTMLElement>('.target-cursor-corner');

    const cornerSize = 8;
    const restGap = 11;
    const snapPad = 4;

    const restPositions = [
      { x: -restGap, y: -restGap },
      { x: restGap - cornerSize, y: -restGap },
      { x: restGap - cornerSize, y: restGap - cornerSize },
      { x: -restGap, y: restGap - cornerSize },
    ];

    // Live cursor & corner state (in viewport coordinates)
    const mouse = { x: window.innerWidth / 2, y: window.innerHeight / 2 };
    const cursorPos = { x: mouse.x, y: mouse.y };
    const cornerPos = restPositions.map((p) => ({ x: p.x, y: p.y }));

    let activeTarget: HTMLElement | null = null;
    let snapBlend = 0; // 0 = idle resting crosshair, 1 = locked onto target corners
    let spinAngle = 0;
    let isPressed = false;

    // Clear any residual CSS transforms and let GSAP drive exact pixel offsets
    gsap.set(cursor, { x: cursorPos.x, y: cursorPos.y, rotation: 0 });
    corners.forEach((corner, i) => {
      gsap.set(corner, { xPercent: 0, yPercent: 0, x: restPositions[i].x, y: restPositions[i].y });
    });

    const findTarget = (el: EventTarget | null): HTMLElement | null => {
      if (!(el instanceof Element)) return null;
      return el.closest<HTMLElement>(targetSelector);
    };

    const tick = (_time: number, deltaMs: number) => {
      const dt = Math.min(deltaMs / 1000, 0.05);

      // Smoothly follow real pointer
      const followAlpha = 1 - Math.exp(-38 * dt);
      cursorPos.x += (mouse.x - cursorPos.x) * followAlpha;
      cursorPos.y += (mouse.y - cursorPos.y) * followAlpha;

      // Verify target is still mounted and under/near pointer (handles scroll & moving marquees/orbits)
      if (activeTarget) {
        if (!activeTarget.isConnected) {
          activeTarget = null;
        } else {
          const under = document.elementFromPoint(mouse.x, mouse.y);
          const underTarget = findTarget(under);
          if (underTarget && underTarget !== activeTarget) {
            activeTarget = underTarget;
          } else if (!underTarget) {
            const rect = activeTarget.getBoundingClientRect();
            const margin = 10;
            const inside =
              mouse.x >= rect.left - margin &&
              mouse.x <= rect.right + margin &&
              mouse.y >= rect.top - margin &&
              mouse.y <= rect.bottom + margin;
            if (!inside) {
              activeTarget = null;
            }
          }
        }
      }

      // Smoothly blend between spinning crosshair and snapped state
      const blendSpeed = 1 / Math.max(0.06, hoverDuration * 0.55);
      if (activeTarget) {
        snapBlend = Math.min(1, snapBlend + dt * blendSpeed);
        // Smoothly unwind spin angle toward nearest 0 mod 360 so corners align cleanly with edges
        const mod = ((spinAngle % 360) + 360) % 360;
        const targetSpin = mod > 180 ? spinAngle + (360 - mod) : spinAngle - mod;
        spinAngle += (targetSpin - spinAngle) * (1 - Math.exp(-22 * dt));
      } else {
        snapBlend = Math.max(0, snapBlend - dt * blendSpeed);
        spinAngle = (spinAngle + (360 / Math.max(0.4, spinDuration)) * dt) % 360;
      }

      gsap.set(cursor, {
        x: cursorPos.x,
        y: cursorPos.y,
        rotation: spinAngle,
        scale: isPressed ? 0.9 : 1,
      });

      // Compute exact target corners every frame so scrolling, marquee, and 3D tilt stay locked
      let goalOffsets = restPositions;
      if (activeTarget) {
        const rect = activeTarget.getBoundingClientRect();
        // Subtle parallax shift away from cursor inside target if enabled
        const px = parallaxOn ? ((mouse.x - (rect.left + rect.width / 2)) / Math.max(1, rect.width)) * 4 : 0;
        const py = parallaxOn ? ((mouse.y - (rect.top + rect.height / 2)) / Math.max(1, rect.height)) * 4 : 0;

        const targetScreenCorners = [
          { x: rect.left - snapPad + px, y: rect.top - snapPad + py },
          { x: rect.right + snapPad - cornerSize + px, y: rect.top - snapPad + py },
          { x: rect.right + snapPad - cornerSize + px, y: rect.bottom + snapPad - cornerSize + py },
          { x: rect.left - snapPad + px, y: rect.bottom + snapPad - cornerSize + py },
        ];

        goalOffsets = targetScreenCorners.map((sc, i) => {
          const snappedRelX = sc.x - cursorPos.x;
          const snappedRelY = sc.y - cursorPos.y;
          return {
            x: restPositions[i].x + (snappedRelX - restPositions[i].x) * snapBlend,
            y: restPositions[i].y + (snappedRelY - restPositions[i].y) * snapBlend,
          };
        });
      }

      const cornerAlpha = 1 - Math.exp(-32 * dt);
      corners.forEach((corner, i) => {
        cornerPos[i].x += (goalOffsets[i].x - cornerPos[i].x) * cornerAlpha;
        cornerPos[i].y += (goalOffsets[i].y - cornerPos[i].y) * cornerAlpha;
        gsap.set(corner, { x: cornerPos[i].x, y: cornerPos[i].y });
      });
    };

    gsap.ticker.add(tick);

    const onMouseMove = (e: MouseEvent) => {
      mouse.x = e.clientX;
      mouse.y = e.clientY;
      const hit = findTarget(e.target) || findTarget(document.elementFromPoint(e.clientX, e.clientY));
      activeTarget = hit;
    };

    const onMouseOver = (e: MouseEvent) => {
      const hit = findTarget(e.target);
      if (hit) activeTarget = hit;
    };

    const onMouseDown = () => {
      isPressed = true;
      if (dotRef.current) gsap.to(dotRef.current, { scale: 0.7, duration: 0.15 });
    };

    const onMouseUp = () => {
      isPressed = false;
      if (dotRef.current) gsap.to(dotRef.current, { scale: 1, duration: 0.15 });
    };

    window.addEventListener('mousemove', onMouseMove, { passive: true });
    window.addEventListener('mouseover', onMouseOver, { passive: true });
    window.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mouseup', onMouseUp);

    return () => {
      gsap.ticker.remove(tick);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseover', onMouseOver);
      window.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mouseup', onMouseUp);
      document.body.style.cursor = originalCursor;
    };
  }, [targetSelector, spinDuration, hideDefaultCursor, isMobile, hoverDuration, parallaxOn]);

  if (isMobile) return null;

  return (
    <div ref={cursorRef} className="target-cursor-wrapper">
      <div ref={dotRef} className="target-cursor-dot" />
      <div className="target-cursor-corner corner-tl" />
      <div className="target-cursor-corner corner-tr" />
      <div className="target-cursor-corner corner-br" />
      <div className="target-cursor-corner corner-bl" />
    </div>
  );
};

export default TargetCursor;
