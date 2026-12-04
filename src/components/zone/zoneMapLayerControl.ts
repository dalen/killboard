export type ZoneMapLayerControlIcon = {
  url: string;
  className?: string;
};

const escapeHtml = (value: string): string =>
  value.replace(/[&<>"']/g, (character) => {
    switch (character) {
      case '&':
        return '&amp;';
      case '<':
        return '&lt;';
      case '>':
        return '&gt;';
      case '"':
        return '&quot;';
      case "'":
        return '&#39;';
      default:
        return character;
    }
  });

/** Leaflet layer names are inserted as HTML, so escape translated labels. */
export const zoneMapLayerControlName = (
  label: string,
  icons: readonly ZoneMapLayerControlIcon[],
): string => {
  const iconMarkup = icons
    .map(({ url, className }) => {
      const classes = ['zone-map-layer-control-icon', className]
        .filter(Boolean)
        .join(' ');
      return `<img class="${escapeHtml(classes)}" src="${escapeHtml(url)}" alt="" aria-hidden="true" width="22" height="22">`;
    })
    .join('');

  return `<span class="zone-map-layer-control-label">${iconMarkup}<span>${escapeHtml(label)}</span></span>`;
};
