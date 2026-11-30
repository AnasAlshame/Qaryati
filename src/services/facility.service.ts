import { NotFoundError } from '../errors/app-error';
import type { FacilityCategory } from '../models';
import { Facility } from '../models';
import {
  FacilityRepository,
  facilityRepository,
} from '../repositories/facility.repository';

export interface CreateFacilityInput {
  villageId: string;
  nameAr: string;
  nameEn?: string | null;
  category: FacilityCategory;
  description?: string | null;
  addressAr?: string | null;
  contactPhone?: string | null;
}

export type UpdateFacilityInput = Partial<
  Omit<CreateFacilityInput, 'villageId'>
>;

export interface ListFacilitiesInput {
  villageId: string;
  page: number;
  limit: number;
  category?: FacilityCategory;
}

const serializeFacility = (facility: Facility) => ({
  id: facility.id,
  villageId: facility.villageId,
  nameAr: facility.nameAr,
  nameEn: facility.nameEn,
  category: facility.category,
  description: facility.description,
  addressAr: facility.addressAr,
  contactPhone: facility.contactPhone,
  createdAt: facility.createdAt,
  updatedAt: facility.updatedAt,
});

export class FacilityService {
  constructor(
    private readonly repository: FacilityRepository =
      facilityRepository,
  ) {}

  private async assertVillageExists(
    villageId: string,
  ): Promise<void> {
    const village =
      await this.repository.findVillageById(villageId);

    if (!village) {
      throw new NotFoundError(
        'Village not found',
        'VILLAGE_NOT_FOUND',
      );
    }
  }

  private async findFacilityOrThrow(
    facilityId: string,
  ): Promise<Facility> {
    const facility =
      await this.repository.findById(facilityId);

    if (!facility) {
      throw new NotFoundError(
        'Facility not found',
        'FACILITY_NOT_FOUND',
      );
    }

    return facility;
  }

  async list(options: ListFacilitiesInput) {
    const {
      villageId,
      page,
      limit,
      category,
    } = options;

    await this.assertVillageExists(villageId);

    const offset = (page - 1) * limit;

    const { rows, count } =
      await this.repository.findPageByVillage(
        villageId,
        {
          offset,
          limit,
          ...(category ? { category } : {}),
        },
      );

    return {
      facilities: rows.map(serializeFacility),
      pagination: {
        page,
        limit,
        totalItems: count,
        totalPages: Math.ceil(count / limit),
      },
    };
  }

  async getById(facilityId: string) {
    const facility =
      await this.findFacilityOrThrow(facilityId);

    return serializeFacility(facility);
  }

  async create(input: CreateFacilityInput) {
    await this.assertVillageExists(input.villageId);

    const facility =
      await this.repository.createFacility({
        villageId: input.villageId,
        nameAr: input.nameAr,
        nameEn: input.nameEn ?? null,
        category: input.category,
        description: input.description ?? null,
        addressAr: input.addressAr ?? null,
        contactPhone: input.contactPhone ?? null,
      });

    return serializeFacility(facility);
  }

  async update(
    facilityId: string,
    input: UpdateFacilityInput,
  ) {
    const facility =
      await this.findFacilityOrThrow(facilityId);

    const updated =
      await this.repository.updateFacility(
        facility,
        input,
      );

    return serializeFacility(updated);
  }

  async delete(facilityId: string): Promise<void> {
    const facility =
      await this.findFacilityOrThrow(facilityId);

    await this.repository.deleteFacility(facility);
  }
}

export const facilityService = new FacilityService();
