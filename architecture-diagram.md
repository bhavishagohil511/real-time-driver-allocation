# Architecture Diagram

```mermaid
flowchart TD

    A[Rider Requests Ride]
        |
        v

    B[NestJS Ride API]

    B --> C[Create Ride]
    C --> D[(PostgreSQL)]

    B --> E[Redis GEO Search]

    E --> F[Find Nearby Available Drivers]

    F --> G[Notify Driver Batch]

    G --> H[Driver Accept API]

    H --> I[Redis Distributed Lock]

    I --> J{Lock Acquired?}

    J -->|Yes| K[Assign Ride]
    J -->|No| L[Reject Duplicate Acceptance]

    K --> D

    D --> M[RIDE ASSIGNED]

    N[Timeout Scheduler]
        |
        v
    O[Retry Next Driver Batch]

    O --> G

    P[Driver Location Update]
        |
        v
    Q[Redis GEOADD]


    
---

This will render in GitHub automatically as a diagram.

---

## Also add a small explanation below it:

```md
## Architecture Explanation

1. Rider creates a ride request through the NestJS API.

2. The system stores the ride state in PostgreSQL with status SEARCHING.

3. Driver locations are stored in Redis GEO using GEOADD.

4. Redis GEOSEARCH finds nearby available drivers.

5. Drivers are notified in batches. If nobody accepts within the timeout window, the system retries with the next batch.

6. When multiple drivers accept simultaneously, Redis SET NX distributed locking ensures only one driver can acquire the ride.

7. The successful driver is assigned and the ride state is updated to ASSIGNED.

8. If no driver accepts after retries, the ride moves to TIMEOUT.