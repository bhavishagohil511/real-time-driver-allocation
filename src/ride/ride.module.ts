import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { RideController } from './ride.controller';
import { RideService } from './ride.service';
import { Ride } from './entities/ride.entity';

import { DriverModule } from '../driver/driver.module';
import { RedisModule } from '../redis/redis.module';
import { Driver } from '../driver/entities/driver.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([Ride, Driver]),
    DriverModule,
    RedisModule,
  ],
  controllers: [RideController],
  providers: [RideService],
})
export class RideModule {}
