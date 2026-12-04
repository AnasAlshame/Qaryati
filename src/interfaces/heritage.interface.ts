import type { HERITAGE_CATEGORIES } from '../models/heritage-item.model';
import type { SourceReference } from './source-reference.interface';

export type HeritageCategory = (typeof HERITAGE_CATEGORIES)[number];

export interface CreateHeritageItemInput {
  villageId: string;
  category: HeritageCategory;
  name: string;
  description?: string | null;
  sources?: SourceReference[];
}

export interface ListHeritageItemsInput {
  page: number;
  limit: number;
  category?: HeritageCategory;
}
