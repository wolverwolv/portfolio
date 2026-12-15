import { useMemo, useEffect, useRef, useState } from 'react';
import { motion, useMotionValue, useTransform, useAnimationFrame, animate } from 'framer-motion';
import './OrbitImages.css';

function generateEllipsePath(cx: number, cy: number, rx: number, ry: number) {
  return `M ${cx - rx} ${cy} A ${rx} ${ry} 0 1 0 ${cx + rx} ${cy} A ${rx} ${ry} 0 1 0 ${cx - rx} ${cy}`;
}

// Top / far-side half of ellipse (theta from pi -> 2pi, sin < 0)
function generateEllipseBackArc(cx: number, cy: number, rx: number, ry: number) {
  return `M ${cx - rx} ${cy} A ${rx} ${ry} 0 0 1 ${cx + rx} ${cy}`;
}

// Bottom / near-side half of ellipse (theta from 0 -> pi, sin > 0)
function generateEllipseFrontArc(cx: number, cy: number, rx: number, ry: number) {
  return `M ${cx + rx} ${cy} A ${rx} ${ry} 0 0 1 ${cx - rx} ${cy}`;
}

function generateCirclePath(cx: number, cy: number, r: number) {
  return generateEllipsePath(cx, cy, r, r);
}

function generateSquarePath(cx: number, cy: number, size: number) {
  const h = size / 2;
  return `M ${cx - h} ${cy - h} L ${cx + h} ${cy - h} L ${cx + h} ${cy + h} L ${cx - h} ${cy + h} Z`;
}

function generateRectanglePath(cx: number, cy: number, w: number, h: number) {
  const hw = w / 2;
  const hh = h / 2;
  return `M ${cx - hw} ${cy - hh} L ${cx + hw} ${cy - hh} L ${cx + hw} ${cy + hh} L ${cx - hw} ${cy + hh} Z`;
}

function generateTrianglePath(cx: number, cy: number, size: number) {
  const height = (size * Math.sqrt(3)) / 2;
  const hs = size / 2;
  return `M ${cx} ${cy - height / 1.5} L ${cx + hs} ${cy + height / 3} L ${cx - hs} ${cy + height / 3} Z`;
}

function generateStarPath(cx: number, cy: number, outerR: number, innerR: number, points: number) {
  const step = Math.PI / points;
  let path = '';
  for (let i = 0; i < 2 * points; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = i * step - Math.PI / 2;
    const x = cx + r * Math.cos(angle);
    const y = cy + r * Math.sin(angle);
    path += i === 0 ? `M ${x} ${y}` : ` L ${x} ${y}`;
  }
  return path + ' Z';
}

function generateHeartPath(cx: number, cy: number, size: number) {
  const s = size / 30;
  return `M ${cx} ${cy + 12 * s} C ${cx - 20 * s} ${cy - 5 * s}, ${cx - 12 * s} ${cy - 18 * s}, ${cx} ${cy - 8 * s} C ${cx + 12 * s} ${cy - 18 * s}, ${cx + 20 * s} ${cy - 5 * s}, ${cx} ${cy + 12 * s}`;
}

function generateInfinityPath(cx: number, cy: number, w: number, h: number) {
  const hw = w / 2;
  const hh = h / 2;
  return `M ${cx} ${cy} C ${cx + hw * 0.5} ${cy - hh}, ${cx + hw} ${cy - hh}, ${cx + hw} ${cy} C ${cx + hw} ${cy + hh}, ${cx + hw * 0.5} ${cy + hh}, ${cx} ${cy} C ${cx - hw * 0.5} ${cy + hh}, ${cx - hw} ${cy + hh}, ${cx - hw} ${cy} C ${cx - hw} ${cy - hh}, ${cx - hw * 0.5} ${cy - hh}, ${cx} ${cy}`;
}

function generateWavePath(cx: number, cy: number, w: number, amplitude: number, waves: number) {
  const pts = [];
  const segs = waves * 20;
  const hw = w / 2;
  for (let i = 0; i <= segs; i++) {
    const x = cx - hw + (w * i) / segs;
    const y = cy + Math.sin((i / segs) * waves * 2 * Math.PI) * amplitude;
    pts.push(i === 0 ? `M ${x} ${y}` : `L ${x} ${y}`);
  }
  for (let i = segs; i >= 0; i--) {
    const x = cx - hw + (w * i) / segs;
    const y = cy - Math.sin((i / segs) * waves * 2 * Math.PI) * amplitude;
    pts.push(`L ${x} ${y}`);
  }
  return pts.join(' ') + ' Z';
}

