import {
  col,
  fn,
  Includeable,
  literal,
  Op,
  Order,
  Transaction,
  where,
} from 'sequelize';
import { sequelize } from '../config/database';
import {
  Governorate,
  initializeModels,
  LocalAuthority,
  Village,
  VillageName,
  VILLAGE_NAME_TYPES,
} from '../models';
import type {
  ListVillagesInput,
  VillageNameType,
} from '../interfaces/village.interface';

interface QueryOptions {
  transaction?: Transaction;
  lock?: Transaction['LOCK'][keyof Transaction['LOCK']];
}

interface DuplicateVillageOptions extends QueryOptions {
  excludeVillageId?: string;
}

interface PageOptions extends Omit<ListVillagesInput, 'page'> {
  offset: number;
}

export class VillageRepository {
  private initializeModels(): void {
    initializeModels(sequelize);
  }

  private getVillageIncludes(): Includeable[] {
    this.initializeModels();
    return [
      {
        model: Governorate,
        as: 'governorate',
        attributes: ['id', 'nameAr', 'nameEn'],
      },
      {
        model: LocalAuthority,
        as: 'localAuthority',
        attributes: ['id', 'nameAr', 'nameEn', 'authorityType'],
        required: false,
      },
      {
        model: VillageName,
        as: 'names',
        attributes: ['id', 'name', 'language', 'type', 'createdAt', 'updatedAt'],
      },
    ];
  }

  findGovernorateById(id: string, options: QueryOptions = {}) {
    this.initializeModels();
    return Governorate.findByPk(id, options);
  }

  findLocalAuthorityById(id: string, options: QueryOptions = {}) {
    this.initializeModels();
    return LocalAuthority.findByPk(id, options);
  }

  async findPage({
    offset,
    limit,
    search,
    governorateId,
    localAuthorityId,
    sort,
    order,
  }: PageOptions): Promise<{ rows: Village[]; count: number }> {
    this.initializeModels();

    const villageWhere = {
      ...(governorateId ? { governorateId } : {}),
      ...(localAuthorityId ? { localAuthorityId } : {}),
    };
    // Treat user input as literal text, not as PostgreSQL LIKE wildcards.
    const searchPattern = search ? `%${search.replace(/[%_\\]/g, '\\$&')}%` : undefined;
    const searchInclude: Includeable[] = searchPattern
      ? [
          {
            model: VillageName,
            as: 'names',
            attributes: [],
            required: true,
            where: {
              type: {
                [Op.in]: Array.from(VILLAGE_NAME_TYPES),
              },
              name: { [Op.iLike]: searchPattern },
            },
          },
        ]
      : [];

    const safeSortExpressions = {
      name: literal(`(
        SELECT current_name."name"
        FROM "village_names" AS current_name
        WHERE current_name."village_id" = "Village"."id"
          AND current_name."type" = 'CURRENT'
          AND current_name."language" = 'ar'
        LIMIT 1
      )`),
      createdAt: col('Village.created_at'),
      updatedAt: col('Village.updated_at'),
    };
    const sortExpression = safeSortExpressions[sort];
    const sortDirection = order === 'desc' ? 'DESC' : 'ASC';
    const pageOrder: Order = [
      [sortExpression, sortDirection],
      ['id', 'ASC'],
    ];

    const page = await Village.findAndCountAll({
      attributes: ['id'],
      where: villageWhere,
      include: searchInclude,
      distinct: true,
      col: 'id',
      limit,
      offset,
      order: pageOrder,
    });
    const ids = page.rows.map((village) => village.id);

    if (ids.length === 0) return { rows: [], count: page.count };

    const rows = await Village.findAll({
      where: { id: { [Op.in]: ids } },
      include: this.getVillageIncludes(),
      order: [
        ...pageOrder,
        [{ model: VillageName, as: 'names' }, 'type', 'ASC'],
        [{ model: VillageName, as: 'names' }, 'language', 'ASC'],
      ],
    });

    return { rows, count: page.count };
  }

  findById(id: string, options: QueryOptions = {}) {
    return Village.findByPk(id, {
      include: this.getVillageIncludes(),
      order: [
        [{ model: VillageName, as: 'names' }, 'type', 'ASC'],
        [{ model: VillageName, as: 'names' }, 'language', 'ASC'],
      ],
      ...options,
    });
  }

