import { Space } from './spaceModel';
import { SpaceType } from '../types/spaceEnums';
import { afterEach, describe, it, expect } from '@jest/globals';

afterEach(async () => {
  await Space.deleteMany({});
});

describe('Space Model', () => {
  describe('Validation', () => {
    it('should create a space with valid data', async () => {
      const spaceData = {
        name: 'Test Coworking Space',
        type: SpaceType.COWORKING,
        capacity: 20,
        hourly_rate: 25.5,
        features: ['WiFi', 'Power Outlets', 'Coffee'],
      };

      const space = await Space.create(spaceData);

      expect(space.name).toBe(spaceData.name);
      expect(space.type).toBe(spaceData.type);
      expect(space.capacity).toBe(spaceData.capacity);
      expect(space.hourly_rate).toBe(spaceData.hourly_rate);
      expect(space.features).toEqual(spaceData.features);
      expect(space.createdAt).toBeInstanceOf(Date);
      expect(space.updatedAt).toBeInstanceOf(Date);
    });

    it('should create a space with default values', async () => {
      const spaceData = {
        name: 'Minimal Space',
        type: SpaceType.BOARDROOM,
        capacity: 8,
        hourly_rate: 50,
      };

      const space = await Space.create(spaceData);

      expect(space.status).toBeDefined(); // Default value present
      expect(space.features).toEqual([]); // Default value
    });

    it('should fail without required fields', async () => {
      const invalidSpace = {
        type: SpaceType.COWORKING,
        capacity: 10,
        // Missing name and hourlyRate
      };

      await expect(Space.create(invalidSpace)).rejects.toThrow();
    });

    it('should validate space type enum', async () => {
      const invalidSpaceData = {
        name: 'Invalid Space',
        type: 'invalid_type',
        capacity: 10,
        hourly_rate: 25,
      };

      await expect(Space.create(invalidSpaceData)).rejects.toThrow();
    });

    it('should validate capacity constraints', async () => {
      const spaceDataTooSmall = {
        name: 'Too Small',
        type: SpaceType.COWORKING,
        capacity: 0,
        hourly_rate: 25,
      };

      await expect(Space.create(spaceDataTooSmall)).rejects.toThrow();

      const spaceDataTooLarge = {
        name: 'Too Large',
        type: SpaceType.COWORKING,
        capacity: 1001,
        hourlyRate: 25,
      };

      await expect(Space.create(spaceDataTooLarge)).rejects.toThrow();
    });

    it('should validate hourly rate is not negative', async () => {
      const invalidSpaceData = {
        name: 'Negative Rate Space',
        type: SpaceType.COWORKING,
        capacity: 10,
        hourly_rate: -5,
      };

      await expect(Space.create(invalidSpaceData)).rejects.toThrow();
    });

    it('should validate name length', async () => {
      const longName = 'A'.repeat(101);
      const invalidSpaceData = {
        name: longName,
        type: SpaceType.COWORKING,
        capacity: 10,
        hourly_rate: 25,
      };

      await expect(Space.create(invalidSpaceData)).rejects.toThrow();
    });

    it('should validate amenities are not empty strings', async () => {
      const invalidSpaceData = {
        name: 'Test Space',
        type: SpaceType.COWORKING,
        capacity: 10,
        hourly_rate: 25,
        features: ['WiFi', '', 'Coffee'],
      };

      await expect(Space.create(invalidSpaceData)).rejects.toThrow();
    });
  });

  describe('JSON Transformation', () => {
    it('should transform _id to id in JSON output', async () => {
      const space = await Space.create({
        name: 'Transform Test Space',
        type: SpaceType.EVENT,
        capacity: 100,
        hourly_rate: 75,
      });

      const spaceJson = space.toJSON();

      expect(spaceJson.id).toBeDefined();
      expect(spaceJson._id).toBeUndefined();
      expect(spaceJson.__v).toBeUndefined();
    });
  });

  describe('Space Types', () => {
    it('should create coworking space', async () => {
      const space = await Space.create({
        name: 'Coworking Space',
        type: SpaceType.COWORKING,
        capacity: 20,
        hourly_rate: 15,
      });

      expect(space.type).toBe(SpaceType.COWORKING);
    });

    it('should create boardroom space', async () => {
      const space = await Space.create({
        name: 'Executive Boardroom',
        type: SpaceType.BOARDROOM,
        capacity: 12,
        hourly_rate: 75,
      });

      expect(space.type).toBe(SpaceType.BOARDROOM);
    });

    it('should create event space', async () => {
      const space = await Space.create({
        name: 'Main Event Hall',
        type: SpaceType.EVENT,
        capacity: 200,
        hourly_rate: 150,
      });

      expect(space.type).toBe(SpaceType.EVENT);
    });
  });

  describe('Database Operations', () => {
    it('should find spaces by type', async () => {
      await Space.create([
        { name: 'Coworking 1', type: SpaceType.COWORKING, capacity: 20, hourly_rate: 15 },
        { name: 'Coworking 2', type: SpaceType.COWORKING, capacity: 25, hourly_rate: 18 },
        { name: 'Boardroom 1', type: SpaceType.BOARDROOM, capacity: 8, hourly_rate: 50 },
      ]);

      const coworkingSpaces = await Space.find({ type: SpaceType.COWORKING });
      expect(coworkingSpaces).toHaveLength(2);
    });

    it('should find active spaces', async () => {
      await Space.create([
        {
          name: 'Active Space',
          type: SpaceType.COWORKING,
          capacity: 20,
          hourly_rate: 15,
          status: 'available',
        },
        {
          name: 'Inactive Space',
          type: SpaceType.COWORKING,
          capacity: 20,
          hourly_rate: 15,
          status: 'maintenance',
        },
      ]);

      const activeSpaces = await Space.find({ status: 'available' });
      expect(activeSpaces).toHaveLength(1);
      expect(activeSpaces[0].name).toBe('Active Space');
    });

    it('should update space information', async () => {
      const space = await Space.create({
        name: 'Original Name',
        type: SpaceType.COWORKING,
        capacity: 20,
        hourly_rate: 15,
      });

      space.name = 'Updated Name';
      space.hourly_rate = 20;
      await space.save();

      const updatedSpace = await Space.findById(space._id);
      expect(updatedSpace?.name).toBe('Updated Name');
      expect(updatedSpace?.hourly_rate).toBe(20);
    });
  });
});
