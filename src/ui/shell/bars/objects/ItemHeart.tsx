/**
 * The hearts of the object shelf (`state/shelf-favourites.ts`). `CardHeart` stands over a card's top
 * left corner: a button on the armed card, a small mark on a hearted one, nothing on the rest.
 * `HeartButton` is the round one beside the upright panel's folded card.
 */
import { useT } from '../../../../i18n/context';
import { useShelfFavourites } from '../../../../state/shelf-favourites';
import { usePx } from '../../../design/scale';
import { ACTIVE, PLATE } from '../../../design/tokens';
import { HeartIcon } from '../../../primitives/line-glyphs';
import { RoundPlateButton } from '../RoundPlateButton';
import { ROW } from './object-shelf';

/** The heart button's side and the mark's, as shares of the card, and how far in from its corner. */
const CARD_HEART = { button: 0.32, mark: 0.2, inset: 0.05, least: 24 } as const;

export function HeartButton({ id, size }: { id: string; size: number }) {
  const t = useT();
  const hearted = useShelfFavourites((s) => s.hearts.includes(id));
  const toggle = useShelfFavourites((s) => s.toggleHeart);
  return (
    <RoundPlateButton size={size} fill={hearted ? ACTIVE : PLATE} aria-label={t('shelf.heart')} aria-pressed={hearted}
      data-testid="shell-item-heart" onClick={() => toggle(id)}
      style={{ alignItems: 'center', justifyContent: 'center' }}>
      <HeartIcon size={size * 0.56} filled={hearted} />
    </RoundPlateButton>
  );
}

/** Follows its card in a flex row and takes no room there, so the card's own place is unchanged. */
export function CardHeart({ id, armed }: { id: string; armed: boolean }) {
  const { px } = usePx();
  const hearted = useShelfFavourites((s) => s.hearts.includes(id));
  if (!armed && !hearted) return null;
  const card = px(ROW.card), inset = card * CARD_HEART.inset;
  return (
    <span style={{ position: 'relative', width: 0, height: 0, flex: 'none', alignSelf: 'flex-start', zIndex: 1 }}>
      <span style={{ position: 'absolute', left: inset - card, top: inset, display: 'flex', color: ACTIVE, ...(armed ? {} : { pointerEvents: 'none' }) }}>
        {armed ? <HeartButton id={id} size={Math.max(CARD_HEART.least, card * CARD_HEART.button)} />
          : <span data-testid="shell-item-hearted" aria-hidden style={{ display: 'flex' }}><HeartIcon size={card * CARD_HEART.mark} filled /></span>}
      </span>
    </span>
  );
}
