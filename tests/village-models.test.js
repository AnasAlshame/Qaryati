const { Sequelize, DataTypes } = require('sequelize');
const {
  initializeVillageModels,
  Governorate,
  Village,
  VillageName,
  VILLAGE_NAME_TYPES,
} = require('../src/modules/villages/models');

describe('Village Core model definitions', () => {
  beforeAll(() => {
    const sequelize = new Sequelize('postgres://user:password@localhost:5432/qaryati', {
      logging: false,
    });
    initializeVillageModels(sequelize);
  });

  it('uses UUID primary keys for every core model', () => {
    for (const model of [Governorate, Village, VillageName]) {
      expect(model.rawAttributes.id.primaryKey).toBe(true);
      expect(model.rawAttributes.id.type).toBeInstanceOf(DataTypes.UUID);
    }
  });

  it('defines the administrative and naming associations', () => {
    expect(Village.associations.governorate.target).toBe(Governorate);
    expect(Governorate.associations.villages.target).toBe(Village);
    expect(Village.associations.names.target).toBe(VillageName);
    expect(VillageName.associations.village.target).toBe(Village);
  });

  it('supports every required village-name category', () => {
    expect(VILLAGE_NAME_TYPES).toEqual([
      'CURRENT',
      'ALTERNATIVE',
      'TRANSLITERATION',
      'FORMER',
      'HISTORICAL',
    ]);
  });

  it('keeps current names normalized outside the village row', () => {
    expect(Village.rawAttributes.currentNameAr).toBeUndefined();
    expect(Village.rawAttributes.currentNameEn).toBeUndefined();
    expect(VillageName.rawAttributes.villageId.allowNull).toBe(false);
    expect(VillageName.rawAttributes.language.allowNull).toBe(false);
    expect(VillageName.rawAttributes.type.allowNull).toBe(false);
  });
});

