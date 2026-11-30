import type { Sequelize, Transaction } from 'sequelize';
import { sequelize } from '../config/database';
import type { AuditActor } from '../interfaces/audit.interface';
import { AuditService, auditService } from './audit.service';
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
    private readonly audit: AuditService = auditService,
    private readonly database: Sequelize = sequelize,
  ) {}

  private async assertVillageExists(
    villageId: string,
    transaction?: Transaction,
  ): Promise<void> {
    const village = transaction
      ? await this.repository.findVillageById(villageId, { transaction })
      : await this.repository.findVillageById(villageId);

    if (!village) {
      throw new NotFoundError(
        'Village not found',
        'VILLAGE_NOT_FOUND',
      );
    }
  }

  private async findFacilityOrThrow(
    facilityId: string,
    transaction?: Transaction,
  ): Promise<Facility> {
    const facility = transaction
      ? await this.repository.findById(facilityId, {
          transaction,
          lock: transaction.LOCK.UPDATE,
        })
      : await this.repository.findById(facilityId);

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

  async create(input: CreateFacilityInput, actor: AuditActor) {
    return this.database.transaction(async (transaction) => {
      await this.assertVillageExists(input.villageId, transaction);

      const facility = await this.repository.createFacility(
        {
          villageId: input.villageId,
          nameAr: input.nameAr,
          nameEn: input.nameEn ?? null,
          category: input.category,
          description: input.description ?? null,
          addressAr: input.addressAr ?? null,
          contactPhone: input.contactPhone ?? null,
        },
        { transaction },
      );
      const after = serializeFacility(facility);
      await this.audit.record(
        {
          actor,
          action: 'CREATE',
          entityType: 'Facility',
          entityId: facility.id,
          villageId: facility.villageId,
          after,
        },
        transaction,
      );
      return after;
    });
  }

  async update(
    facilityId: string,
    input: UpdateFacilityInput,
    actor: AuditActor,
  ) {
    return this.database.transaction(async (transaction) => {
      const facility = await this.findFacilityOrThrow(facilityId, transaction);
      const before = serializeFacility(facility);

      const updated = await this.repository.updateFacility(facility, input, { transaction });
      const after = serializeFacility(updated);
      await this.audit.record(
        {
          actor,
          action: 'UPDATE',
          entityType: 'Facility',
          entityId: facilityId,
          villageId: facility.villageId,
          before,
          after,
        },
        transaction,
      );
      return after;
    });
  }

  async delete(facilityId: string, actor: AuditActor): Promise<void> {
    await this.database.transaction(async (transaction) => {
      const facility = await this.findFacilityOrThrow(facilityId, transaction);
      const before = serializeFacility(facility);

      await this.repository.deleteFacility(facility, { transaction });
      await this.audit.record(
        {
          actor,
          action: 'DELETE',
          entityType: 'Facility',
          entityId: facilityId,
          villageId: facility.villageId,
          before,
        },
        transaction,
      );
    });
  }
}

export const facilityService = new FacilityService();
