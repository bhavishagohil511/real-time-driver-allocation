import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';

import { Driver } from './entities/driver.entity';
import { CreateDriverDto } from './dto/create-driver.dto';
import { UpdateLocationDto } from './dto/update-location.dto';
import { RedisService } from '../redis/redis.service';
import { DriverStatus } from '../common/enums/driver-status.enum';

@Injectable()
export class DriverService {
  constructor(
    @InjectRepository(Driver)
    private readonly driverRepository: Repository<Driver>,
    private readonly redisService: RedisService,
  ) {}

  async create(createDriverDto: CreateDriverDto) {
    const driver = this.driverRepository.create(createDriverDto);

    const savedDriver = await this.driverRepository.save(driver);

    await this.redisService
      .getClient()
      .geoadd(
        'drivers',
        savedDriver.longitude,
        savedDriver.latitude,
        savedDriver.id,
      );

    return savedDriver;
  }

  async updateLocation(id: string, dto: UpdateLocationDto) {
    const driver = await this.driverRepository.findOne({
      where: { id },
    });

    if (!driver) {
      throw new NotFoundException('Driver not found');
    }

    driver.latitude = dto.latitude;
    driver.longitude = dto.longitude;

    const updatedDriver = await this.driverRepository.save(driver);

    await this.redisService
      .getClient()
      .geoadd('drivers', dto.longitude, dto.latitude, id);

    return updatedDriver;
  }

  async nearby(latitude: number, longitude: number) {
    const results = await this.redisService
      .getClient()
      .geosearch(
        'drivers',
        'FROMLONLAT',
        longitude,
        latitude,
        'BYRADIUS',
        10,
        'km',
      );

    if (!results.length) {
      return [];
    }

    return this.driverRepository.find({
      where: {
        id: In(results as string[]),
        status: DriverStatus.AVAILABLE,
      },
    });
  }

  async getNearbyAvailableDrivers(latitude: number, longitude: number) {
    return this.nearby(latitude, longitude);
  }
}