function OrbitItem3D({
  item,
  index,
  totalItems,
  radiusX,
  radiusY,
  rotation,
  scale,
  itemSize,
  progress,
  fill,
  depthFrontZ = 18,
  depthBackZ = 6,
  interactive = false,
  onHoverChange,
  onItemClick,
}: any) {
  const itemOffset = fill ? (index / totalItems) * 100 : 0;
  const [isGlow, setIsGlow] = useState(false);
  const rotRad = (rotation * Math.PI) / 180;
  const cosRot = Math.cos(rotRad);
  const sinRot = Math.sin(rotRad);

  const theta = useTransform(progress, (p: number) => {
    const phase = ((p + itemOffset) % 100 + 100) % 100;
    return (phase / 100) * Math.PI * 2 + Math.PI;
  });

  const x = useTransform(theta, (t: number) => {
    const u = radiusX * scale * Math.cos(t);
    const v = radiusY * scale * Math.sin(t);
    return u * cosRot - v * sinRot;
  });

  const y = useTransform(theta, (t: number) => {
    const u = radiusX * scale * Math.cos(t);
    const v = radiusY * scale * Math.sin(t);
    return u * sinRot + v * cosRot;
  });

  // Dramatic 3D perspective depth: smaller & dimmer behind the name, larger & brighter sweeping in front!
  const depthScale = useTransform(theta, (t: number) => {
    const d = (Math.sin(t) + 1) / 2; // 0 (furthest back) -> 1 (closest front)
    return 0.64 + d * 0.58; // 0.64 -> 1.22
  });

  const depthOpacity = useTransform(theta, (t: number) => {
    const d = (Math.sin(t) + 1) / 2;
    return 0.42 + d * 0.58; // 0.42 -> 1.0
  });

  const zIndex = useTransform(theta, (t: number) => {
    return Math.sin(t) >= 0 ? depthFrontZ : depthBackZ;
  });

  useEffect(() => {
    const interval = setInterval(() => {
      if (Math.random() > 0.72) {
        setIsGlow(true);
        setTimeout(() => setIsGlow(false), 1800);
      }
    }, 2400 + index * 310);
    return () => clearInterval(interval);
  }, [index]);

  const responsiveSize = Math.max(58, Math.round(itemSize * Math.max(0.62, Math.min(1.15, scale))));

  return (
    <motion.div
      className={`orbit-item ${isGlow ? 'orbit-item--glow' : ''} ${interactive ? 'cursor-pointer pointer-events-auto cursor-target' : 'pointer-events-none'}`}
      style={{
        left: '50%',
        top: '50%',
        width: responsiveSize,
        height: responsiveSize,
        marginLeft: -responsiveSize / 2,
        marginTop: -responsiveSize / 2,
        x,
        y,
        scale: depthScale,
        opacity: depthOpacity,
        zIndex,
      }}
      onMouseEnter={() => onHoverChange?.(true)}
      onMouseLeave={() => onHoverChange?.(false)}
      onClick={() => onItemClick?.(index)}
    >
      <div className="orbit-item-inner">
        {item}
        <span className="pointer-events-none absolute -inset-1 rounded-full border border-[#905FD4]/40 opacity-80" />
      </div>
    </motion.div>
  );
}

