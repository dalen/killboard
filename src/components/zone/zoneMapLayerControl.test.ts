import { describe, expect, it } from 'vitest';
import { zoneMapLayerControlName } from './zoneMapLayerControl';

describe('zone map layer control labels', () => {
  it('shows actual map icons beside the escaped layer label', () => {
    expect(
      zoneMapLayerControlName('Order Public Quests', [
        {
          url: '/images/maps/icons/map/PQ.webp',
          className: 'zone-map-layer-control-icon--order',
        },
      ]),
    ).toBe(
      '<span class="zone-map-layer-control-label"><img class="zone-map-layer-control-icon zone-map-layer-control-icon--order" src="/images/maps/icons/map/PQ.webp" alt="" aria-hidden="true" width="22" height="22"><span>Order Public Quests</span></span>',
    );
  });

  it('escapes translated labels and icon URLs before Leaflet inserts the name', () => {
    expect(
      zoneMapLayerControlName('<script>alert("x")</script>', [
        { url: '/icons/"bad".webp' },
      ]),
    ).toContain('src="/icons/&quot;bad&quot;.webp" alt="" aria-hidden="true"');
    expect(
      zoneMapLayerControlName('<script>alert("x")</script>', []),
    ).toContain('&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;');
  });
});
