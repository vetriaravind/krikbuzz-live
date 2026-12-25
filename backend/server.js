
const express = require("express");
const cors = require("cors");
const http = require("http");
const { Server } = require("socket.io");
require("dotenv").config();

const connectDB = require("./config/db");
const authRoutes = require("./routes/authRoutes");
const adminRoutes = require("./routes/adminRoutes");
const matchRoutes = require("./routes/matchRoutes");
const startBallSimulator = require("./services/ballSimulator");
const Ball = require("./models/Ball");
const { verifyToken } = require("./middleware/authMiddleware");

const app = express();
const server = http.createServer(app);

const io = new Server(server, {
    cors: {
        origin: "*",
        methods: ["GET", "POST"]
    }
});

app.use(cors());
app.use(express.json());

app.use("/api/auth", authRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/matches", matchRoutes);

app.get("/api/health", (req, res) => {
    res.status(200).json({ status: "ok" });
});

app.get("/api/protected", verifyToken, (req, res) => {
    res.json({
        message: "Access granted",
        user: req.user
    });
});

// WebSocket connection and missed-ball replay
io.on("connection", async (socket) => {
    try {
        const matchId = socket.handshake.query.matchId || "demo";
        const since = Math.max(
            0,
            Number(socket.handshake.query.since) || 0
        );

        const room = `match:${matchId}`;

        socket.data.replaying = true;
        socket.data.pendingBalls = [];

        await socket.join(room);

        const missedBalls = await Ball.find({
            matchId,
            seq: { $gt: since }
        }).sort({ seq: 1 }).lean();

        let lastSeq = since;

        for (const ball of missedBalls) {
            socket.emit("ball", {
                type: "ball",
                ...ball
            });

            lastSeq = ball.seq;
        }

        // Send live balls received while replay was running
        socket.data.pendingBalls.sort((a, b) => a.seq - b.seq);

        for (const ball of socket.data.pendingBalls) {
            if (ball.seq > lastSeq) {
                socket.emit("ball", {
                    type: "ball",
                    ...ball
                });

                lastSeq = ball.seq;
            }
        }

        socket.data.pendingBalls = [];
        socket.data.lastSeq = lastSeq;
        socket.data.replaying = false;

        console.log(`Fan connected to ${matchId}, from seq ${since}`);

    } catch (err) {
        console.error("Socket connection error:", err.message);
        socket.disconnect(true);
    }

    socket.on("disconnect", () => {
        console.log("Fan disconnected:", socket.id);
    });
});

const startServer = async () => {
    try {
        await connectDB();

        await startBallSimulator(io);

        const PORT = process.env.PORT || 5000;

        server.listen(PORT, () => {
            console.log(`Server running on port ${PORT}`);
            console.log("Socket.IO ready");
        });

    } catch (err) {
        console.error("Server startup failed:", err.message);
        process.exit(1);
    }
};

startServer();
