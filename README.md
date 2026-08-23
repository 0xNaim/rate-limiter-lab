# Rate Limiter Lab

Production-oriented rate limiting implementation using Node.js,
NestJS, Redis, and Lua.

## Implementations

- Fixed Window
- Sliding Window
- Token Bucket
- Redis-backed distributed rate limiting
- Redis Lua scripts for atomicity
- IP-based rate limiting
- User-based rate limiting
- Fail Open / Fail Closed
- Redis reconnect strategy
- Rate limit headers
- Retry-After
- Dockerized Redis

## Architecture

Client
→ Node.js / NestJS
→ Rate Limit Guard / Middleware
→ Redis
→ Lua Script

## Technologies

- Node.js
- TypeScript
- Express.js
- NestJS
- Redis
- Docker
