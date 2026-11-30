const { Sequelize, DataTypes } = require('sequelize');

const {
  initializeModels,
  Village,
  EconomicActivity,
  ECONOMIC_SECTORS,
} = require('../src/models');

describe('Economic Activity Model', () => {
  beforeAll(() => {
    const database = new Sequelize(
      'postgres://test:test@localhost:5432/qaryati_test',
      { logging: false },
    );

    initializeModels(database);
  });

  it('uses a UUID primary key', () => {
    expect(EconomicActivity.rawAttributes.id.primaryKey)
      .toBe(true);

    expect(EconomicActivity.rawAttributes.id.type)
      .toBeInstanceOf(DataTypes.UUID);
  });

  it('requires the parent village and economic sector', () => {
    expect(EconomicActivity.rawAttributes.villageId.allowNull)
      .toBe(false);

    expect(EconomicActivity.rawAttributes.sector.allowNull)
      .toBe(false);

    expect(EconomicActivity.rawAttributes.nameAr.allowNull)
      .toBe(false);
  });

  it('defines both Village associations', () => {
    expect(Village.associations.economicActivities.target)
      .toBe(EconomicActivity);

    expect(EconomicActivity.associations.village.target)
      .toBe(Village);
  });

  it('supports the documented economic sectors', () => {
    expect(ECONOMIC_SECTORS).toEqual([
      'AGRICULTURE',
      'CRAFTS',
      'INDUSTRY',
      'TRADE',
      'TOURISM',
      'SERVICES',
      'OTHER',
    ]);
  });
});
