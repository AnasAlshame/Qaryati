const { Op, fn, col, where, literal } = require('sequelize');
const { sequelize } = require('../../config/database');
const {
  initializeVillageModels,
  Governorate,
  Village,
  VillageName,
} = require('./models');

class VillageRepository {
  initializeModels() {
    initializeVillageModels(sequelize);
  }

  getVillageIncludes() {
    this.initializeModels();
    return [
      {
        model: Governorate,
        as: 'governorate',
        attributes: ['id', 'nameAr', 'nameEn'],
      },
      {
        model: VillageName,
        as: 'names',
        attributes: ['id', 'name', 'language', 'type', 'createdAt', 'updatedAt'],
      },
    ];
  }

  findGovernorateById(id, options = {}) {
    this.initializeModels();
    return Governorate.findByPk(id, options);
  }

  findAll(options = {}) {
    return Village.findAll({
      include: this.getVillageIncludes(),
      order: [
        ['createdAt', 'ASC'],
        [{ model: VillageName, as: 'names' }, 'type', 'ASC'],
        [{ model: VillageName, as: 'names' }, 'language', 'ASC'],
      ],
      ...options,
    });
  }

  async findPage({ offset, limit, search, governorateId, sort, order }) {
    this.initializeModels();

    const villageWhere = {};
    if (governorateId) {
      villageWhere.governorateId = governorateId;
    }

    const searchInclude = [];
    if (search) {
      searchInclude.push({
        model: VillageName,
        as: 'names',
        attributes: [],
        required: true,
        where: {
          type: {
            [Op.in]: [
              'CURRENT',
              'ALTERNATIVE',
              'HISTORICAL',
              'TRANSLITERATION',
            ],
          },
          name: { [Op.iLike]: `%${search}%` },
        },
      });
    }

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
    const sortExpression = safeSortExpressions[sort] || safeSortExpressions.name;
    const sortDirection = order === 'desc' ? 'DESC' : 'ASC';
    const pageOrder = [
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

    if (ids.length === 0) {
      return { rows: [], count: page.count };
    }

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

  findById(id, options = {}) {
    return Village.findByPk(id, {
      include: this.getVillageIncludes(),
      order: [
        [{ model: VillageName, as: 'names' }, 'type', 'ASC'],
        [{ model: VillageName, as: 'names' }, 'language', 'ASC'],
      ],
      ...options,
    });
  }

  findEntityById(id, options = {}) {
    this.initializeModels();
    return Village.findByPk(id, options);
  }

  findCurrentName(villageId, language, options = {}) {
    this.initializeModels();
    return VillageName.findOne({
      where: { villageId, language, type: 'CURRENT' },
      ...options,
    });
  }

  findDuplicateByArabicName(name, governorateId, options = {}) {
    this.initializeModels();
    const villageWhere = { governorateId };

    if (options.excludeVillageId) {
      villageWhere.id = { [Op.ne]: options.excludeVillageId };
    }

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

  createVillage(values, options = {}) {
    this.initializeModels();
    return Village.create(values, options);
  }

  createNames(values, options = {}) {
    this.initializeModels();
    return VillageName.bulkCreate(values, options);
  }

  async updateVillage(village, values, options = {}) {
    return village.update(values, options);
  }

  async upsertCurrentName(villageId, language, name, options = {}) {
    this.initializeModels();
    const currentName = await this.findCurrentName(villageId, language, options);

    if (currentName) {
      return currentName.update({ name }, options);
    }

    return VillageName.create(
      { villageId, language, name, type: 'CURRENT' },
      options,
    );
  }

  async deleteCurrentName(villageId, language, options = {}) {
    this.initializeModels();
    return VillageName.destroy({
      where: { villageId, language, type: 'CURRENT' },
      ...options,
    });
  }

  async deleteVillage(village, options = {}) {
    return village.destroy(options);
  }

  findManageableNames(villageId, options = {}) {
    this.initializeModels();
    return VillageName.findAll({
      where: {
        villageId,
        type: { [Op.ne]: 'CURRENT' },
      },
      order: [
        ['type', 'ASC'],
        ['language', 'ASC'],
        ['name', 'ASC'],
      ],
      ...options,
    });
  }

  findManageableNameById(villageId, nameId, options = {}) {
    this.initializeModels();
    return VillageName.findOne({
      where: {
        id: nameId,
        villageId,
        type: { [Op.ne]: 'CURRENT' },
      },
      ...options,
    });
  }

  findDuplicateName(villageId, values, options = {}) {
    this.initializeModels();
    const duplicateWhere = {
      villageId,
      language: values.language,
      type: values.type,
      [Op.and]: where(fn('lower', col('name')), values.name.toLowerCase()),
    };

    if (options.excludeNameId) {
      duplicateWhere.id = { [Op.ne]: options.excludeNameId };
    }

    return VillageName.findOne({
      where: duplicateWhere,
      transaction: options.transaction,
    });
  }

  createName(values, options = {}) {
    this.initializeModels();
    return VillageName.create(values, options);
  }

  async updateName(villageName, values, options = {}) {
    return villageName.update(values, options);
  }

  async deleteName(villageName, options = {}) {
    return villageName.destroy(options);
  }
}

module.exports = {
  VillageRepository,
  villageRepository: new VillageRepository(),
};
