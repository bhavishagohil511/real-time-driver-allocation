import { Body, Controller, Param, Post } from '@nestjs/common';
import { RideService } from './ride.service';
import { CreateRideDto } from './dto/create-ride.dto';
import { AcceptRideDto } from './dto/accept-ride.dto';

@Controller('ride')
export class RideController {
  constructor(private readonly rideService: RideService) {}

  @Post('request')
  requestRide(@Body() dto: CreateRideDto) {
    return this.rideService.requestRide(dto);
  }

  @Post(':rideId/accept')
  acceptRide(@Param('rideId') rideId: string, @Body() dto: AcceptRideDto) {
    return this.rideService.acceptRide(rideId, dto.driverId);
  }
}
