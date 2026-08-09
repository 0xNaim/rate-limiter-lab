import express from "express";
import dotenv from "dotenv";
import { connectRedis } from "./config/redis";
import { rateLimiter } from "./middleware/rateLimiter";

dotenv.config();

const app = express();

app.use(express.json());

app.get("/helth", (_req, res) => {
  res.json({
    status: "ok",
  });
});

app.get("/api/test", rateLimiter, (_req, res) => {
  res.json({
    message: "Hello from test endpoint",
  });
});

async function bootstrap() {
  await connectRedis();

  app.listen(process.env.PORT, () => {
    console.log(`Server is running on port ${process.env.PORT}`);
  });
}

bootstrap();
