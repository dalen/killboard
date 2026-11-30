import { compile } from 'sass';
import { describe, expect, it } from 'vitest';

const css = compile('src/components/guild/GuildInfo.scss', {
  style: 'compressed',
}).css;

describe('Guild Feud identity card layout', () => {
  it('keeps expanded About crests at the top beside the guild name', () => {
    const normalizedCss = css.replaceAll(/\s/g, '');

    expect(normalizedCss).toContain(
      '.guild-profile-card.warhammer-identity-frame{align-items:start;display:grid}',
    );
  });
});
