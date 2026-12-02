import React, { useRef, useState } from 'react';
import {
  motion,
  useMotionValue,
  useSpring,
  useTransform,
  useReducedMotion,
  type Variants,
} from 'motion/react';

interface TiltGlowCardProps {
  children: React.ReactNode;
  className?: string;
  id?: string;
  as?: 'article' | 'div';
  variants?: Variants;
  dataInkReveal?: boolean;
  maxTiltDeg?: number;
  hoverLiftPx?: number;
  hoverScale?: number;
  disabled?: boolean;
  glowTint?: 'gold' | 'subtle';
}

const SPRING_CONFIG = {
  stiffness: 280,
  damping: 22,
  mass: 0.55,
};

export const TiltGlowCard: React.FC<TiltGlowCardProps> = ({
  children,
  className = '',
  id,
  as = 'div',
  variants,
  dataInkReveal = false,
  maxTiltDeg = 4.5,
  hoverLiftPx = 5,
  hoverScale = 1.01,
  disabled = false,
  glowTint = 'gold',
}) => {
  const prefersReduced = useReducedMotion() ?? false;
  const isTiltEnabled = !prefersReduced && !disabled;
  const cardRef = useRef<HTMLElement | null>(null);
  const [hovered, setHovered] = useState(false);

  const normX = useMotionValue(0);
  const normY = useMotionValue(0);

  const rawRotateX = useTransform(normY, [-0.5, 0.5], [maxTiltDeg, -maxTiltDeg]);
  const rawRotateY = useTransform(normX, [-0.5, 0.5], [-maxTiltDeg, maxTiltDeg]);

  const rotateX = useSpring(rawRotateX, SPRING_CONFIG);
  const rotateY = useSpring(rawRotateY, SPRING_CONFIG);

  const sheenX = useTransform(normX, [-0.5, 0.5], ['15%', '85%']);
  const sheenY = useTransform(normY, [-0.5, 0.5], ['15%', '85%']);
  const sheenBackground = useTransform(
    [sheenX, sheenY],
    ([x, y]) =>
      `radial-gradient(360px circle at ${x} ${y}, rgba(216, 180, 103, 0.14), transparent 65%)`
  );

  const handlePointerMove = (e: React.PointerEvent<HTMLElement>) => {
    if (!isTiltEnabled || e.pointerType === 'touch') return;
    const node = cardRef.current;
    if (!node) return;
    const rect = node.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const px = Math.max(-0.5, Math.min(0.5, (e.clientX - rect.left) / rect.width - 0.5));
    const py = Math.max(-0.5, Math.min(0.5, (e.clientY - rect.top) / rect.height - 0.5));
    normX.set(px);
    normY.set(py);
  };

  const handlePointerEnter = (e: React.PointerEvent<HTMLElement>) => {
    if (e.pointerType === 'touch') return;
    setHovered(true);
  };

  const handlePointerLeave = () => {
    setHovered(false);
    normX.set(0);
    normY.set(0);
  };

  const glowClass = glowTint === 'subtle' ? 'hs-combo-card-glow' : 'hs-feature-card-glow';
  const MotionTag = as === 'article' ? motion.article : motion.div;

  return (
    <MotionTag
      ref={cardRef as React.RefObject<HTMLDivElement & HTMLElement>}
      id={id}
      data-ink-reveal={dataInkReveal ? 'true' : undefined}
      variants={variants}
      onPointerEnter={handlePointerEnter}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      whileHover={
        isTiltEnabled
          ? {
              y: -hoverLiftPx,
              scale: hoverScale,
              transition: { duration: 0.18, ease: [0.22, 1, 0.36, 1] },
            }
          : undefined
      }
      style={
        isTiltEnabled
          ? {
              transformPerspective: 960,
              rotateX,
              rotateY,
              transformStyle: 'preserve-3d',
            }
          : undefined
      }
      className={`relative ${glowClass} ${className}`}
    >
      {isTiltEnabled && (
        <motion.div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-[inherit] transition-opacity duration-200"
          style={{
            opacity: hovered ? 1 : 0,
            background: sheenBackground,
          }}
        />
      )}
      {children}
    </MotionTag>
  );
};