function OrbitComet3D({
  offsetPct,
  radiusX,
  radiusY,
  rotation,
  scale,
  progress,
  depthFrontZ = 19,
  depthBackZ = 5,
  size = 8,
}: any) {
  const rotRad = (rotation * Math.PI) / 180;
  const cosRot = Math.cos(rotRad);
  const sinRot = Math.sin(rotRad);

  const theta = useTransform(progress, (p: number) => {
    const phase = ((p * 1.45 + offsetPct) % 100 + 100) % 100;
    return (phase / 100) * Math.PI * 2 + Math.PI;
  });

  const x = useTransform(theta, (t: number) => {
    const u = radiusX * scale * Math.cos(t);
    const v = radiusY * scale * Math.sin(t);
    return u * cosRot - v * sinRot;
  });

  const y = useTransform(theta, (t: number) => {
    const u = radiusX * scale * Math.cos(t);
    const v = radiusY * scale * Math.sin(t);
    return u * sinRot + v * cosRot;
  });

  const depthScale = useTransform(theta, (t: number) => 0.65 + ((Math.sin(t) + 1) / 2) * 0.65);
  const zIndex = useTransform(theta, (t: number) => (Math.sin(t) >= 0 ? depthFrontZ : depthBackZ));

  return (
    <motion.div
      className="pointer-events-none absolute rounded-full"
      style={{
        left: '50%',
        top: '50%',
        width: size,
        height: size,
        marginLeft: -size / 2,
        marginTop: -size / 2,
        x,
        y,
        scale: depthScale,
        zIndex,
        background: '#d8c3f8',
        boxShadow: '0 0 14px 3px rgba(144, 95, 212, 0.95), 0 0 28px 6px rgba(144, 95, 212, 0.5)',
      }}
    />
  );
}

function OrbitItemPath({ item, index, totalItems, path, itemSize, rotation, progress, fill }: any) {
  const itemOffset = fill ? (index / totalItems) * 100 : 0;
  const [isGlow, setIsGlow] = useState(false);

  const offsetDistance = useTransform(progress, (p: number) => {
    return `${((p + itemOffset) % 100 + 100) % 100}%`;
  });

  useEffect(() => {
    const interval = setInterval(() => {
      if (Math.random() > 0.8) {
        setIsGlow(true);
        setTimeout(() => setIsGlow(false), 2000);
      }
    }, 3000);
    return () => clearInterval(interval);
  }, []);

  return (
    <motion.div
      className={`orbit-item ${isGlow ? 'orbit-item--glow' : ''}`}
      style={{
        width: itemSize,
        height: itemSize,
        offsetPath: `path("${path}")`,
        offsetRotate: '0deg',
        offsetAnchor: 'center center',
        offsetDistance,
      }}
    >
      <div className="orbit-item-inner" style={{ transform: `rotate(${-rotation}deg)` }}>{item}</div>
    </motion.div>
  );
}

