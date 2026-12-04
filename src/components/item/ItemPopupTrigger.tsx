import { type ReactElement, useState } from 'react';
import type { Placement } from 'tippy.js';
import { HoverPopupTrigger } from '@/components/global/HoverPopupTrigger';
import { ItemPopup } from '@/components/item/ItemPopup';

export const ItemPopupTrigger = ({
  itemId,
  children,
  placement = 'top',
  offset,
  lazy = false,
}: {
  itemId: string;
  children: ReactElement;
  placement?: Placement;
  offset?: [number, number];
  /** Load the item details on first hover instead of when the trigger mounts. */
  lazy?: boolean;
}): ReactElement => {
  const [shown, setShown] = useState(!lazy);
  return (
    <HoverPopupTrigger
      placement={placement}
      offset={offset}
      onShow={lazy ? () => setShown(true) : undefined}
      content={shown ? <ItemPopup itemId={itemId} /> : null}
    >
      {children}
    </HoverPopupTrigger>
  );
};
