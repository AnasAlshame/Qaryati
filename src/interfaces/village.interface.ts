import type { VILLAGE_NAME_TYPES } from '../models/village-name.model';

export type VillageNameType = (typeof VILLAGE_NAME_TYPES)[number];
export type ManageableVillageNameType = Exclude<VillageNameType, 'CURRENT'>;

export interface CreateVillageInput {
  currentNameAr: string;
  currentNameEn?: string;
  nameOrigin?: string | null;
  governorateId: string;
}

export interface UpdateVillageInput {
  currentNameAr?: string;
  currentNameEn?: string | null;
  nameOrigin?: string | null;
  governorateId?: string;
}

export interface ListVillagesInput {
  page: number;
  limit: number;
  search?: string;
  governorateId?: string;
  sort: 'name' | 'createdAt' | 'updatedAt';
  order: 'asc' | 'desc';
}

export interface VillageNameInput {
  name: string;
  language: string;
  type: ManageableVillageNameType;
}

export type UpdateVillageNameInput = Partial<VillageNameInput>;

export interface Pagination {
  page: number;
  limit: number;
  totalItems: number;
  totalPages: number;
}
