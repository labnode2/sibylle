// Who drew a Pixel mystère drawing, as on a label in a museum: their avatar in the frame and with
// the animation of their press card, their pseudo, then the description they gave the drawing, if
// any, as typed (plain text, its line breaks kept). On the plaque under the drawing in play
// (PixelMysterePage) and on the labels of the museum (PixelMuseumPage), under the word.
import type { MemberPublic } from '../../../api/types';
import { FramedAvatar } from '../../../ui/FramedAvatar';
import styles from '../games.module.css';

export function PlaqueAuthor({
  author,
  description,
}: {
  author: MemberPublic;
  description: string | null;
}) {
  return (
    <div className={styles.plaqueAuthor}>
      <span className={styles.plaqueAvatar}>
        <FramedAvatar
          image={author.avatar}
          frame={author.frame ?? null}
          animation={author.animation ?? null}
          size={48}
        />
      </span>
      <div className={styles.plaqueText}>
        <span className={styles.plaqueName}>{author.pseudo}</span>
        {description && <p className={styles.plaqueDescription}>{description}</p>}
      </div>
    </div>
  );
}
