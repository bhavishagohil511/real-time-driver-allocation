import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import { Ride } from './entities/ride.entity';
import { RideStatus } from '../common/enums/ride-status.enum';
import { CreateRideDto } from './dto/create-ride.dto';

import { DriverService } from '../driver/driver.service';
import { RedisService } from '../redis/redis.service';

import { Driver } from '../driver/entities/driver.entity';
import { DriverStatus } from '../common/enums/driver-status.enum';

const DRIVER_BATCH_SIZE = 5;
const RETRY_TIMEOUT = 60000;

@Injectable()
export class RideService {
  constructor(
    @InjectRepository(Ride)
    private readonly rideRepository: Repository<Ride>,

    @InjectRepository(Driver)
    private readonly driverRepository: Repository<Driver>,

    private readonly driverService: DriverService,
    private readonly redisService: RedisService,
  ) {}

  //req ride
  /* async requestRide(dto: CreateRideDto) {
    const ride = this.rideRepository.create({
      ...dto,
      status: RideStatus.SEARCHING,
    });

    const savedRide = await this.rideRepository.save(ride);

    const nearbyDrivers = await this.driverService.getNearbyAvailableDrivers(
      dto.pickupLatitude,
      dto.pickupLongitude,
    );

    if (!nearbyDrivers.length) {
      savedRide.status = RideStatus.TIMEOUT;
      await this.rideRepository.save(savedRide);

      return {
        ride: savedRide,
        notifiedDrivers: [],
        message: 'No nearby drivers available',
      };
    }

    const redis = this.redisService.getClient();

    for (const driver of nearbyDrivers) {
      await redis.sadd(`ride:${savedRide.id}:drivers`, driver.id);
    }

    setTimeout(() => {
      void (async () => {
        const latestRide = await this.rideRepository.findOne({
          where: { id: savedRide.id },
        });

        if (latestRide && latestRide.status === RideStatus.SEARCHING) {
          latestRide.status = RideStatus.TIMEOUT;

          await this.rideRepository.save(latestRide);

          await redis.del(`ride:${savedRide.id}:drivers`);
          await redis.del(`ride:${savedRide.id}:lock`);
        }
      })();
    }, 60000);

    return {
      ride: savedRide,
      notifiedDrivers: nearbyDrivers,
    };
  } */

  async requestRide(dto: CreateRideDto) {
    const ride = this.rideRepository.create({
      ...dto,
      status: RideStatus.SEARCHING,
    });

    const savedRide = await this.rideRepository.save(ride);

    const nearbyDrivers = await this.driverService.getNearbyAvailableDrivers(
      dto.pickupLatitude,
      dto.pickupLongitude,
    );

    const driverIds = nearbyDrivers.map((driver) => driver.id);

    // Store all available drivers for retry
    await this.redisService
      .getClient()
      .set(`ride:${savedRide.id}:queue`, JSON.stringify(driverIds), 'EX', 300);

    // Notify first batch
    await this.notifyDrivers(savedRide.id, driverIds, 0);

    // Schedule retry
    this.scheduleRetry(savedRide.id, driverIds, DRIVER_BATCH_SIZE);

    return {
      ride: savedRide,
      notifiedDrivers: nearbyDrivers.slice(0, DRIVER_BATCH_SIZE),
    };
  }

  private async notifyDrivers(
    rideId: string,
    driverIds: string[],
    startIndex: number,
  ) {
    const redis = this.redisService.getClient();

    const batch = driverIds.slice(startIndex, startIndex + DRIVER_BATCH_SIZE);

    if (!batch.length) {
      return [];
    }

    await redis.del(`ride:${rideId}:drivers`);

    for (const driverId of batch) {
      await redis.sadd(`ride:${rideId}:drivers`, driverId);
    }

    console.log(`Notified drivers for ride ${rideId}:`, batch);

    return batch;
  }

  private scheduleRetry(rideId: string,driverIds: string[],nextIndex: number,) {
    setTimeout(() => {
      void (async () => {
        const ride = await this.rideRepository.findOne({
          where: {
            id: rideId,
          },
        });

        if (!ride) {
          return;
        }

        // Someone accepted
        if (ride.status === RideStatus.ASSIGNED) {
          return;
        }

        const nextDrivers = await this.notifyDrivers(
          rideId,
          driverIds,
          nextIndex,
        );

        if (nextDrivers.length) {
          this.scheduleRetry(
            rideId,
            driverIds,
            nextIndex + DRIVER_BATCH_SIZE,
          );

          return;
        }

        // No drivers left
        ride.status = RideStatus.TIMEOUT;

        await this.rideRepository.save(ride);

        await this.redisService
          .getClient()
          .del(
            `ride:${rideId}:drivers`,
            `ride:${rideId}:queue`,
            `ride:${rideId}:lock`,
          );

        console.log(`Ride ${rideId} timed out`);
      })();
    }, RETRY_TIMEOUT);
  }

  //accept ride
  async acceptRide(rideId: string, driverId: string) {
    const redis = this.redisService.getClient();

    // Check if ride exists
    const ride = await this.rideRepository.findOne({
      where: { id: rideId },
    });

    if (!ride) {
      return {
        success: false,
        message: 'Ride not found',
      };
    }

    // Ride already assigned to another driver
    if (
      ride.status === RideStatus.ASSIGNED &&
      ride.assignedDriverId !== driverId
    ) {
      return {
        success: false,
        message: 'Ride already assigned',
      };
    }

    // Idempotent retry by the same driver
    if (
      ride.status === RideStatus.ASSIGNED &&
      ride.assignedDriverId === driverId
    ) {
      return {
        success: true,
        message: 'Ride already assigned to this driver',
        driverId,
      };
    }

    // Check if driver was notified
    const notified = await redis.sismember(`ride:${rideId}:drivers`, driverId);

    if (!notified) {
      return {
        success: false,
        message: 'Ride request has timed out',
      };
    }

    // Acquire Redis lock
    const lockKey = `ride:${rideId}:lock`;

    const lock = await redis.set(lockKey, driverId, 'EX', 60, 'NX');

    console.log('LOCK RESULT:', lock);
    console.log('LOCK KEY:', lockKey);

    if (lock !== 'OK') {
      return {
        success: false,
        message: 'Ride already assigned',
      };
    }

    // Assign ride
    ride.status = RideStatus.ASSIGNED;
    ride.assignedDriverId = driverId;

    await this.rideRepository.save(ride);

    // Mark driver as BUSY
    await this.driverRepository.update(driverId, {
      status: DriverStatus.BUSY,
    });

    // Clean up Redis keys
    await redis.del(`ride:${rideId}:drivers`);
    await redis.del(lockKey);

    return {
      success: true,
      message: 'Ride assigned successfully',
      driverId,
    };
  }
}
