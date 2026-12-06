import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { ItemIconWithPopup } from '@/components/item/ItemIconWithPopup';
import { GoldPrice } from '@/components/GoldPrice';
import { itemNameClass } from '@/itemUtils';
import { playerAccessibleItemOffers } from '@/utils/publicItemCosts';
import { vendorCreatureWithRecordedLocation } from '@/components/item/vendorCreature';
import type {
  GetItemListSourcesQuery,
  ItemListEntryFragment,
} from '@/__generated__/graphql';

type ItemSources = NonNullable<
  NonNullable<GetItemListSourcesQuery['items']>['nodes']
>[number];

type VendorSources = {
  nodes?: Array<{
    price: number;
    requiredItems?: Array<{
      count: number;
      item?: { id: string; name: string } | null;
    }> | null;
    creatures?: Array<{
      id: string;
      name: string;
      spawns?: Array<{ id: string }> | null;
    }> | null;
  } | null> | null;
} | null;

export const ItemListEntry = ({
  item,
  sources,
  vendorSources,
}: {
  item: ItemListEntryFragment;
  sources?: ItemSources | null;
  vendorSources?: VendorSources;
}): ReactElement => {
  const { t } = useTranslation(['enums', 'pages']);
  const allStats = item.stats
    .map((stat) => `${stat.value} ${t(`enums:stat.${stat.stat}`)}`)
    .join(' · ');
  const stats = item.stats
    .slice(0, 2)
    .map((stat) => `${stat.value} ${t(`enums:stat.${stat.stat}`)}`)
    .join(' · ');
  const publicVendorCosts = playerAccessibleItemOffers(
    vendorSources?.nodes?.filter((offer): offer is NonNullable<typeof offer> =>
      Boolean(offer),
    ),
  );
  const publicPurchaseOffers = playerAccessibleItemOffers(
    sources?.usedToPurchase?.nodes,
  );

  return (
    <tr>
      <td className="is-hidden-touch">
        <ItemIconWithPopup item={item} />
      </td>
      <td>
        <Link to={`/item/${item.id}`}>
          <div className={`${itemNameClass(item)} has-text-weight-semibold`}>
            {item.name}
          </div>
        </Link>
        {sources != null &&
          (Boolean(sources.rewardedFromQuests?.totalCount) ||
            Boolean(sources.rewardedFromChapters?.totalCount) ||
            Boolean(sources.dropsFromCreatures?.totalCount) ||
            Boolean(sources.dropsFromGameObjects?.totalCount) ||
            Boolean(sources.usedToPurchase?.totalCount)) && (
            <div
              className="item-list-sources"
              aria-label={t('pages:items.sources')}
            >
              {sources.rewardedFromQuests?.totalCount ? (
                <span>
                  <span className="item-list-source-label">
                    {t('pages:items.questSource')}:
                  </span>{' '}
                  {sources.rewardedFromQuests.nodes?.map((quest, index) => (
                    <span key={quest.id}>
                      {index > 0 && ', '}
                      <Link to={`/quest/${quest.id}`}>{quest.name}</Link>
                    </span>
                  ))}
                  {sources.rewardedFromQuests.totalCount >
                    (sources.rewardedFromQuests.nodes?.length ?? 0) && (
                    <Link
                      className="ml-1"
                      to={`/item/${item.id}/quests`}
                      aria-label={t('pages:items.moreQuestSources', {
                        count:
                          sources.rewardedFromQuests.totalCount -
                          (sources.rewardedFromQuests.nodes?.length ?? 0),
                      })}
                    >
                      +
                      {sources.rewardedFromQuests.totalCount -
                        (sources.rewardedFromQuests.nodes?.length ?? 0)}
                    </Link>
                  )}
                </span>
              ) : null}
              {sources.rewardedFromChapters?.totalCount ? (
                <span>
                  <span className="item-list-source-label">
                    {t('pages:items.influenceSource')}:
                  </span>{' '}
                  {sources.rewardedFromChapters.nodes?.map((chapter, index) => (
                    <span key={chapter.id}>
                      {index > 0 && ', '}
                      <Link
                        to={`/item/${item.id}/chapters#chapter-${chapter.id}`}
                      >
                        {chapter.name ||
                          t('pages:itemSources.chapterWithoutName', {
                            chapterId: chapter.id,
                          })}
                      </Link>
                    </span>
                  ))}
                  {sources.rewardedFromChapters.totalCount >
                    (sources.rewardedFromChapters.nodes?.length ?? 0) && (
                    <Link
                      className="ml-1"
                      to={`/item/${item.id}/chapters`}
                      aria-label={t('pages:items.moreInfluenceSources', {
                        count:
                          sources.rewardedFromChapters.totalCount -
                          (sources.rewardedFromChapters.nodes?.length ?? 0),
                      })}
                    >
                      +
                      {sources.rewardedFromChapters.totalCount -
                        (sources.rewardedFromChapters.nodes?.length ?? 0)}
                    </Link>
                  )}
                </span>
              ) : null}
              {sources.dropsFromCreatures?.totalCount ? (
                <Link to={`/item/${item.id}/drops/creatures`}>
                  {t('pages:items.creatureDropSource', {
                    count: sources.dropsFromCreatures.totalCount,
                  })}
                </Link>
              ) : null}
              {sources.dropsFromGameObjects?.totalCount ? (
                <Link to={`/item/${item.id}/drops/objects`}>
                  {t('pages:items.gameObjectDropSource', {
                    count: sources.dropsFromGameObjects.totalCount,
                  })}
                </Link>
              ) : null}
              {publicPurchaseOffers.length > 0 ? (
                <Link to={`/item/${item.id}/purchase`}>
                  {t('pages:items.purchaseSourceLabel')}
                </Link>
              ) : null}
            </div>
          )}
        {publicVendorCosts.length > 0 && (
          <div className="item-list-vendor-costs">
            <span className="item-list-source-label">
              {t('pages:equipment.recordedVendorCosts')}:
            </span>{' '}
            {publicVendorCosts.slice(0, 2).map((vendor, index) => {
              const creature = vendorCreatureWithRecordedLocation(
                vendor.creatures,
              );
              return (
                <span key={`${item.id}-vendor-cost-${index}`}>
                  {index > 0 && ' · '}
                  {vendor.price > 0 ? <GoldPrice price={vendor.price} /> : null}
                  {(vendor.requiredItems ?? []).map(
                    ({ count, item: currency }, costIndex) => (
                      <span key={currency?.id ?? costIndex}>
                        {(vendor.price > 0 || costIndex > 0) && ' + '}
                        {currency && (
                          <Link to={`/item/${currency.id}`}>
                            {currency.name} ×{count.toLocaleString()}
                          </Link>
                        )}
                      </span>
                    ),
                  )}
                  {vendor.price === 0 &&
                  (vendor.requiredItems?.length ?? 0) === 0
                    ? t('pages:equipment.costNotListed')
                    : null}
                  {' · '}
                  {creature ? (
                    <Link to={`/creature/${creature.id}`}>{creature.name}</Link>
                  ) : (
                    <Link to={`/item/${item.id}`}>
                      {t('pages:equipment.vendorListing')}
                    </Link>
                  )}
                </span>
              );
            })}
            {' · '}
            <Link to={`/item/${item.id}`}>
              {t('pages:equipment.viewSellers')}
            </Link>
          </div>
        )}
      </td>
      <td className="is-hidden-touch">{t(`enums:itemType.${item.type}`)}</td>
      <td className="is-hidden-touch">{t(`enums:itemSlot.${item.slot}`)}</td>
      <td>
        <span className={itemNameClass({ rarity: item.rarity })}>
          {t(`enums:itemRarity.${item.rarity}`)}
        </span>
      </td>
      <td>{item.levelRequirement || 0}</td>
      <td>{item.renownRankRequirement || 0}</td>
      <td>{item.itemLevel || 0}</td>
      <td className="is-hidden-touch" title={allStats}>
        {stats || 0}
        {item.stats.length > 2 && ` +${item.stats.length - 2}`}
      </td>
    </tr>
  );
};
