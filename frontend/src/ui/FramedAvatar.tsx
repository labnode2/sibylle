// An avatar in the frame its member chose in the collection (`frame-ink`, `frame-indigo`,
// `frame-double`, `frame-dotted`, `frame-vine`, `frame-flowers`, `frame-gold`), or none, and
// with the animation they chose around it (`animation-sun`, `animation-shine`,
// `animation-sparkles`, `animation-flowers`, and `animation-paparazzi`, which only la roue de la
// fortune's Scoop gives), or none. Without animations (.reduce-motion,
// prefers-reduced-motion), the animation stands still.
import type { CSSProperties } from 'react';

import { PixelImage, type PixelImageData } from './PixelImage';
import styles from './framed.module.css';

const FRAMES: Record<string, string | undefined> = {
  'frame-ink': styles.ink,
  'frame-indigo': styles.indigo,
  'frame-double': styles.double,
  'frame-dotted': styles.dotted,
  'frame-vine': styles.vine,
  'frame-flowers': styles.floral,
  'frame-gold': styles.gold,
};

const ANIMATIONS: Record<string, string | undefined> = {
  'animation-sun': styles.sun,
  'animation-shine': styles.shine,
  'animation-sparkles': styles.sparkles,
  'animation-flowers': styles.blossom,
  'animation-paparazzi': styles.paparazzi,
};

/** The things drawn around the avatar by some animations, four each, each moving in turn: the
 *  sparks of `animation-sparkles`, the flowers of `animation-flowers`, the camera flashes of
 *  `animation-paparazzi`. */
const PARTICLES: Record<string, string | undefined> = {
  'animation-sparkles': styles.spark,
  'animation-flowers': styles.bloom,
  'animation-paparazzi': styles.flash,
};
const PARTICLE_COUNT = 4;

export function FramedAvatar({
  image,
  frame,
  animation,
  size,
  label,
  compact = false,
}: {
  image: PixelImageData;
  frame?: string | null;
  animation?: string | null;
  size: number;
  label?: string;
  /** In a list or a ranking: the avatar keeps its place, `size` square, and a thinner frame is
   *  drawn around it over the room it leaves, as the animations are, so that the avatars and
   *  the pseudos of a list line up whether a member wears one or not. */
  compact?: boolean;
}) {
  const frameStyle = frame ? FRAMES[frame] : undefined;
  const animationStyle = animation ? ANIMATIONS[animation] : undefined;
  const pixels = <PixelImage image={image} size={size} label={label} />;
  // The drawn frames' pixels: 1 px around small avatars, 2 px around the press card's.
  const scale = { '--frame-px': size >= 96 ? '2px' : '1px' } as CSSProperties;
  const framed = frameStyle ? (
    <span className={`${styles.frame} ${frameStyle}`} style={scale}>
      {pixels}
    </span>
  ) : (
    pixels
  );
  const particle = animation ? PARTICLES[animation] : undefined;
  const worn = animationStyle ? (
    <span className={`${styles.animated} ${animationStyle}`}>
      {framed}
      {particle &&
        Array.from({ length: PARTICLE_COUNT }, (_, index) => (
          <span key={index} className={particle} data-n={index} aria-hidden="true" />
        ))}
    </span>
  ) : (
    framed
  );
  if (!compact) return worn;
  return (
    <span className={styles.compact} style={{ width: size, height: size }}>
      {worn}
    </span>
  );
}

/** A member's avatar in a list or a ranking, in the frame and with the animation of their press
 *  card, chosen in « Ma collection ». */
export function MemberAvatar({
  member,
  size,
}: {
  member: { avatar: PixelImageData; frame?: string | null; animation?: string | null };
  size: number;
}) {
  return (
    <FramedAvatar
      image={member.avatar}
      frame={member.frame}
      animation={member.animation}
      size={size}
      compact
    />
  );
}
