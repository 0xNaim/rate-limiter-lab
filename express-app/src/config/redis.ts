import { createClient } from "redis";

export const redis = createClient({
  url: process.env.REDIS_URL ?? "redis://localhost:6379",
});

redis.on("error", (error) => {
  console.error("Redis Client Error: ", error);
});

export async function connectRedis() {
  await redis.connect();

  console.log("Redis connected");
}
