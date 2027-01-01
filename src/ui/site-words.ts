/** A site's goods in words (02 § What a site has and lacks): the world map's region panel and the supplies page say the same line. */

import type { Registry } from '@core/registry';
import { SIGNATURE_LIKELY, type SiteSignature } from '@systems/embark';
import type { Strings } from './strings';

/** The goods in their order, each by its word or its material's name, one the map gets only by a roll "likely"; "none" for none. */
export function goodsText(strings: Strings, registry: Registry, goods: readonly string[]): string {
  if (goods.length === 0) return strings.get('ui.site.none');
  return goods.map((good) => {
    const word = strings.has(`ui.site.good.${good}`) ? strings.get(`ui.site.good.${good}`) : (registry.table<{ id: string; name?: string }>('materials').byId(good)?.name ?? good);
    return SIGNATURE_LIKELY.includes(good) ? strings.get('ui.site.likely', { good: word }) : word;
  }).join(', ');
}

/** "Scarce here (dear from caravans): wood, clay, honey, peat." */
export function scarceText(strings: Strings, registry: Registry, signature: SiteSignature): string {
  return strings.get('ui.site.scarce', { list: goodsText(strings, registry, signature.lacks) });
}
