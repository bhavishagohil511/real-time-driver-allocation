# Real-Time Driver Allocation System

## Overview

This project is a real-time driver allocation system built with **NestJS**, **PostgreSQL**, and **Redis**. It simulates a core workflow of a ride-hailing platform where nearby available drivers are discovered, notified, and assigned to ride requests while handling concurrent acceptance requests safely.

The system ensures that multiple drivers cannot accept the same ride by using Redis-based distributed locking.

---

# Features

* Register drivers
* Update driver location dynamically
* Store driver locations using Redis GEO
* Find nearby available drivers based on location
* Create ride requests
* Notify multiple nearby drivers simultaneously (simulated using Redis Set)
* Allow only notified drivers to accept rides
* Prevent duplicate assignments using Redis distributed locks
* Handle concurrent driver acceptance requests safely
* Automatically retry allocation if drivers do not accept within the timeout window
* Mark rides as TIMEOUT when allocation fails
* Idempotent ride acceptance handling
* Input validation using `class-validator`

---

# Tech Stack

* NestJS
* TypeScript
* PostgreSQL
* Redis
* TypeORM
* Docker & Docker Compose

---

# Project Structure

```
src
├── driver
├── ride
├── redis
├── common
├── config
└── main.ts
```

---

# Architecture

Architecture diagram:

```
Rider
 |
 | Request Ride
 ↓
NestJS API
 |
 ↓
Redis GEO Search
 |
 ↓
Find Nearby Available Drivers
 |
 ↓
Notify Drivers
(Redis Set)
 |
 ↓
Driver Accept Request
 |
 ↓
Redis Distributed Lock
(SET NX EX)
 |
 ↓
PostgreSQL Update
 |
 ↓
Ride ASSIGNED
```

See detailed diagram:

```
architecture-diagram.md
```

---

# System Flow

1. Driver registers in the system.
2. Driver location is stored in PostgreSQL.
3. Driver coordinates are indexed in Redis GEO.
4. Rider requests a ride.
5. System searches nearby available drivers using Redis GEO commands.
6. Nearby driver IDs are stored in Redis Set:

```
ride:<rideId>:drivers
```

7. Multiple drivers can attempt acceptance simultaneously.
8. Redis distributed locking ensures only one driver succeeds.

Lock implementation:

```
SET ride:<rideId>:lock driverId NX EX 30
```

9. Successful driver assignment updates:

   * Ride status → ASSIGNED
   * Driver status → BUSY

10. If no driver accepts within 60 seconds:

* System retries allocation with the next available drivers.
* If no driver accepts after retry attempts, ride status becomes TIMEOUT.

---

# API Endpoints

## Driver APIs

## Create Driver

```
POST /driver
```

Example Request:

```json
{
  "name": "John",
  "latitude": 23.0225,
  "longitude": 72.5714
}
```

---

## Update Driver Location

```
PUT /driver/:id/location
```

Example Request:

```json
{
  "latitude": 23.0300,
  "longitude": 72.5800
}
```

---

## Find Nearby Drivers

```
GET /driver/nearby?latitude=23.0225&longitude=72.5714
```

---

# Ride APIs

## Request Ride

```
POST /ride/request
```

Example Request:

```json
{
  "riderName": "Alice",
  "pickupLatitude": 23.0225,
  "pickupLongitude": 72.5714
}
```

---

## Accept Ride

```
POST /ride/:rideId/accept
```

Example Request:

```json
{
  "driverId": "<driver-id>"
}
```

---

# Setup

## Clone Repository

```bash
git clone <repository-url>

cd real-time-driver-allocation
```

---

## Install Dependencies

```bash
npm install
```

---

# Environment Variables

Create a `.env` file.

Example:

```env
PORT=3000

DB_HOST=localhost
DB_PORT=5432
DB_USERNAME=postgres
DB_PASSWORD=postgres
DB_NAME=driver_allocation

REDIS_HOST=localhost
REDIS_PORT=6379
```

---

# Start PostgreSQL and Redis

Using Docker:

```bash
docker compose up -d
```

---

# Run Application

Development:

```bash
npm run start:dev
```

---

# Validation

Request validation is implemented using:

* NestJS ValidationPipe
* class-validator
* class-transformer

Invalid requests are rejected before reaching business logic.

---

# Redis Usage

## Redis GEO

Driver locations are stored using Redis GEO.

Example:

```
GEOADD drivers longitude latitude driverId
```

Used for proximity-based driver discovery.

---

## Redis Set

Stores drivers notified for a specific ride.

Example:

```
ride:<rideId>:drivers
```

Only these drivers are allowed to accept that ride.

---

## Redis Distributed Lock

Used to prevent race conditions.

Key:

```
ride:<rideId>:lock
```

Implementation:

```
SET key value NX EX 30
```

`NX` ensures only one driver can acquire the lock.

`EX` automatically expires the lock.

---

# Ride Lifecycle

```
SEARCHING
     |
     |
     +------------+
     |            |
     ↓            ↓
 ASSIGNED      RETRY SEARCH
                  |
                  |
                  ↓
              TIMEOUT
```

---

# Idempotency

Driver acceptance requests are idempotent.

If the same driver sends multiple acceptance requests:

First request:

```
Ride assigned successfully
```

Repeated requests:

```
Ride already assigned to this driver
```

If another driver accepts after assignment:

```
Ride already assigned
```

---

# Concurrency Verification

A concurrency test script is included to verify that only one driver can accept a ride under simultaneous requests.

Run:

```bash
npm run concurrency-test
```

Example:

```
========== RESULTS ==========

John
{
 success: true,
 message: "Ride assigned successfully"
}

Alice
{
 success: false,
 message: "Ride already assigned"
}
```

This proves Redis distributed locking prevents race conditions.

---

# Postman Collection

The Postman collection is included:

```
postman/
└── Real-Time-Driver-Allocation.postman_collection.json
```

Import this collection into Postman to test all APIs.

## Postman Environment

The Postman collection uses environment variables.

Create a Postman environment with the following values:

| Variable | Value |
|---|---|
| baseUrl | http://localhost:3000 |
| rideId | |
| driverId | |

Select this environment before running the requests.

---

# Future Improvements

* Background job processing using BullMQ
* WebSocket based real-time driver notifications
* Advanced retry policies with exponential backoff
* Authentication and authorization
* Swagger API documentation
* Unit and integration testing

---

# Author

Bhavisha Gohil