  findEntityById(id: string, options: QueryOptions = {}) {
    this.initializeModels();
    return Village.findByPk(id, options);
  }

  findCurrentName(villageId: string, language: string, options: QueryOptions = {}) {
    this.initializeModels();
    return VillageName.findOne({
      where: { villageId, language, type: 'CURRENT' },
      ...options,
    });
  }

  findDuplicateByArabicName(
    name: string,
    governorateId: string,
    options: DuplicateVillageOptions = {},
  ) {
    this.initializeModels();
    const villageWhere = options.excludeVillageId
      ? { governorateId, id: { [Op.ne]: options.excludeVillageId } }
      : { governorateId };

    return VillageName.findOne({
      where: {
        type: 'CURRENT',
        language: 'ar',
        [Op.and]: where(fn('lower', col('VillageName.name')), name.toLowerCase()),
      },
      include: [
        {
          model: Village,
          as: 'village',
          attributes: ['id'],
          required: true,
          where: villageWhere,
        },
      ],
      transaction: options.transaction,
    });
  }

  createVillage(
    values: { governorateId: string; localAuthorityId: string | null; nameOrigin: string | null },
    options: QueryOptions = {},
  ) {
    this.initializeModels();
    return Village.create(values, options);
  }

  createNames(
    values: Array<{
      villageId: string;
      name: string;
      language: string;
      type: VillageNameType;
    }>,
    options: QueryOptions = {},
  ) {
    this.initializeModels();
    return VillageName.bulkCreate(values, options);
  }

  updateVillage(
    village: Village,
    values: Partial<Pick<Village, 'nameOrigin' | 'governorateId' | 'localAuthorityId'>>,
    options: QueryOptions = {},
  ) {
    return village.update(values, options);
  }

  async upsertCurrentName(
    villageId: string,
    language: string,
    name: string,
    options: QueryOptions = {},
  ) {
    this.initializeModels();
    const currentName = await this.findCurrentName(villageId, language, options);
    if (currentName) return currentName.update({ name }, options);

    return VillageName.create(
      { villageId, language, name, type: 'CURRENT' },
      options,
    );
  }

  deleteCurrentName(villageId: string, language: string, options: QueryOptions = {}) {
    this.initializeModels();
    return VillageName.destroy({
      where: { villageId, language, type: 'CURRENT' },
      ...options,
    });
  }

  /**
   * Counts every row that `ON DELETE CASCADE` will remove with this village, so the
   * deletion's audit entry records exactly what disappeared. One parameterized raw SQL
   * statement (a single round trip, inside the caller's transaction) is clearer here
   * than eleven ORM count queries.
   */
  async countDependents(villageId: string, options: QueryOptions = {}) {
    const [rows] = await sequelize.query(
      `SELECT
         (SELECT count(*) FROM village_names         WHERE village_id = :villageId)::int AS "villageNames",
         (SELECT count(*) FROM geographies           WHERE village_id = :villageId)::int AS "geographies",
         (SELECT count(*) FROM nearby_places         WHERE village_id = :villageId)::int AS "nearbyPlaces",
         (SELECT count(*) FROM population_records    WHERE village_id = :villageId)::int AS "populationRecords",
         (SELECT count(*) FROM historical_overviews  WHERE village_id = :villageId)::int AS "historicalOverviews",
         (SELECT count(*) FROM historical_events     WHERE village_id = :villageId)::int AS "historicalEvents",
         (SELECT count(*) FROM heritage_items        WHERE village_id = :villageId)::int AS "heritageItems",
         (SELECT count(*) FROM landmarks             WHERE village_id = :villageId)::int AS "landmarks",
         (SELECT count(*) FROM agricultural_products WHERE village_id = :villageId)::int AS "agriculturalProducts",
         (SELECT count(*) FROM economic_activities   WHERE village_id = :villageId)::int AS "economicActivities",
         (SELECT count(*) FROM facilities            WHERE village_id = :villageId)::int AS "facilities",
         (SELECT count(*) FROM nearby_places         WHERE related_village_id = :villageId)::int AS "unlinkedNearbyReferences"`,
      { replacements: { villageId }, transaction: options.transaction },
    );
    return rows[0] as Record<string, number>;
  }

  deleteVillage(village: Village, options: QueryOptions = {}) {
    return village.destroy(options);
  }

}

export const villageRepository = new VillageRepository();
