import type { CatalogImageKey, CatalogItem } from './venueCatalog';
import {
  getTransformedImage,
  getTransformedImageUrl,
  type ImageTransformPreset,
  type TransformedImageAsset,
} from './imageTransform';
import { DISH_IMAGE_REGISTRY } from './dishImages';

export interface ResolvedDishPicture {
  src: string;
  webpSrcSet?: string;
}

export function resolveCatalogImage(
  key: CatalogImageKey,
  preset: ImageTransformPreset = 'thumb'
): string {
  return getTransformedImageUrl(key, preset);
}

export function resolveCatalogPicture(
  key: CatalogImageKey,
  preset: ImageTransformPreset = 'thumb'
): TransformedImageAsset {
  return getTransformedImage(key, preset);
}

/**
 * Resolves the matched cafe-grade responsive WebP asset for each menu dish
 * while keeping explicit admin imageUrl uploads highest priority.
 */
export function resolveCatalogDishPicture(
  item: Pick<CatalogItem, 'id' | 'name' | 'chapter' | 'imageKey' | 'imageUrl'>
): ResolvedDishPicture | undefined {
  if (item.imageUrl && item.imageUrl.trim()) {
    return { src: item.imageUrl.trim() };
  }

  const bespokeAsset = DISH_IMAGE_REGISTRY[item.id];
  if (bespokeAsset) {
    return {
      src: bespokeAsset.src,
      webpSrcSet: bespokeAsset.webpSrcSet,
    };
  }

  return undefined;
}

/**
 * Resolves a single preview URL for Admin Portal thumbnails and menu cards.
 */
export function resolveCatalogDishImage(
  item: Pick<CatalogItem, 'id' | 'name' | 'chapter' | 'imageKey' | 'imageUrl'>
): string | undefined {
  return resolveCatalogDishPicture(item)?.src;
}

export const tandooriImg = getTransformedImageUrl('tandoor', 'thumb');
