import dotenv from "dotenv";
import express from "express";
import { connectRedis } from "./config/redis";
import { rateLimiter } from "./middleware/rateLimiter";
import { slidingWindowRateLimiter } from "./middleware/slidingWindowRateLimiter";

dotenv.config();

const app = express();

app.use(express.json());

app.get("/helth", (_req, res) => {
	res.json({
		status: "ok"
	});
});

app.get("/api/test", rateLimiter, (_req, res) => {
	res.json({
		message: "Hello from test endpoint"
	});
});

app.get("/api/sliding-test", slidingWindowRateLimiter, (_req, res) => {
	res.json({
		message: "Hello from sliding window test endpoint"
	});
});

async function bootstrap() {
	await connectRedis();

	app.listen(process.env.PORT, () => {
		console.log(`Server is running on port ${process.env.PORT}`);
	});
}

bootstrap();