export default function OrbitImages({
  images = [],
  altPrefix = 'Orbiting image',
  shape = 'ellipse',
  customPath = '',
  baseWidth = 1400,
  radiusX = 700,
  radiusY = 170,
  radius = 300,
  starPoints = 5,
  starInnerRatio = 0.5,
  rotation = -8,
  initialSpeed = 3.0,
  finalSpeed = 0.05,
  transitionDuration = 3,
  isLoading = true,
  itemSize = 64,
  direction = 'normal',
  fill = true,
  width = 100,
  height = 100,
  className = '',
  showPath = false,
  pathColor = 'rgba(144, 95, 212, 0.45)',
  pathWidth = 1.6,
  paused = false,
  centerContent = null,
  responsive = false,
  depth3D = false,
  depthFrontZ = 18,
  depthBackZ = 6,
  interactive = false,
  onItemClick,
}: any) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const [isHovered, setIsHovered] = useState(false);

  const progress = useMotionValue(0);
  const velocity = useMotionValue(initialSpeed);

  const designCenterX = baseWidth / 2;
  const designCenterY = baseWidth / 2;

  const path = useMemo(() => {
    switch (shape) {
      case 'circle': return generateCirclePath(designCenterX, designCenterY, radius);
      case 'ellipse': return generateEllipsePath(designCenterX, designCenterY, radiusX, radiusY);
      case 'square': return generateSquarePath(designCenterX, designCenterY, radius * 2);
      case 'rectangle': return generateRectanglePath(designCenterX, designCenterY, radiusX * 2, radiusY * 2);
      case 'triangle': return generateTrianglePath(designCenterX, designCenterY, radius * 2);
      case 'star': return generateStarPath(designCenterX, designCenterY, radius, radius * starInnerRatio, starPoints);
      case 'heart': return generateHeartPath(designCenterX, designCenterY, radius * 2);
      case 'infinity': return generateInfinityPath(designCenterX, designCenterY, radiusX * 2, radiusY * 2);
      case 'wave': return generateWavePath(designCenterX, designCenterY, radiusX * 2, radiusY, 3);
      case 'custom': return customPath || generateCirclePath(designCenterX, designCenterY, radius);
      default: return generateEllipsePath(designCenterX, designCenterY, radiusX, radiusY);
    }
  }, [shape, customPath, designCenterX, designCenterY, radiusX, radiusY, radius, starPoints, starInnerRatio]);

  useEffect(() => {
    if (!responsive || !containerRef.current) return;
    const updateScale = () => {
      if (!containerRef.current) return;
      setScale(containerRef.current.clientWidth / baseWidth);
    };
    updateScale();
    const observer = new ResizeObserver(updateScale);
    observer.observe(containerRef.current);
    return () => observer.disconnect();
  }, [responsive, baseWidth]);

  useEffect(() => {
    if (isLoading) {
      velocity.set(initialSpeed);
    } else if (isHovered && interactive) {
      animate(velocity, finalSpeed * 0.2, { duration: 0.45, ease: 'easeOut' });
    } else {
      animate(velocity, finalSpeed, {
        duration: transitionDuration,
        ease: [0.22, 1, 0.36, 1],
      });
    }
  }, [isLoading, isHovered, interactive, initialSpeed, finalSpeed, transitionDuration, velocity]);

  useAnimationFrame((_time, delta) => {
    if (paused) return;
    const moveAmount = velocity.get() * (delta / 16.67);
    const multiplier = direction === 'reverse' ? -1 : 1;
    progress.set(progress.get() + moveAmount * multiplier);
  });

  const containerWidth = responsive ? '100%' : (typeof width === 'number' ? width : '100%');
  const containerHeight = responsive ? 'auto' : (typeof height === 'number' ? height : (typeof width === 'number' ? width : 'auto'));

  const items = images.map((src: string, index: number) => (
    <img
      key={`${src}-${index}`}
      src={src}
      alt={`${altPrefix} ${index + 1}`}
      draggable={false}
      className="orbit-image"
    />
  ));

  const use3DEllipse = depth3D && shape === 'ellipse';
  const safeScale = Math.max(0.05, scale);

  const renderArcLayer = (isFront: boolean, layerZ: number) => {
    const arcMain = isFront
      ? generateEllipseFrontArc(designCenterX, designCenterY, radiusX, radiusY)
      : generateEllipseBackArc(designCenterX, designCenterY, radiusX, radiusY);
    const arcOuter = isFront
      ? generateEllipseFrontArc(designCenterX, designCenterY, radiusX + 46, radiusY + 20)
      : generateEllipseBackArc(designCenterX, designCenterY, radiusX + 46, radiusY + 20);
    const arcInner = isFront
      ? generateEllipseFrontArc(designCenterX, designCenterY, Math.max(80, radiusX - 44), Math.max(30, radiusY - 18))
      : generateEllipseBackArc(designCenterX, designCenterY, Math.max(80, radiusX - 44), Math.max(30, radiusY - 18));

    return (
      <div
        className={responsive ? 'orbit-scaling-container orbit-scaling-container--responsive pointer-events-none' : 'orbit-scaling-container pointer-events-none'}
        style={{
          width: responsive ? baseWidth : '100%',
          height: responsive ? baseWidth : '100%',
          transform: responsive ? `translate(-50%, -50%) scale(${scale})` : undefined,
          zIndex: layerZ,
        }}
        aria-hidden="true"
      >
        <div className="orbit-rotation-wrapper" style={{ transform: `rotate(${rotation}deg)` }}>
          <svg
            width="100%"
            height="100%"
            viewBox={`0 0 ${baseWidth} ${baseWidth}`}
            className="orbit-path-svg"
          >
            <defs>
              <filter id={`aviPurpleGlow-${isFront ? 'front' : 'back'}`} x="-25%" y="-25%" width="150%" height="150%">
                <feGaussianBlur stdDeviation={isFront ? '5' : '3'} result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>

            {/* Main AVI-purple orbital track (stronger glow on front sweep, softer on back arc) */}
            <path
              d={arcMain}
              fill="none"
              stroke={isFront ? 'rgba(144, 95, 212, 0.72)' : 'rgba(144, 95, 212, 0.28)'}
              strokeWidth={(isFront ? pathWidth * 1.25 : pathWidth * 0.9) / safeScale}
              filter={`url(#aviPurpleGlow-${isFront ? 'front' : 'back'})`}
            />

            {/* Outer dashed cosmic ring */}
            <path
              d={arcOuter}
              fill="none"
              stroke={isFront ? 'rgba(144, 95, 212, 0.34)' : 'rgba(144, 95, 212, 0.14)'}
              strokeWidth={(pathWidth * 0.75) / safeScale}
              strokeDasharray={`${5 / safeScale} ${12 / safeScale}`}
            />

            {/* Inner precision ring */}
            <path
              d={arcInner}
              fill="none"
              stroke={isFront ? 'rgba(144, 95, 212, 0.22)' : 'rgba(144, 95, 212, 0.09)'}
              strokeWidth={(pathWidth * 0.65) / safeScale}
            />
          </svg>
        </div>
      </div>
    );
  };

  return (
    <div
      ref={containerRef}
      className={`orbit-container ${className}`}
      style={{
        width: containerWidth,
        height: containerHeight as any,
        aspectRatio: responsive ? '1 / 1' : undefined,
      }}
    >
      {/* Split 3D Orbital Rings: Back Arc behind title (z = depthBackZ - 1), Front Arc in front of title (z = depthFrontZ - 1) */}
      {showPath && use3DEllipse && (
        <>
          {renderArcLayer(false, depthBackZ - 1)}
          {renderArcLayer(true, depthFrontZ - 1)}
          <OrbitComet3D
            offsetPct={0}
            radiusX={radiusX}
            radiusY={radiusY}
            rotation={rotation}
            scale={scale}
            progress={progress}
            depthFrontZ={depthFrontZ + 1}
            depthBackZ={depthBackZ - 1}
            size={8}
          />
          <OrbitComet3D
            offsetPct={50}
            radiusX={radiusX}
            radiusY={radiusY}
            rotation={rotation}
            scale={scale}
            progress={progress}
            depthFrontZ={depthFrontZ + 1}
            depthBackZ={depthBackZ - 1}
            size={6}
          />
        </>
      )}

      {/* Fallback 2D path when not using 3D ellipse */}
      {showPath && !use3DEllipse && (
        <div
          className={responsive ? 'orbit-scaling-container orbit-scaling-container--responsive pointer-events-none' : 'orbit-scaling-container pointer-events-none'}
          style={{
            width: responsive ? baseWidth : '100%',
            height: responsive ? baseWidth : '100%',
            transform: responsive ? `translate(-50%, -50%) scale(${scale})` : undefined,
          }}
          aria-hidden="true"
        >
          <div className="orbit-rotation-wrapper" style={{ transform: `rotate(${rotation}deg)` }}>
            <svg width="100%" height="100%" viewBox={`0 0 ${baseWidth} ${baseWidth}`} className="orbit-path-svg">
              <path d={path} fill="none" stroke={pathColor} strokeWidth={pathWidth / safeScale} />
            </svg>
          </div>
        </div>
      )}

      {/* Orbiting Items */}
      {use3DEllipse ? (
        items.map((item: any, index: number) => (
          <OrbitItem3D
            key={index}
            item={item}
            index={index}
            totalItems={items.length}
            radiusX={radiusX}
            radiusY={radiusY}
            rotation={rotation}
            scale={scale}
            itemSize={itemSize}
            progress={progress}
            fill={fill}
            depthFrontZ={depthFrontZ}
            depthBackZ={depthBackZ}
            interactive={interactive}
            onHoverChange={setIsHovered}
            onItemClick={onItemClick}
          />
        ))
      ) : (
        <div
          className={responsive ? 'orbit-scaling-container orbit-scaling-container--responsive' : 'orbit-scaling-container'}
          style={{
            width: responsive ? baseWidth : '100%',
            height: responsive ? baseWidth : '100%',
            transform: responsive ? `translate(-50%, -50%) scale(${scale})` : undefined,
          }}
        >
          <div className="orbit-rotation-wrapper" style={{ transform: `rotate(${rotation}deg)` }}>
            {items.map((item: any, index: number) => (
              <OrbitItemPath
                key={index}
                item={item}
                index={index}
                totalItems={items.length}
                path={path}
                itemSize={itemSize}
                rotation={rotation}
                progress={progress}
                fill={fill}
              />
            ))}
          </div>
        </div>
      )}

      {centerContent && (
        <div className="orbit-center-content">
          {centerContent}
        </div>
      )}
    </div>
  );
}
