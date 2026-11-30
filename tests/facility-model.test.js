const { Sequelize, DataTypes } = require('sequelize');

const {
  initializeModels,
  Village,
  Facility,
  FACILITY_CATEGORIES,
} = require('../src/models');

describe('Facility Model', () => {
  beforeAll(() => {
    const database = new Sequelize(
      'postgres://test:test@localhost:5432/qaryati_test',
      { logging: false },
    );

    initializeModels(database);
  });

  it('uses a UUID primary key', () => {
    expect(Facility.rawAttributes.id.primaryKey).toBe(true);

    expect(Facility.rawAttributes.id.type)
      .toBeInstanceOf(DataTypes.UUID);
  });

  it('requires village, Arabic name and category', () => {
    expect(Facility.rawAttributes.villageId.allowNull)
      .toBe(false);

    expect(Facility.rawAttributes.nameAr.allowNull)
      .toBe(false);

    expect(Facility.rawAttributes.category.allowNull)
      .toBe(false);
  });

  it('supports optional contact and address fields', () => {
    expect(Facility.rawAttributes.nameEn.allowNull)
      .toBe(true);

    expect(Facility.rawAttributes.description.allowNull)
      .toBe(true);

    expect(Facility.rawAttributes.addressAr.allowNull)
      .toBe(true);

    expect(Facility.rawAttributes.contactPhone.allowNull)
      .toBe(true);
  });

  it('defines both Village associations', () => {
    expect(Village.associations.facilities.target)
      .toBe(Facility);

    expect(Facility.associations.village.target)
      .toBe(Village);
  });

  it('supports the expected categories', () => {
    expect(FACILITY_CATEGORIES).toEqual([
      'EDUCATION',
      'HEALTHCARE',
      'RELIGIOUS',
      'GOVERNMENT',
      'COMMUNITY',
      'CULTURAL',
      'SPORTS',
      'TRANSPORT',
      'UTILITIES',
      'OTHER',
    ]);
  });
});
