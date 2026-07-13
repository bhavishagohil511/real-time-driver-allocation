import axios from 'axios';

const BASE_URL = 'http://localhost:3000';

async function run() {
  console.log('\n========== CONCURRENCY TEST ==========\n');

  try {
    // Create a new ride
    console.log('Creating ride...\n');

    const rideResponse = await axios.post(`${BASE_URL}/ride/request`, {
      riderName: 'Concurrency Test',
      pickupLatitude: 23.0225,
      pickupLongitude: 72.5714,
    });

    const ride = rideResponse.data.ride;
    const drivers = rideResponse.data.notifiedDrivers;

    if (drivers.length < 2) {
      console.log('❌ At least two available drivers are required.');
      return;
    }

    console.log(`Ride ID: ${ride.id}`);
    console.log(`Driver 1: ${drivers[0].name}`);
    console.log(`Driver 2: ${drivers[1].name}`);

    console.log('\nSending simultaneous accept requests...\n');

    const results = await Promise.allSettled([
      axios.post(`${BASE_URL}/ride/${ride.id}/accept`, {
        driverId: drivers[0].id,
      }),

      axios.post(`${BASE_URL}/ride/${ride.id}/accept`, {
        driverId: drivers[1].id,
      }),
    ]);

    console.log('========== RESULTS ==========\n');

    results.forEach((result, index) => {
      const driver = drivers[index];

    if (result.status === 'fulfilled') {
        const response = result.value.data;

        if (response.success) {
            console.log(`✅ ${driver.name}`);
        } else {
            console.log(`❌ ${driver.name}`);
        }

        console.log(response);
    } else {
        if (axios.isAxiosError(result.reason)) {
          console.log(`❌ ${driver.name}`);
          console.log(result.reason.response?.data);
        } else {
          console.log(result.reason);
        }
      }

      console.log('----------------------------');
    });

    console.log('\n========== TEST COMPLETE ==========');
  } catch (error) {
    console.error(error);
  }
}

void run();